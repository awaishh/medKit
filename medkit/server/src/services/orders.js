// Order engine: asks pharmacies (medShop API) one by one with a timeout,
// then books delivery with medBook. Both partners call us back via webhooks.
import { v4 as uuid } from "uuid";
import { config, table } from "../config.js";
import { putItem, getItem, scanAll, queryByUser, setAttr } from "../db/repo.js";
import { getIO } from "../realtime/socket.js";
import { notifyFamily } from "./family.js";
import { currentLocation, NO_LOCATION } from "./location.js";

const pending = new Map(); // `${orderId}:${shopId}` -> { resolve, timer }
const userRoom = (u) => `user:${u}`;

// what the family hears about an order (third person, key moments only)
const itemsText = (o) => (o.items || []).map((i) => `${i.name} ${i.strength || ""}`.trim()).join(", ") || "medicines";
const FAMILY_TEXT = {
  CONFIRMED: (o, x) => [`Medicine order accepted`, `${o.patientName}'s medicine order (${itemsText(o)}) was accepted by ${x.shopName}.${o.total ? ` Total ₹${o.total}, to pay on delivery.` : ""}`],
  ON_THE_WAY: (o, x) => [`Medicines on the way`, `${x.riderName || "The delivery partner"} is bringing ${o.patientName}'s medicines (${itemsText(o)})${x.etaMins ? `, about ${x.etaMins} minutes away` : ""}.`],
  DELIVERED: (o) => [`Medicines delivered`, `${o.patientName}'s medicines (${itemsText(o)}) have been delivered.`],
  FAILED: (o) => [`Medicine order could not be placed`, `${o.patientName}'s medicine order (${itemsText(o)}) could not be placed with any nearby pharmacy. Please help them get it.`],
};

function say(order, status, message, extra = {}) {
  getIO().to(userRoom(order.userId)).emit("order:update", {
    orderId: order.orderId, status, message, at: new Date().toISOString(), ...extra,
  });
  if (FAMILY_TEXT[status]) {
    const [subject, text] = FAMILY_TEXT[status](order, extra);
    notifyFamily(order.userId, { kind: "order", subject, text }).catch((e) => console.warn("family notify failed:", e.message));
  }
}

const saveOrder = (order) => putItem(table("orders"), order);


/** Distance between two {lat,lng} points in km. */
export function distanceKm(a, b) {
  const R = 6371, rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)) * 10) / 10;
}

async function call(url, body, method = "POST") {
  const r = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json", "X-Partner-Key": config.partnerKey },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(8000),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `${url} -> ${r.status}`);
  return data;
}

/** Validate requested items against the user's stored medicines. */
export async function resolveItems(userId, requested = []) {
  const meds = await queryByUser(table("medicines"), userId);
  const items = [];
  for (const it of requested) {
    const id = String(it.medicineId || it.name || "").toLowerCase();
    const m = meds.find((x) => x.medicineId.toLowerCase() === id)
      || meds.filter((x) => x.name.toLowerCase() === id || id.includes(x.name.toLowerCase()))
             .sort((a, b) => (b.prescriptionDate || "").localeCompare(a.prescriptionDate || ""))[0];
    if (!m) throw new Error(`Unknown medicineId "${it.medicineId}". Call find_medicine first and use its medicineId.`);
    items.push({ medicineId: m.medicineId, name: m.name, strength: m.strength, quantity: Math.min(5, Math.max(1, parseInt(it.quantity, 10) || 1)) });
  }
  if (!items.length) throw new Error("No items to order.");
  return items;
}

/** Ask medShop to make sure its pharmacies are near this location (demo pharmacies follow the patient). */
export async function shopsNear(loc) {
  if (!loc?.lat) return;
  await call(`${config.medshopUrl}/api/shops/near`, { lat: loc.lat, lng: loc.lng }).catch(() => {});
}

export async function createOrder(userId, items) {
  const user = (await getItem(table("users"), { userId })) || {};
  // deliver to where the patient is now, never to a made-up place
  const location = await currentLocation(userId, user);
  if (!location) throw Object.assign(new Error(NO_LOCATION), { status: 400 });
  const order = {
    orderId: `ord_${uuid().slice(0, 8)}`,
    userId,
    patientName: user.name,
    patientPhone: user.phone,
    // delivering to where the patient is now: use that street address when we have one
    address: location.address || user.address,
    location: { lat: location.lat, lng: location.lng, source: location.source },
    items,
    status: "SEARCHING",
    attempts: [],
    createdAt: new Date().toISOString(),
  };
  await saveOrder(order);
  say(order, "SEARCHING", "I am sending your order to nearby medical shops.", { items });
  runCascade(order).catch((e) => console.error("cascade failed", e));
  return {
    orderId: order.orderId,
    status: "SEARCHING",
    note: "The order was sent to nearby shops one by one. The user will hear live updates; tell them you will keep them posted.",
  };
}

async function runCascade(order) {
  let shops;
  await shopsNear(order.location);
  try {
    // Shops have fixed locations; try the nearest one first.
    shops = (await call(`${config.medshopUrl}/api/shops`, null, "GET"))
      .map((s) => ({ ...s, distanceKm: s.lat ? distanceKm(order.location, s) : null }))
      .sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999) || a.priority - b.priority);
  } catch (e) {
    order.status = "FAILED";
    await saveOrder(order);
    say(order, "FAILED", "Sorry, I cannot reach the medical shops right now. Please try again in a little while.");
    return;
  }

  for (const shop of shops) {
    order.status = "WAITING_SHOP";
    order.currentShopId = shop.shopId;
    await saveOrder(order);
    const away = shop.distanceKm != null ? ` (${shop.distanceKm} km away)` : "";
    say(order, "WAITING_SHOP", `Checking with ${shop.name}${away}.`, { shopId: shop.shopId, shopName: shop.name, distanceKm: shop.distanceKm, timeoutSec: config.shopTimeoutSec });

    const sentAt = new Date().toISOString();
    const r = await askShop(shop, order);
    order.attempts.push({ shopId: shop.shopId, shopName: shop.name, sentAt, outcome: r.outcome, respondedAt: new Date().toISOString() });

    if (r.outcome === "ACCEPTED") {
      Object.assign(order, {
        status: "CONFIRMED", confirmedShopId: shop.shopId, confirmedShopName: shop.name, shopAddress: shop.address,
        shopLocation: shop.lat ? { lat: shop.lat, lng: shop.lng } : undefined,
        items: r.items?.length ? r.items : order.items, total: r.total || undefined,
      });
      delete order.currentShopId;
      await saveOrder(order);
      call(`${config.medshopUrl}/api/requests/${order.orderId}__${shop.shopId}/confirm`).catch(() => {});
      const bill = order.total ? ` The bill is ${order.total} rupees, to pay on delivery.` : "";
      say(order, "CONFIRMED", `Good news! ${shop.name} has your medicine.${bill} I am booking a delivery now.`, { shopId: shop.shopId, shopName: shop.name, items: order.items, total: order.total, shopLocation: order.shopLocation, homeLocation: order.location });
      await bookDelivery(order, shop);
      return;
    }
    const why = {
      TIMEOUT: "did not respond in time",
      OUT_OF_STOCK: "does not have it in stock",
      NO_DELIVERY: "cannot deliver right now",
      UNREACHABLE: "is not reachable",
    }[r.outcome];
    say(order, "SEARCHING", `${shop.name} ${why}. Trying the next shop.`, { shopId: shop.shopId, shopName: shop.name, outcome: r.outcome });
  }
  order.status = "FAILED";
  delete order.currentShopId;
  await saveOrder(order);
  say(order, "FAILED", "Sorry, no shop could deliver right now. Please ask your family to help, or I can try again later.");
}

function askShop(shop, order) {
  return new Promise((resolve) => {
    const key = `${order.orderId}:${shop.shopId}`;
    const ms = config.shopTimeoutSec * 1000;
    const timer = setTimeout(() => {
      pending.delete(key);
      call(`${config.medshopUrl}/api/requests/${order.orderId}__${shop.shopId}/expire`).catch(() => {});
      resolve({ outcome: "TIMEOUT" });
    }, ms);
    pending.set(key, { resolve, timer });

    call(`${config.medshopUrl}/api/requests`, {
      orderId: order.orderId,
      shopId: shop.shopId,
      patientName: order.patientName,
      patientPhone: order.patientPhone,
      address: order.address,
      customerLocation: { lat: order.location.lat, lng: order.location.lng },
      distanceKm: shop.distanceKm,
      items: order.items,
      expiresAt: Date.now() + ms,
      timeoutSec: config.shopTimeoutSec,
      callbackUrl: `${config.publicUrl}/api/webhooks/shop-response`,
    }).catch(() => {
      clearTimeout(timer);
      pending.delete(key);
      resolve({ outcome: "UNREACHABLE" });
    });
  });
}

/** Webhook from medShop. Returns {ok:false} when the answer came too late. */
export function handleShopResponse({ orderId, shopId, inStock, canDeliver, items, total, prepMins }) {
  const key = `${orderId}:${shopId}`;
  const p = pending.get(key);
  if (!p) return { ok: false, reason: "expired" };
  clearTimeout(p.timer);
  pending.delete(key);
  p.resolve({ outcome: !inStock ? "OUT_OF_STOCK" : !canDeliver ? "NO_DELIVERY" : "ACCEPTED", items, total: Number(total) || 0, prepMins });
  return { ok: true };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Book the rider: pickup = the pharmacy's location, drop = the patient's location.
 * Retried a few times, because "I will keep trying" has to be true.
 */
async function bookDelivery(order, shop) {
  const job = {
    orderId: order.orderId,
    pickup: { shopId: shop.shopId, shopName: shop.name, address: shop.address, lat: shop.lat, lng: shop.lng },
    drop: { name: order.patientName, phone: order.patientPhone, address: order.address, lat: order.location.lat, lng: order.location.lng },
    distanceKm: shop.lat ? distanceKm(shop, order.location) : shop.distanceKm,
    items: order.items,
    callbackUrl: `${config.publicUrl}/api/webhooks/delivery`,
  };
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const r = await call(`${config.medbookUrl}/api/jobs`, job);
      // only this one field: medBook's webhooks may already be updating the order at the same moment
      await setAttr(table("orders"), { orderId: order.orderId }, "deliveryJobId", r.jobId);
      return;
    } catch (e) {
      console.warn(`delivery booking failed (try ${attempt + 1}):`, e.message);
      if (attempt === 0) say(order, "CONFIRMED", `${shop.name} confirmed, but I could not book a delivery partner yet. I will keep trying.`);
      if (attempt < 3) await sleep(5000 * (attempt + 1));
    }
  }
  say(order, "CONFIRMED", `I could not book a delivery partner. ${shop.name} has your medicine ready${shop.address ? ` at ${shop.address}` : ""}. Please ask your family to pick it up.`);
}

const DELIVERY_MSG = {
  OFFERED: (d) => `${d.shopName} is packing your medicine. A delivery partner nearby is being asked.`,
  WAITING_RIDER: (d) => `${d.shopName} is packing your medicine. I am finding a delivery partner.`,
  ASSIGNED: (d) => `${d.riderName} from medBook will pick up your medicine from ${d.shopName}.${d.pin ? ` Your delivery PIN is ${String(d.pin).split("").join(" ")}. Tell it to the rider at the door.` : ""}`,
  PICKED_UP: (d) => `${d.riderName} has picked up your medicine.`,
  ON_THE_WAY: (d) => `${d.riderName} is on the way. Arriving in about ${d.etaMins} minutes.`,
  DELIVERED: () => "Your medicine has been delivered. Please check the strip at the door. Stay warm!",
};

/** Webhook from medBook on every delivery step. */
export async function handleDeliveryUpdate(d) {
  const order = await getItem(table("orders"), { orderId: d.orderId });
  if (!order) return { ok: false, reason: "order not found" };
  order.delivery = { ...(order.delivery || {}), jobId: d.jobId, status: d.status, riderName: d.riderName, riderVehicle: d.riderVehicle, etaMins: d.etaMins, pin: d.pin ?? order.delivery?.pin };
  order.status = d.status === "DELIVERED" ? "DELIVERED" : ["PICKED_UP", "ON_THE_WAY"].includes(d.status) ? "OUT_FOR_DELIVERY" : order.status;
  await saveOrder(order);
  const msg = DELIVERY_MSG[d.status];
  if (msg) say(order, d.status, msg({ ...d, shopName: d.shopName || order.confirmedShopName }), { riderName: d.riderName, etaMins: d.etaMins, pin: order.delivery.pin, shopName: order.confirmedShopName, shopLocation: order.shopLocation, homeLocation: order.location });
  return { ok: true };
}

/** Webhook from medBook with the rider's live position (about once a second). */
const orderOwner = new Map(); // orderId -> userId, so we don't read the DB every second
export async function handleRiderLocation(d) {
  if (!d.orderId || typeof d.lat !== "number") return { ok: false };
  let userId = orderOwner.get(d.orderId);
  if (!userId) {
    const order = await getItem(table("orders"), { orderId: d.orderId });
    if (!order) return { ok: false, reason: "order not found" };
    userId = order.userId;
    orderOwner.set(d.orderId, userId);
  }
  getIO().to(userRoom(userId)).emit("order:rider", {
    orderId: d.orderId, lat: d.lat, lng: d.lng, heading: d.heading, etaMins: d.etaMins, remainingKm: d.remainingKm, leg: d.leg,
  });
  return { ok: true };
}

export const getOrder = (orderId) => getItem(table("orders"), { orderId });

export async function latestOrder(userId) {
  const orders = (await scanAll(table("orders"))).filter((o) => o.userId === userId);
  return orders.sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
}

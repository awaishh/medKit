import { findMedicine, listCurrentMedicines, brief } from "../services/rag.js";
import { createOrder, getOrder, latestOrder, resolveItems } from "../services/orders.js";
import { queryByUser } from "../db/repo.js";
import { notifyFamily } from "../services/family.js";
import { bookAppointment } from "../services/appointments.js";
import { table } from "../config.js";

export const tools = [
  {
    name: "find_medicine",
    description: "Search the user's stored prescriptions for a medicine by name, illness or description, e.g. 'thyroid', 'sugar tablet', 'Thyronorm'.",
    schema: { type: "object", properties: { query: { type: "string", description: "what the user said about the medicine" } }, required: ["query"] },
  },
  {
    name: "list_current_medicines",
    description: "List all medicines in the user's latest prescription.",
    schema: { type: "object", properties: {} },
  },
  {
    name: "place_order",
    description: "Order medicines from nearby shops. Only call after the user clearly said yes to the order.",
    schema: {
      type: "object",
      properties: {
        items: {
          type: "array",
          items: {
            type: "object",
            properties: {
              medicineId: { type: "string", description: "medicineId from find_medicine" },
              quantity: { type: "integer", description: "number of strips" },
            },
            required: ["medicineId", "quantity"],
          },
        },
        userConfirmed: { type: "boolean", description: "true only if the user said yes" },
      },
      required: ["items", "userConfirmed"],
    },
  },
  {
    name: "book_appointment",
    description: "Request an appointment with the user's doctor: opens WhatsApp to the clinic with the patient's details. Call it when the user asks to see or book a doctor, or says yes after you offered an appointment.",
    schema: {
      type: "object",
      properties: {
        reason: { type: "string", description: "why they want to see the doctor, in a few words" },
        when: { type: "string", description: "preferred day or time if the user said one, e.g. 'tomorrow morning'" },
      },
    },
  },
  {
    name: "message_family",
    description: "Send a short message to the user's family contact (email and WhatsApp), e.g. when the user says 'tell my son ...'.",
    schema: { type: "object", properties: { message: { type: "string", description: "the message, written for the family member" } }, required: ["message"] },
  },
  {
    name: "get_order_status",
    description: "Get the status of the user's order (latest order if no orderId).",
    schema: { type: "object", properties: { orderId: { type: "string" } } },
  },
];

// The user asked to see a doctor ("book an appointment", "doctor se milna hai").
export const ASK_APPOINTMENT = /\b(appointment|appoinment|apointment)\b|\b(book|see|meet|visit|show)\b.{0,20}\bdoctor\b|\bdoctor\b.{0,15}\b(se milna|ko dikhana|dikhana|appointment)\b|अपॉइंटमेंट|डॉक्टर (से मिलना|को दिखाना)/i;
const YES = /\b(yes|yeah|yep|yup|ok|okk|okay|sure|confirm|go ahead|please do|order it|do it|ha+n*|hn+|hmm+|ji|theek|thik|chalo|bilkul|zaroor|jaroor|kar ?do|kardo|karo|kro|kr ?do|bhej ?do|mangwa ?do)\b|हाँ|हां|जी|ठीक|कर दो|बिल्कुल|मंगवा दो/i;

/**
 * Builds the tool executor for one chat turn.
 * `turn` collects what happened (cards / orderId) for the UI.
 */
export function makeExecutor(userId, lastUserText, turn) {
  return async (name, input = {}) => {
    switch (name) {
      case "find_medicine": {
        const matches = await findMedicine(userId, String(input.query || lastUserText));
        turn.cards = matches;
        return matches.length ? { matches } : { matches: [], note: "Nothing found in the stored prescriptions." };
      }
      case "list_current_medicines": {
        const medicines = await listCurrentMedicines(userId);
        turn.cards = medicines;
        return { medicines };
      }
      case "place_order": {
        // Server-side safety net: the user must have actually said yes in this message.
        if (turn.crisis) {
          return { error: "Do not order medicines now. The user said they may hurt themselves: stay kind, give the helpline 14416 and offer to message the family." };
        }
        if (!YES.test(lastUserText)) {
          return { error: "The user has not said yes yet. Repeat the order and ask 'Shall I order it?' first." };
        }
        let items;
        try {
          items = await resolveItems(userId, input.items);
        } catch (e) {
          return { error: e.message };
        }
        const meds = await queryByUser(table("medicines"), userId);
        const res = await createOrder(userId, items);
        turn.orderId = res.orderId;
        turn.cards = items.map((i) => brief(meds.find((m) => m.medicineId === i.medicineId)));
        return { ...res, items };
      }
      case "book_appointment": {
        if (!ASK_APPOINTMENT.test(lastUserText) && !YES.test(lastUserText)) {
          return { error: "The user has not asked for an appointment. Ask 'Shall I book an appointment with your doctor?' first." };
        }
        const a = await bookAppointment(userId, { reason: input.reason || lastUserText, when: input.when });
        turn.appointment = a;
        return { prepared: true, doctor: a.doctor, when: a.when, note: "The appointment request is ready in WhatsApp: tell the user to press Send. The clinic will reply with a time." };
      }
      case "message_family": {
        const text = String(input.message || "").trim().slice(0, 500);
        if (!text) return { error: "Empty message" };
        const r = await notifyFamily(userId, { kind: "message", force: true, subject: "Message from medKit", text });
        if (!r?.to) return { error: r?.reason || "No family contact in the profile" };
        turn.family = r;
        return { preparedFor: r.to, note: "The message is ready in WhatsApp: tell the user to press Send." };
      }
      case "get_order_status": {
        const o = input.orderId ? await getOrder(input.orderId) : await latestOrder(userId);
        turn.statusChecked = true;
        if (!o) return { error: "No order found." };
        const items = (o.items || []).map((i) => `${i.name} ${i.strength || ""}`.trim()).join(", ");
        const d = o.delivery || {};
        const declined = (o.attempts || []).filter((a) => a.outcome !== "ACCEPTED").map((a) => a.shopName);
        const summary = o.status === "DELIVERED" ? `Delivered. ${items} came from ${o.confirmedShopName}; ${d.riderName || "the rider"} picked it up at ${o.confirmedShopName} and brought it home.`
          : o.status === "FAILED" ? `Could not be placed: no nearby pharmacy had ${items}.`
          : ["PICKED_UP", "ON_THE_WAY"].includes(d.status) || o.status === "OUT_FOR_DELIVERY" ? `On the way: ${d.riderName || "the rider"} is bringing ${items} from ${o.confirmedShopName}${d.etaMins ? `, about ${d.etaMins} minutes away` : ""}.`
          : o.confirmedShopName ? `${o.confirmedShopName} has ${items} ready${d.riderName ? `; ${d.riderName} will pick it up there` : "; a delivery partner is being found"}.`
          : `Still checking nearby pharmacies for ${items}.`;
        return {
          summary, // read this to the user
          orderId: o.orderId, status: o.status, items: o.items,
          pharmacy: o.confirmedShopName || null,
          rider: d.riderName || null,
          shopsThatHadNoStock: declined, // these did NOT supply the order
        };
      }
      default:
        return { error: `Unknown tool ${name}` };
    }
  };
}

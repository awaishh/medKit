// Generates a pack illustration (SVG) for every medicine in the medShop catalogue.
// Output: public/medicines/<id>.svg   Run: npm run images
import { mkdirSync, writeFileSync } from "fs";
import { fileURLToPath } from "url";
import { CATALOG } from "../../server/src/catalog.js";

const out = fileURLToPath(new URL("../public/medicines/", import.meta.url));
mkdirSync(out, { recursive: true });

// prescription-only kinds of medicine get the "Rx" mark on the box
const RX = new Set(["Thyroid", "Diabetes", "Blood pressure", "Cholesterol", "Heart", "Antibiotic", "Breathing"]);
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const fit = (text, max) => (text.length > max ? text.slice(0, max - 1) + "…" : text);

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v) => Math.max(0, Math.min(255, v + amt));
  return `#${[c(n >> 16), c((n >> 8) & 255), c(n & 255)].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

function box(m) {
  const pill = m.form === "capsule"
    ? `<rect x="196" y="150" width="46" height="20" rx="10" fill="${m.color}"/><rect x="219" y="150" width="23" height="20" rx="10" fill="#fff" stroke="${m.color}" stroke-width="2"/>`
    : `<circle cx="210" cy="160" r="13" fill="#fff" stroke="${m.color}" stroke-width="3"/><line x1="200" y1="160" x2="220" y2="160" stroke="${m.color}" stroke-width="2"/>`;
  return `
  <rect x="30" y="40" width="240" height="200" rx="14" fill="#ffffff" stroke="#d9dde3" stroke-width="2"/>
  <rect x="30" y="40" width="240" height="62" rx="14" fill="${m.color}"/>
  <rect x="30" y="84" width="240" height="18" fill="${m.color}"/>
  <text x="150" y="80" text-anchor="middle" font-family="Arial, sans-serif" font-size="26" font-weight="700" fill="#fff">${esc(fit(m.brand, 15))}</text>
  <text x="48" y="134" font-family="Arial, sans-serif" font-size="22" font-weight="700" fill="${shade(m.color, -40)}">${esc(m.strength)}</text>
  <text x="48" y="162" font-family="Arial, sans-serif" font-size="12" fill="#555">${esc(fit(m.generic, 22))}</text>
  ${pill}
  <rect x="30" y="196" width="240" height="44" rx="0" fill="${shade(m.color, 150)}"/>
  <text x="48" y="224" font-family="Arial, sans-serif" font-size="14" fill="#333">${esc(m.pack)}</text>
  ${RX.has(m.category) ? `<text x="252" y="224" text-anchor="end" font-family="Arial, sans-serif" font-size="12" font-weight="700" fill="${m.color}">Rx</text>` : ""}`;
}

function bottle(m, small = false) {
  const w = small ? 110 : 150, x = 150 - w / 2, top = small ? 95 : 70;
  return `
  <rect x="${150 - (small ? 18 : 28)}" y="${top - 32}" width="${small ? 36 : 56}" height="34" rx="6" fill="${shade(m.color, -50)}"/>
  ${small ? `<path d="M150 ${top - 62} L140 ${top - 32} L160 ${top - 32} Z" fill="${shade(m.color, -70)}"/>` : ""}
  <rect x="${x}" y="${top}" width="${w}" height="${250 - top}" rx="22" fill="${shade(m.color, 60)}" stroke="${shade(m.color, -20)}" stroke-width="2"/>
  <rect x="${x}" y="${top + 40}" width="${w}" height="${small ? 90 : 110}" fill="#fff"/>
  <text x="150" y="${top + 72}" text-anchor="middle" font-family="Arial, sans-serif" font-size="${small ? (m.brand.length > 10 ? 13 : 17) : 22}" font-weight="700" fill="${m.color}">${esc(fit(m.brand, small ? 15 : 12))}</text>
  <text x="150" y="${top + 98}" text-anchor="middle" font-family="Arial, sans-serif" font-size="${small ? 14 : 17}" fill="#333">${esc(m.strength)}</text>
  <text x="150" y="${top + 120}" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#666">${esc(fit(m.generic, small ? 18 : 24))}</text>`;
}

function tube(m) {
  return `
  <path d="M60 110 L230 90 L230 190 L60 170 Z" fill="${shade(m.color, 40)}" stroke="${shade(m.color, -20)}" stroke-width="2"/>
  <rect x="230" y="118" width="34" height="44" rx="6" fill="#eee" stroke="#bbb"/>
  <rect x="44" y="104" width="18" height="72" rx="3" fill="${shade(m.color, -40)}"/>
  <text x="145" y="138" text-anchor="middle" font-family="Arial, sans-serif" font-size="26" font-weight="700" fill="#fff">${esc(fit(m.brand, 10))}</text>
  <text x="145" y="164" text-anchor="middle" font-family="Arial, sans-serif" font-size="13" fill="#fff">${esc(fit(m.generic, 26))}</text>
  <text x="145" y="226" text-anchor="middle" font-family="Arial, sans-serif" font-size="16" fill="#333">${esc(m.pack)}</text>`;
}

function inhaler(m) {
  return `
  <rect x="110" y="40" width="80" height="150" rx="20" fill="${m.color}"/>
  <rect x="100" y="170" width="120" height="60" rx="14" fill="${shade(m.color, -40)}"/>
  <rect x="210" y="186" width="40" height="30" rx="6" fill="${shade(m.color, -60)}"/>
  <text x="150" y="110" text-anchor="middle" font-family="Arial, sans-serif" font-size="16" font-weight="700" fill="#fff" transform="rotate(-90 150 110)">${esc(m.brand)}</text>
  <text x="150" y="258" text-anchor="middle" font-family="Arial, sans-serif" font-size="14" fill="#333">${esc(m.strength)} · ${esc(m.pack)}</text>`;
}

function sachet(m) {
  return `
  <path d="M70 50 L230 50 L230 250 L70 250 Z" fill="${m.color}" stroke="${shade(m.color, -40)}" stroke-width="2"/>
  <path d="M70 50 L80 40 L90 50 L100 40 L110 50 L120 40 L130 50 L140 40 L150 50 L160 40 L170 50 L180 40 L190 50 L200 40 L210 50 L220 40 L230 50" fill="none" stroke="${shade(m.color, -40)}" stroke-width="2"/>
  <circle cx="150" cy="120" r="34" fill="#fff"/>
  <text x="150" y="128" text-anchor="middle" font-family="Arial, sans-serif" font-size="${/ors|rehydration/i.test(m.generic) ? 22 : 13}" font-weight="700" fill="${m.color}">${/ors|rehydration/i.test(m.generic) ? "ORS" : esc(fit(m.generic.split(" ")[0], 9))}</text>
  <text x="150" y="190" text-anchor="middle" font-family="Arial, sans-serif" font-size="24" font-weight="700" fill="#333">${esc(m.brand)}</text>
  <text x="150" y="218" text-anchor="middle" font-family="Arial, sans-serif" font-size="14" fill="#333">${esc(m.strength)}</text>`;
}

// a soft pack (sanitary pads, liners, bandages, cotton) with a rounded pad shape on it
function pack(m) {
  return `
  <rect x="40" y="50" width="220" height="190" rx="28" fill="${shade(m.color, 30)}" stroke="${shade(m.color, -30)}" stroke-width="2"/>
  <rect x="40" y="50" width="220" height="56" rx="28" fill="${m.color}"/>
  <rect x="40" y="80" width="220" height="26" fill="${m.color}"/>
  <text x="150" y="88" text-anchor="middle" font-family="Arial, sans-serif" font-size="${m.brand.length > 14 ? 17 : 22}" font-weight="700" fill="#fff">${esc(fit(m.brand, 18))}</text>
  <ellipse cx="150" cy="150" rx="70" ry="26" fill="#fff" opacity="0.92"/>
  <ellipse cx="150" cy="150" rx="46" ry="14" fill="${shade(m.color, 120)}"/>
  <text x="150" y="200" text-anchor="middle" font-family="Arial, sans-serif" font-size="13" fill="#fff">${esc(fit(m.generic, 26))}</text>
  <text x="150" y="224" text-anchor="middle" font-family="Arial, sans-serif" font-size="15" font-weight="700" fill="#fff">${esc(m.strength)} · ${esc(m.pack)}</text>`;
}

// a spray can
function spray(m) {
  return `
  <rect x="135" y="30" width="30" height="22" rx="4" fill="#bbb"/>
  <rect x="160" y="36" width="22" height="8" rx="3" fill="#999"/>
  <rect x="105" y="52" width="90" height="190" rx="22" fill="${m.color}"/>
  <rect x="105" y="110" width="90" height="80" fill="#fff"/>
  <text x="150" y="146" text-anchor="middle" font-family="Arial, sans-serif" font-size="20" font-weight="700" fill="${m.color}">${esc(fit(m.brand, 8))}</text>
  <text x="150" y="170" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" fill="#333">${esc(m.strength)}</text>
  <text x="150" y="264" text-anchor="middle" font-family="Arial, sans-serif" font-size="13" fill="#333">${esc(fit(m.generic, 26))}</text>`;
}

// an insulin pen lying on its side, with its cap and dose dial
function pen(m) {
  return `
  <rect x="40" y="108" width="200" height="40" rx="18" fill="${m.color}"/>
  <rect x="40" y="108" width="62" height="40" rx="18" fill="${shade(m.color, -45)}"/>
  <rect x="150" y="114" width="56" height="28" rx="6" fill="#fff" opacity="0.9"/>
  <line x1="160" y1="128" x2="196" y2="128" stroke="${shade(m.color, 40)}" stroke-width="3" stroke-dasharray="3 4"/>
  <rect x="236" y="116" width="22" height="24" rx="5" fill="${shade(m.color, -60)}"/>
  <rect x="256" y="124" width="10" height="8" rx="2" fill="#bbb"/>
  <text x="150" y="80" text-anchor="middle" font-family="Arial, sans-serif" font-size="22" font-weight="700" fill="${m.color}">${esc(fit(m.brand, 18))}</text>
  <text x="150" y="190" text-anchor="middle" font-family="Arial, sans-serif" font-size="15" fill="#333">${esc(m.generic)}</text>
  <text x="150" y="216" text-anchor="middle" font-family="Arial, sans-serif" font-size="14" font-weight="700" fill="#555">${esc(m.strength)} · ${esc(m.pack)}</text>
  <text x="150" y="244" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="700" fill="${m.color}">Rx</text>`;
}

// a small glass vial with a rubber top
function vial(m) {
  return `
  <rect x="122" y="48" width="56" height="22" rx="4" fill="${shade(m.color, -50)}"/>
  <rect x="132" y="70" width="36" height="14" fill="#ccd1d1"/>
  <rect x="104" y="84" width="92" height="160" rx="16" fill="${shade(m.color, 150)}" stroke="${shade(m.color, -10)}" stroke-width="2"/>
  <rect x="104" y="124" width="92" height="80" fill="#fff"/>
  <text x="150" y="152" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="700" fill="${m.color}">${esc(fit(m.brand, 14))}</text>
  <text x="150" y="172" text-anchor="middle" font-family="Arial, sans-serif" font-size="13" fill="#333">${esc(m.strength)}</text>
  <text x="150" y="192" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" font-weight="700" fill="${m.color}">Rx</text>
  <text x="150" y="266" text-anchor="middle" font-family="Arial, sans-serif" font-size="13" fill="#333">${esc(fit(m.generic, 30))} · ${esc(m.pack)}</text>`;
}

const draw = { tablet: box, capsule: box, syrup: (m) => bottle(m), drops: (m) => bottle(m, true), gel: tube, inhaler, sachet, pads: pack, spray, pen, vial };

for (const m of CATALOG) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 280" width="300" height="280">
  <rect width="300" height="280" fill="#f6f8fa"/>
  ${(draw[m.form] || box)(m)}
</svg>
`;
  writeFileSync(`${out}${m.id}.svg`, svg);
}
console.log(`✅ ${CATALOG.length} medicine images written to public/medicines/`);

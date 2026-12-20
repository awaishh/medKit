// Flat medicine illustrations for medshop (original SVGs, drawn for this app).
// Palette: deep green #004534, brand green #00b85c, mint #e3f4ec, amber #f5a524, coral #ef6f5c.
const G = "#004534", B = "#00b85c", M = "#e3f4ec", A = "#f5a524", C = "#ef6f5c", W = "#ffffff", L = "#cfe6db";

function Capsule({ x, y, r = 0, s = 1, a = C, b = W }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
      <rect x="-22" y="-9" width="44" height="18" rx="9" fill={b} stroke={G} strokeWidth="2" />
      <path d="M0 -9 H-13 A9 9 0 0 0 -13 9 H0 Z" fill={a} stroke={G} strokeWidth="2" />
    </g>
  );
}
function Pill({ x, y, r = 9, fill = W }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill={fill} stroke={G} strokeWidth="2" />
      <line x1={x - r * 0.6} y1={y} x2={x + r * 0.6} y2={y} stroke={G} strokeWidth="1.6" strokeLinecap="round" />
    </g>
  );
}
function Plus({ x, y, s = 1, fill = B }) {
  return <path transform={`translate(${x} ${y}) scale(${s})`} d="M-3 -9 h6 v6 h6 v6 h-6 v6 h-6 v-6 h-6 v-6 h6 z" fill={fill} />;
}
function Bottle({ x, y, w = 30, h = 46, body = W, label = B, cap = G }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={w * 0.2} y="0" width={w * 0.6} height="9" rx="2" fill={cap} />
      <rect x="0" y="8" width={w} height={h - 8} rx="6" fill={body} stroke={G} strokeWidth="2" />
      <rect x="0" y={h * 0.38} width={w} height={h * 0.3} fill={label} />
      <path d={`M${w / 2 - 2} ${h * 0.44} h4 v4 h4 v4 h-4 v4 h-4 v-4 h-4 v-4 h4 z`} fill={W} />
    </g>
  );
}
function Box({ x, y, w = 40, h = 26, fill = W, band = A }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="0" y="0" width={w} height={h} rx="3" fill={fill} stroke={G} strokeWidth="2" />
      <rect x="0" y={h * 0.55} width={w} height={h * 0.2} fill={band} />
      <Plus x={w * 0.25} y={h * 0.32} s={0.5} fill={B} />
    </g>
  );
}

/** Sign-in page: a pharmacy counter with stocked shelves, a prescription and a delivery bag. */
export function PharmacyScene({ className }) {
  return (
    <svg viewBox="0 0 480 400" className={className} role="img" aria-label="Illustration of a pharmacy counter with medicines">
      <circle cx="250" cy="200" r="175" fill={M} />
      <circle cx="400" cy="70" r="34" fill={L} opacity="0.7" />
      {/* shelf unit */}
      <rect x="110" y="40" width="270" height="200" rx="10" fill={W} stroke={G} strokeWidth="2.5" />
      {[105, 170].map((yy) => <line key={yy} x1="110" y1={yy} x2="380" y2={yy} stroke={G} strokeWidth="2.5" />)}
      <Bottle x={128} y={58} w={26} h={45} label={B} />
      <Bottle x={162} y={64} w={22} h={39} label={C} />
      <Box x={194} y={77} w={44} h={26} band={A} />
      <Bottle x={248} y={58} w={26} h={45} label={A} />
      <Box x={284} y={73} w={36} h={30} band={B} />
      <Bottle x={330} y={64} w={24} h={39} label={B} />
      <Box x={128} y={140} w={50} h={28} band={C} />
      <Bottle x={188} y={124} w={26} h={44} label={B} />
      <Box x={224} y={142} w={40} h={26} band={B} />
      <Bottle x={274} y={128} w={24} h={40} label={C} />
      <Box x={308} y={138} w={56} h={30} band={A} />
      <Box x={128} y={205} w={44} h={30} band={B} />
      <Bottle x={184} y={192} w={26} h={44} label={A} />
      <Box x={222} y={208} w={38} h={28} band={C} />
      <Bottle x={270} y={194} w={24} h={42} label={B} />
      <Box x={304} y={206} w={58} h={30} band={B} />
      {/* counter */}
      <rect x="70" y="252" width="350" height="22" rx="4" fill={G} />
      <rect x="84" y="274" width="322" height="96" rx="4" fill="#0b5c47" />
      <rect x="104" y="292" width="120" height="58" rx="6" fill="#127a5e" />
      <path d="M156 307 h16 v13 h13 v16 h-13 v13 h-16 v-13 h-13 v-16 h13 z" fill={W} opacity="0.9" />
      {/* big bottle on the counter */}
      <g transform="translate(100 176)">
        <rect x="14" y="0" width="36" height="16" rx="3" fill={A} stroke={G} strokeWidth="2.5" />
        <rect x="0" y="14" width="64" height="64" rx="12" fill={W} stroke={G} strokeWidth="2.5" />
        <rect x="0" y="34" width="64" height="26" fill={B} />
        <path d="M28 39 h8 v6 h6 v8 h-6 v6 h-8 v-6 h-6 v-8 h6 z" fill={W} />
      </g>
      {/* prescription */}
      <g transform="translate(246 196) rotate(-6)">
        <rect x="0" y="0" width="70" height="58" rx="5" fill={W} stroke={G} strokeWidth="2.5" />
        <text x="10" y="24" fontFamily="Georgia, serif" fontSize="20" fontWeight="700" fill={G}>Rx</text>
        {[32, 40, 48].map((ly, i) => <line key={ly} x1="10" y1={ly} x2={i === 2 ? 42 : 60} y2={ly} stroke={L} strokeWidth="3" strokeLinecap="round" />)}
      </g>
      {/* delivery bag */}
      <g transform="translate(330 188)">
        <path d="M14 14 q0 -14 14 -14 q14 0 14 14" fill="none" stroke={G} strokeWidth="2.5" />
        <path d="M0 14 h56 l-4 50 h-48 z" fill={B} stroke={G} strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M24 30 h8 v7 h7 v8 h-7 v7 h-8 v-7 h-7 v-8 h7 z" fill={W} />
      </g>
      {/* floating pills */}
      <Capsule x={72} y={110} r={-35} />
      <Capsule x={430} y={180} r={30} a={B} />
      <Pill x={82} y={190} r={10} fill={A} />
      <Pill x={420} y={110} r={8} />
      <Plus x={60} y={56} s={1.1} fill={B} />
      <Plus x={448} y={258} s={0.9} fill={A} />
      <Plus x={398} y={334} s={0.7} fill={C} />
    </svg>
  );
}

/** Orders page banner: a checklist clipboard with medicines. */
export function OrdersArt({ className }) {
  return (
    <svg viewBox="0 0 280 170" className={className} role="img" aria-label="Illustration of an order checklist with medicines">
      <circle cx="150" cy="88" r="78" fill={W} opacity="0.55" />
      <g transform="translate(96 18)">
        <rect x="0" y="8" width="96" height="128" rx="8" fill={W} stroke={G} strokeWidth="2.5" />
        <rect x="30" y="0" width="36" height="16" rx="4" fill={G} />
        {[38, 66, 94].map((cy, i) => (
          <g key={cy}>
            <rect x="12" y={cy} width="16" height="16" rx="3" fill={i < 2 ? B : W} stroke={G} strokeWidth="2" />
            {i < 2 && <path d={`M15 ${cy + 8} l4 4 l7 -8`} fill="none" stroke={W} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />}
            <line x1="36" y1={cy + 5} x2="82" y2={cy + 5} stroke={L} strokeWidth="3.5" strokeLinecap="round" />
            <line x1="36" y1={cy + 12} x2={i === 1 ? 62 : 72} y2={cy + 12} stroke={L} strokeWidth="3.5" strokeLinecap="round" />
          </g>
        ))}
      </g>
      <Bottle x={44} y={92} w={36} h={56} label={B} />
      <Box x={204} y={110} w={52} h={34} band={A} />
      <Capsule x={222} y={66} r={-30} s={1.1} />
      <Pill x={52} y={58} r={11} fill={A} />
      <Plus x={258} y={30} s={0.9} fill={B} />
      <Plus x={24} y={128} s={0.7} fill={C} />
    </svg>
  );
}

/** Empty order list: a basket waiting for medicines. */
export function EmptyOrdersArt({ className }) {
  return (
    <svg viewBox="0 0 200 140" className={className} role="img" aria-label="Illustration of an empty medicine basket">
      <ellipse cx="100" cy="124" rx="70" ry="8" fill={M} />
      <path d="M58 56 q42 -44 84 0" fill="none" stroke={G} strokeWidth="3" strokeLinecap="round" />
      <path d="M40 58 h120 l-12 62 h-96 z" fill={W} stroke={G} strokeWidth="3" strokeLinejoin="round" />
      {[66, 86, 106].map((xx) => <line key={xx} x1={xx} y1="66" x2={xx - 3} y2="112" stroke={L} strokeWidth="3" strokeLinecap="round" />)}
      {[114, 134].map((xx) => <line key={xx} x1={xx} y1="66" x2={xx + 3} y2="112" stroke={L} strokeWidth="3" strokeLinecap="round" />)}
      <Capsule x={156} y={30} r={25} s={0.9} />
      <Pill x={40} y={34} r={8} fill={A} />
      <Plus x={176} y={74} s={0.7} fill={B} />
    </svg>
  );
}

/** Faint floating pills behind a page. */
export function PillsBackdrop({ className }) {
  return (
    <svg className={className} aria-hidden viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice">
      <g opacity="0.09">
        <Capsule x={90} y={120} r={-30} s={1.4} a={G} />
        <Capsule x={1110} y={160} r={40} s={1.6} a={G} />
        <Capsule x={180} y={690} r={20} s={1.3} a={G} />
        <Capsule x={1040} y={660} r={-25} s={1.4} a={G} />
        <Pill x={300} y={250} r={14} />
        <Pill x={940} y={360} r={16} />
        <Pill x={620} y={740} r={12} />
        <Plus x={560} y={80} s={2} fill={G} />
        <Plus x={60} y={420} s={1.6} fill={G} />
        <Plus x={1150} y={460} s={1.8} fill={G} />
      </g>
    </svg>
  );
}

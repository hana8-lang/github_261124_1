const library = `
  <rect x="44" y="8" width="84" height="55" rx="6" fill="#e4cfad"/>
  <path d="M49 30h74M49 51h74M51 12v46m70-46v46" stroke="#957756" stroke-width="3"/>
  <path fill="#839472" d="M55 16h8v13h-8zm18-3h7v16h-7zm34 24h9v13h-9z"/>
  <path fill="#bd8f79" d="M64 19h7v10h-7zm20-3h8v13h-8zM60 35h9v15h-9zm27 1h9v14h-9z"/>
  <path fill="#fbf1d9" d="M94 13h7v16h-7zm-23 23h7v14h-7zm28 4h6v10h-6z"/>
  <path d="M136 49q6-12 10 0m-5 0v8" fill="#adba91" stroke="#718463" stroke-width="1.5"/>
  <path d="M135 55h13l-2 8h-9z" fill="#c48e75"/>`

const hill = `
  <circle cx="121" cy="19" r="11" fill="#f4d18d"/>
  <path d="M12 59Q40 23 74 47Q102 20 158 47v16H12z" fill="#cad5b3"/>
  <path d="M14 59Q60 37 98 61q32-19 60-14v16H14z" fill="#95aa82"/>
  <path d="M20 28q15-7 30-2m-12 8q12-4 25-1m39 4q16-5 29-1" fill="none" stroke="#819584" stroke-width="1.7" stroke-linecap="round"/>
  <path d="M67 60q-6-11-11-12m12 12q1-9 5-12m56 9q-1-9-7-13m8 13q2-9 8-12" fill="none" stroke="#6a805e" stroke-width="1.5" stroke-linecap="round"/>`

const heart = `<path d="M86 56C74 48 59 38 59 26a14 14 0 0 1 27-5 14 14 0 0 1 27 5c0 12-15 22-27 30Z" fill="#c98c7a"/>`

const scenes = new Map([
  ['비 오는 운동장', `
    <path d="M17 52Q36 40 60 40h55q30 0 41 12l6 13H12z" fill="#c4cba9"/>
    <path d="M13 62q21-8 75-8 41 0 72 7l2 7H12Z" fill="#dbab91"/>
    <path d="M19 65q64-14 135 0" fill="none" stroke="#fff3dc" stroke-width="2"/>
    <path d="M64 46V31h34v15m-25 0V32m8 14V32m8 14V32m-24 6h33" fill="none" stroke="#faf3e3" stroke-width="2"/>
    <path d="m40 19-4 8m28-15-4 8m27-6-4 8m27-9-4 9m24-4-4 8m15 0-3 7" stroke="#8ea6a9" stroke-width="2" stroke-linecap="round"/>
    <ellipse cx="124" cy="51" rx="16" ry="3" fill="#abc2bb"/>`],
  ['햇살이 머무는 창가', `
    <rect x="50" y="7" width="73" height="53" rx="5" fill="#ba9975"/>
    <rect x="55" y="12" width="63" height="43" rx="2" fill="#dbe4cb"/>
    <circle cx="101" cy="27" r="11" fill="#f6d38d"/>
    <path d="M55 43q16-11 31-3 18-11 32-4v20H55z" fill="#b6c7a4"/>
    <path d="M86 10v48M54 34h65" stroke="#fff3d9" stroke-width="3"/>
    <path d="M45 58h82v6H45z" fill="#a78260"/><path d="m103 64 19 9h28l-29-9z" fill="#f3d9a3"/>
    <path d="M38 60V43q-12-11-12-2 1 6 12 6 11-10 15-5 0 7-15 8" fill="#91a47f"/>
    <path d="M31 51h16l-3 11h-9z" fill="#bc8d72"/>`],
  ['하굣길 골목', `
    <circle cx="121" cy="18" r="11" fill="#f1cd91"/><path d="m77 39 20 0 40 27H37z" fill="#dfc9a9"/>
    <path d="M22 30 46 14 72 29v28H22z" fill="#cda17e"/><path d="m18 32 28-20 30 18" fill="none" stroke="#a27963" stroke-width="4"/>
    <path d="M99 38 129 24 151 38v21H99z" fill="#aeb999"/><path d="m97 40 32-17 25 17" fill="none" stroke="#778970" stroke-width="4"/>
    <path d="M30 32h10v11H30zm21 7h11v18H51zm62 2h8v9h-8zm14 0h8v9h-8z" fill="#fff1d2"/>
    <path d="m82 53-8 10m15-10 8 10" stroke="#faf1dc" stroke-width="2" stroke-linecap="round"/>`],
  ['바람 부는 언덕', hill],
  ['조용한 도서관', library],
  ['도서관', library],
])

const moods = new Map([
  ['조금 설레는 마음', `
    <path d="M56 58q13-26 38-20" fill="none" stroke="#8ca17d" stroke-width="2" stroke-dasharray="3 4"/>
    <path d="M80 46C67 36 65 23 73 20q8-4 13 4 5-8 13-3c8 5 5 16-13 28z" fill="#c88070"/>
    <path d="M41 27h16m-8-8v16m65-20h14m-7-7v14m-1 24h18m-9-9v18" stroke="#d1a052" stroke-width="2.6" stroke-linecap="round"/>
    <circle cx="54" cy="52" r="3" fill="#e5c281"/><circle cx="106" cy="57" r="2" fill="#9caf82"/>`],
  ['괜찮아지는 마음', `
    <circle cx="86" cy="34" r="25" fill="#f0d99e"/>
    <path d="M46 59q36-19 80 0" fill="none" stroke="#a4b38e" stroke-width="3" stroke-linecap="round"/>
    <path d="M87 57c0-13 4-26 10-34m-10 26Q77 27 62 32q7 17 25 17m3-12q7-16 21-14-3 13-21 14" fill="#8fa67c" stroke="#607a57" stroke-width="1.8" stroke-linejoin="round"/>`],
  ['그리운 마음', `
    <path d="M98 12a22 22 0 1 0 25 33 21 21 0 0 1-25-33Z" fill="#ebc786"/>
    <path d="M36 57q5-18 25-15t22-16" fill="none" stroke="#90a49a" stroke-width="2" stroke-dasharray="3 4"/>
    <path d="m45 26 27-11-12 18-5-5-5 4 2-7z" fill="#aa8178"/>
    <path d="M128 26h10m-5-5v10M51 55h8m-4-4v8" stroke="#bfa36f" stroke-width="1.8" stroke-linecap="round"/>`],
  ['용기 내는 마음', `
    <circle cx="119" cy="20" r="11" fill="#eccc89"/>
    <path d="M46 60V46h20V34h21V23h23v37z" fill="#a4b48d"/>
    <path d="M47 45h19V33h21V22h25" fill="none" stroke="#6c8461" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="m96 34 10 9 18-14" fill="none" stroke="#fff2d5" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`],
  ['포근한 마음', `
    <rect x="54" y="19" width="66" height="39" rx="14" fill="#e8c297" stroke="#b68d67" stroke-width="2" transform="rotate(-7 87 38)"/>
    <path d="m62 28 48-6m-46 16 48-6m-47 16 49-6m-40-17 4 27m8-28 4 27m8-29 4 27" stroke="#fbefda" stroke-width="2"/>
    <path d="M40 50q4-10 14-9m66 14q12 0 18-8" fill="none" stroke="#8ca37b" stroke-width="2" stroke-linecap="round"/>`],
])

const pebble = `
  <ellipse cx="85" cy="58" rx="36" ry="6" fill="#e2dbc7"/>
  <path d="M56 53q-4-8 11-22 12-11 24-7 20 5 23 21 2 9-23 12-23 3-35-4" fill="#a7a18b"/>
  <path d="M64 43q14-16 31-11" stroke="#d0c8b3" stroke-width="3" fill="none" stroke-linecap="round"/>
  <path d="M121 55q2-14 10-18m-9 16q8-1 13-6" stroke="#8b9e75" stroke-width="2" stroke-linecap="round" fill="none"/>`

const objects = new Map([
  ['젖은 우산', `
    <ellipse cx="85" cy="62" rx="37" ry="4" fill="#bbd1ca"/>
    <path d="M85 35v18a7 7 0 0 0 14 0" fill="none" stroke="#88745d" stroke-width="2.5" stroke-linecap="round"/>
    <path d="M48 36q7-24 37-24t37 24q-9-6-18 0-9-6-19 0-10-6-19 0-9-6-18 0" fill="#a7b68a" stroke="#738763" stroke-width="2"/>
    <path d="M66 34q4-16 19-22 12 5 19 22" fill="none" stroke="#dce5c7" stroke-width="2"/>
    <path d="m39 21-3 6m104-8-3 6m-21 17-3 6m-49-5-3 6" stroke="#86a9ad" stroke-width="2" stroke-linecap="round"/>`],
  ['작은 돌멩이', pebble],
  ['연필 끝', `
    <g transform="rotate(-21 85 40)"><path d="M45 31h67v15H45z" fill="#d9a95c"/><path d="M45 36h67v5H45z" fill="#efca7d"/><path d="m112 31 28 8-28 7z" fill="#d8bb97"/><path d="m130 36 10 3-10 3" fill="#655a50"/><path d="M38 31h8v15h-8a5 5 0 0 1-5-5v-5a5 5 0 0 1 5-5" fill="#be887d"/></g>
    <path d="M61 61q21-6 41-1" stroke="#acb895" stroke-width="2" stroke-linecap="round" fill="none"/>`],
  ['따뜻한 컵', `
    <ellipse cx="83" cy="62" rx="34" ry="5" fill="#e9d7ba"/><path d="M101 35h12a8 8 0 1 1 0 16h-10" fill="none" stroke="#9aa983" stroke-width="4"/>
    <path d="M59 30h49v13a17 17 0 0 1-17 17H76a17 17 0 0 1-17-17z" fill="#a5b48b"/>
    <ellipse cx="83.5" cy="30" rx="24.5" ry="5.5" fill="#eef0d5"/><ellipse cx="83.5" cy="31" rx="18" ry="2.5" fill="#af8a6a"/>
    <path d="M78 22q-6-5 0-10m12 10q5-5 0-11" fill="none" stroke="#af9479" stroke-width="2" stroke-linecap="round"/>`],
  ['접힌 종이배', `
    <path d="M31 54q9-4 18 0t18 0 18 0 18 0 18 0 19 0M54 64q10-4 20 0t20 0 20 0" fill="none" stroke="#9eb8af" stroke-width="2.3" stroke-linecap="round"/>
    <path d="M55 40 85 17l26 23 14-2-18 16H66L47 38z" fill="#f5e9cf" stroke="#a28c72" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="m55 40 30 5 26-5M85 17v28l-19 9m19-9 22 9" fill="none" stroke="#bd9c7c" stroke-width="1.5"/>`],
])

const artwork = { scene: scenes, mood: moods, object: objects }
const defaults = { scene: hill, mood: heart, object: pebble }

export function poemCardIllustration(category, phrase) {
  const drawing = Object.hasOwn(artwork, category) ? artwork[category].get(phrase) ?? defaults[category] : hill
  return `<svg viewBox="0 0 172 74" aria-hidden="true" focusable="false">${drawing}</svg>`
}

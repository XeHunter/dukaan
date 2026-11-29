// Optional: use Google Gemini to understand messier speech.
// Only active when GEMINI_API_KEY is set. Any failure falls back to the local parser.

const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const TIMEOUT_MS = 10_000;

const INTENTS = ['add', 'set', 'remove', 'clear', 'checkout', 'paid', 'restock_add', 'receive', 'stock_query', 'summary', 'unknown'];

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    intent: { type: 'STRING', enum: INTENTS },
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: { id: { type: 'STRING' }, qty: { type: 'NUMBER' } },
        required: ['id', 'qty'],
      },
    },
    unknown: { type: 'ARRAY', items: { type: 'STRING' } },
  },
  required: ['intent', 'items', 'unknown'],
};

const SYSTEM = `You are the order brain of an Indian kirana (grocery) store app.
You receive one utterance spoken by the shopkeeper or a customer, in Hindi, English or Hinglish (Latin or Devanagari script), and the shop catalog.
Return the intent and the items using catalog ids only.

Quantities must be in the item's own selling unit:
- unit "kg": kilograms (aadha kilo = 0.5, ek paav = 0.25, 250 gram = 0.25). "20 rupay ka X" means 20 / price kg.
- "packet", "piece", "bottle": a whole count. "1 kilo namak" with a 1 kg packet = 1 packet. "2 peti" = 2 x boxQty. "1 dozen" = 12.
- Hindi numbers: ek 1, do 2, dhai 2.5, dedh 1.5, sava +0.25, saade +0.5, sau 100. "de do" / "hata do" means give/remove, not 2.
- If the speaker corrects themselves ("200, nahi nahi, 250") use the corrected value.
- A generic word maps to the most common item (biscuit = parleg).

Intents:
add: customer is buying items. set: change an item's quantity ("cheeni ek kilo kar do"). remove: take items out ("Parle-G hata do").
clear: empty the whole cart. checkout: make the bill / show QR ("bill banao", "kitna hua"). paid: money received ("paise mil gaye").
restock_add: items the shop needs to order from its supplier ("50 packet Parle-G mangwana hai", or any item list when mode is "restock").
receive: supplier delivery arrived ("maal aa gaya"). stock_query: how much of an item is left. summary: today's sales ("aaj ka hisaab").
unknown: anything else. Put product names that are not in the catalog in "unknown".`;

const CATALOG_SCHEMA = {
  type: 'OBJECT',
  properties: {
    products: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          price: { type: 'NUMBER' },
          unit: { type: 'STRING', enum: ['kg', 'packet', 'piece', 'bottle'] },
          packKg: { type: 'NUMBER' },
          packL: { type: 'NUMBER' },
          stock: { type: 'NUMBER' },
        },
        required: ['name', 'price', 'unit', 'stock'],
      },
    },
  },
  required: ['products'],
};

const CATALOG_SYSTEM = `You help an Indian kirana shopkeeper set up their shop catalog by voice.
The utterance (Hindi, English or Hinglish, Latin or Devanagari) describes one or more products with price and stock,
e.g. "Tata namak 1 kilo 28 rupay, 40 packet hain" or "kaju 900 rupay kilo, 5 kilo rakha hai".
For each product return:
- name: short product name in Latin script with Title Case, including pack size if said (e.g. "Tata Namak 1kg", "Haldiram Bhujia 200g").
- price: rupees per selling unit. unit: "kg" for loose items priced per kilo, otherwise "packet", "piece" or "bottle".
- packKg / packL: size of one packet or bottle if said (200 gram = 0.2), else 0.
- stock: how many selling units are in the shop (kg for loose items), 0 if not said.
Use the corrected value if the speaker corrects themselves.`;

async function callGemini(system, userText, schema) {
  const res = await fetch(`${API_BASE}/${encodeURIComponent(MODEL)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: userText }] }],
      generationConfig: { responseMimeType: 'application/json', responseSchema: schema },
    }),
  });
  if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
  const data = await res.json();
  return JSON.parse(data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '');
}

export async function parseCatalogWithGemini(text, products, matchExisting) {
  if (!aiEnabled()) return null;
  try {
    const out = await callGemini(CATALOG_SYSTEM, `Utterance: ${text}`, CATALOG_SCHEMA);
    if (!Array.isArray(out.products) || !out.products.length) return null;
    const newProducts = out.products
      .filter((p) => p && typeof p.name === 'string' && Number(p.price) > 0)
      .map((p) => {
        const alias = p.name.toLowerCase().replace(/\s*\d+(\.\d+)?\s*(kg|g|gm|l|ml)$/i, '').trim();
        return {
          name: p.name, alias, price: Number(p.price), unit: p.unit,
          packKg: Number(p.packKg) > 0 ? Number(p.packKg) : undefined,
          packL: Number(p.packL) > 0 ? Number(p.packL) : undefined,
          stock: Number(p.stock) > 0 ? Number(p.stock) : 0,
          matchId: matchExisting(alias, products),
        };
      });
    return newProducts.length ? { intent: 'catalog_add', items: [], newProducts, unknown: [], switchMode: null } : null;
  } catch (error) {
    console.warn(`Gemini: ${error.status ? `HTTP ${error.status}` : error.name === 'TimeoutError' ? 'timed out' : 'request failed'}, using local parser`);
    return null;
  }
}

export const aiEnabled = () => Boolean(process.env.GEMINI_API_KEY) && process.env.USE_AI !== 'false';
export const aiModel = () => MODEL;

export async function parseWithGemini(text, mode, products) {
  if (!aiEnabled()) return null;

  const catalog = products
    .map((p) => `${p.id} | ${p.name} / ${p.hindi} | unit ${p.unit}${p.packKg ? `, ${p.packKg} kg per packet` : ''}${p.packL ? `, ${p.packL} L each` : ''} | ₹${p.price} | boxQty ${p.boxQty}`)
    .join('\n');

  try {
    const res = await fetch(`${API_BASE}/${encodeURIComponent(MODEL)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: [{ role: 'user', parts: [{ text: `Catalog (id | name | unit | price | boxQty):\n${catalog}\n\nMode: ${mode}\nUtterance: ${text}` }] }],
        generationConfig: { responseMimeType: 'application/json', responseSchema: RESPONSE_SCHEMA },
      }),
    });

    if (!res.ok) {
      // Log only the status, never the request (it carries the API key header).
      console.warn(`Gemini: HTTP ${res.status}, using local parser`);
      return null;
    }

    const data = await res.json();
    const raw = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
    const out = JSON.parse(raw);
    if (!INTENTS.includes(out.intent) || !Array.isArray(out.items)) return null;

    const ids = new Set(products.map((p) => p.id));
    return {
      intent: out.intent,
      items: out.items.filter((i) => ids.has(i.id) && Number.isFinite(i.qty) && i.qty > 0),
      unknown: Array.isArray(out.unknown) ? out.unknown.map(String) : [],
      switchMode: out.intent === 'restock_add' && mode !== 'restock' ? 'restock' : null,
    };
  } catch (error) {
    console.warn(`Gemini: ${error.name === 'TimeoutError' ? 'timed out' : 'request failed'}, using local parser`);
    return null;
  }
}

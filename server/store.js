// Shop state: catalog + stock, live cart, pending bill, past bills and restock list.
// Persisted to a JSON file so the demo survives restarts.

import fs from 'node:fs';
import path from 'node:path';
import { SEED_PRODUCTS, SUPPLIERS, markOf } from './catalog.js';
import { matchExisting } from './parser.js';

const MAX_PRODUCTS = 60;

const DATA_DIR = process.env.DATA_DIR || path.resolve('data');
const FILE = path.join(DATA_DIR, 'store.json');

function freshState() {
  return {
    products: structuredClone(SEED_PRODUCTS),
    cart: [],
    pendingBill: null,
    bills: [],
    restock: [],
    nextBillNo: 101,
  };
}

let state = load();

function load() {
  try {
    const saved = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    if (Array.isArray(saved.products) && saved.products.length) return { ...freshState(), ...saved };
  } catch {
    // first run or unreadable file: start from the seed catalog
  }
  return freshState();
}

function save() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(state));
  } catch (err) {
    console.warn('Could not save store:', err.message);
  }
}

export const getProducts = () => state.products;
const product = (id) => state.products.find((p) => p.id === id);

// ---------- formatting helpers ----------

const r2 = (n) => Math.round(n * 100) / 100;

export function fmtQty(p, qty) {
  if (p.unit === 'kg') return qty < 1 ? `${Math.round(qty * 1000)} gm` : `${r2(qty)} kg`;
  const label = { packet: 'packet', piece: 'piece', bottle: 'bottle' }[p.unit] || p.unit;
  return `${qty} ${label}`;
}

function fmtQtyHindi(p, qty) {
  if (p.unit === 'kg') return qty < 1 ? `${Math.round(qty * 1000)} ग्राम` : `${r2(qty)} किलो`;
  return `${qty} ${{ packet: 'पैकेट', piece: 'पीस', bottle: 'बोतल' }[p.unit] || ''}`;
}

const lineTotal = (p, qty) => Math.round(p.price * qty);

function cartLines(cart) {
  return cart.map(({ id, qty }) => {
    const p = product(id);
    return { id, name: p.name, mark: markOf(p), qty, qtyLabel: fmtQty(p, qty), price: p.price, unit: p.unit, total: lineTotal(p, qty) };
  });
}

const cartTotal = (lines) => lines.reduce((s, l) => s + l.total, 0);

const isToday = (ts) => new Date(ts).toDateString() === new Date().toDateString();

function lowStock() {
  return state.products.filter((p) => p.stock <= p.lowAt).map((p) => ({ id: p.id, name: p.name, mark: markOf(p), stockLabel: fmtQty(p, r2(p.stock)) }));
}

function restockGroups() {
  const groups = {};
  for (const { id, qty } of state.restock) {
    const p = product(id);
    const g = (groups[p.supplier] ||= { supplier: p.supplier, name: SUPPLIERS[p.supplier]?.name || p.supplier, items: [] });
    g.items.push({ id, name: p.name, mark: markOf(p), qty, qtyLabel: fmtQty(p, qty) });
  }
  return Object.values(groups);
}

// Public snapshot sent to every screen.
export function snapshot() {
  const lines = cartLines(state.cart);
  return {
    products: state.products.map(({ aliases, emoji, ...p }) => ({ ...p, mark: markOf(p), stockLabel: fmtQty(p, r2(p.stock)), low: p.stock <= p.lowAt })),
    cart: { lines, total: cartTotal(lines) },
    pendingBill: state.pendingBill,
    restock: restockGroups(),
    lowStock: lowStock(),
    today: summaryData(),
  };
}

function summaryData() {
  const bills = state.bills.filter((b) => isToday(b.paidAt));
  const counts = {};
  for (const b of bills) for (const l of b.lines) counts[l.id] = (counts[l.id] || 0) + (l.unit === 'kg' ? 1 : l.qty);
  const topId = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0];
  return { sales: bills.reduce((s, b) => s + b.total, 0), bills: bills.length, top: topId ? product(topId)?.name : null };
}

// ---------- commands ----------

/**
 * Apply a parsed utterance to the shop.
 * Returns what changed, a Hinglish reply for the screen and a Hindi line for text-to-speech.
 */
export function applyParsed(parsed, mode) {
  const out = { intent: parsed.intent, mode: parsed.switchMode || mode, added: [], reply: '', say: '', warnings: [] };
  if (parsed.intent === 'catalog_add') return { ...out, ...addToCatalog(parsed.newProducts || []) };
  if (mode === 'catalog') return { ...out, ...addToCatalog([]) }; // explains what to say
  const items = parsed.items.filter((i) => product(i.id) && Number.isFinite(i.qty) && i.qty > 0);
  // An item intent with no catalog items (e.g. "2 kilo kaju") means the product isn't stocked.
  if (['add', 'set', 'remove', 'restock_add', 'stock_query'].includes(parsed.intent) && !items.length) {
    parsed = { ...parsed, intent: 'unknown', unknown: parsed.unknown?.length ? parsed.unknown : ['ye saaman'] };
    out.intent = 'unknown';
  }
  const names = (list) => list.map((i) => `${fmtQty(product(i.id), i.qty)} ${product(i.id).name}`).join(', ');
  const namesHi = (list) => list.map((i) => `${fmtQtyHindi(product(i.id), i.qty)} ${product(i.id).hindi}`).join(', ');

  switch (parsed.intent) {
    case 'add': {
      if (state.pendingBill) state.pendingBill = null; // a new item reopens the bill
      for (const it of items) {
        const p = product(it.id);
        const line = state.cart.find((c) => c.id === it.id);
        let qty = r2((line?.qty || 0) + it.qty);
        if (qty > p.stock) {
          out.warnings.push(`${p.name}: sirf ${fmtQty(p, r2(p.stock))} bacha hai`);
          qty = r2(p.stock);
        }
        if (qty <= 0) continue;
        if (line) line.qty = qty; else state.cart.push({ id: it.id, qty });
        out.added.push({ id: it.id, qty: it.qty, qtyLabel: fmtQty(p, it.qty), name: p.name, mark: markOf(p) });
      }
      const total = cartTotal(cartLines(state.cart));
      out.reply = out.added.length ? `Jod diya: ${names(out.added)}. Total ₹${total}` : 'Kuch add nahi hua';
      out.say = out.added.length ? `${namesHi(out.added)} जोड़ दिया. कुल ${total} रुपये.` : 'माफ़ कीजिए, समझ नहीं आया.';
      break;
    }
    case 'set': {
      for (const it of items) {
        const p = product(it.id);
        const qty = Math.min(it.qty, r2(p.stock));
        const line = state.cart.find((c) => c.id === it.id);
        if (line) line.qty = qty; else state.cart.push({ id: it.id, qty });
      }
      state.pendingBill = null;
      out.reply = `Badal diya: ${names(items)}. Total ₹${cartTotal(cartLines(state.cart))}`;
      out.say = `${namesHi(items)} कर दिया.`;
      break;
    }
    case 'remove': {
      state.cart = state.cart.filter((c) => !items.some((i) => i.id === c.id));
      state.pendingBill = null;
      out.reply = `Hata diya: ${items.map((i) => product(i.id).name).join(', ')}`;
      out.say = `${items.map((i) => product(i.id).hindi).join(', ')} हटा दिया.`;
      break;
    }
    case 'clear': {
      state.cart = [];
      state.pendingBill = null;
      out.reply = 'Cart khaali. Naya grahak!';
      out.say = 'सब हटा दिया. नया ग्राहक.';
      break;
    }
    case 'checkout':
      return { ...out, ...checkout() };
    case 'paid':
      return { ...out, ...markPaid() };
    case 'restock_add': {
      for (const it of items) {
        const line = state.restock.find((r) => r.id === it.id);
        if (line) line.qty = r2(line.qty + it.qty); else state.restock.push({ id: it.id, qty: it.qty });
        out.added.push({ id: it.id, qty: it.qty, qtyLabel: fmtQty(product(it.id), it.qty), name: product(it.id).name, mark: markOf(product(it.id)) });
      }
      out.mode = 'restock';
      out.reply = `Parchi mein likh diya: ${names(items)}`;
      out.say = `${namesHi(items)} पर्ची में लिख दिया.`;
      break;
    }
    case 'receive':
      return { ...out, ...receiveRestock() };
    case 'stock_query': {
      const parts = items.map((i) => product(i.id));
      out.reply = parts.map((p) => `${p.name}: ${fmtQty(p, r2(p.stock))} bacha hai`).join(' · ');
      out.say = parts.map((p) => `${p.hindi} ${fmtQtyHindi(p, r2(p.stock))} बचा है`).join('. ');
      break;
    }
    case 'summary': {
      const s = summaryData();
      const low = lowStock();
      out.reply = `Aaj ₹${s.sales} ki bikri, ${s.bills} bill${s.top ? `, sabse zyada ${s.top}` : ''}${low.length ? `. Khatam hone wale: ${low.map((l) => l.name).join(', ')}` : ''}`;
      out.say = `आज ${s.sales} रुपये की बिक्री हुई, ${s.bills} ${s.bills === 1 ? 'बिल बना' : 'बिल बने'}.${low.length ? ` ${low.length} चीज़ें खत्म होने वाली हैं.` : ''}`;
      break;
    }
    default: {
      out.intent = 'unknown';
      out.reply = parsed.unknown.length ? `Ye item list mein nahi hai: "${parsed.unknown[0]}"` : 'Samajh nahi aaya, phir se boliye';
      out.say = parsed.unknown.length ? 'ये सामान लिस्ट में नहीं है.' : 'समझ नहीं आया, फिर से बोलिए.';
    }
  }
  save();
  return out;
}

function uniqueId(name) {
  const base = String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'item';
  let id = base;
  for (let n = 2; product(id); n++) id = `${base}-${n}`;
  return id;
}

// Create new products (or update price/stock of existing ones) from a spoken catalog entry.
function addToCatalog(newProducts) {
  const added = [];
  const warnings = [];
  for (const np of newProducts) {
    const name = String(np.name || '').trim().slice(0, 40);
    const price = Number(np.price);
    if (!name || !Number.isFinite(price) || price <= 0) { warnings.push('Naam aur daam dono boliye'); continue; }
    const stock = Number.isFinite(Number(np.stock)) && Number(np.stock) > 0 ? r2(Number(np.stock)) : 0;

    let p = np.matchId ? product(np.matchId) : null;
    const isNew = !p;
    if (p) {
      p.price = r2(price);
      if (stock > 0) p.stock = stock;
    } else {
      if (state.products.length >= MAX_PRODUCTS) { warnings.push('Dukaan bhar gayi, aur saaman nahi jod sakte'); break; }
      // A well-known product (e.g. "पारले जी" after emptying the shop) keeps its proper name, supplier and aliases.
      const knownId = matchExisting(np.alias || name, SEED_PRODUCTS);
      const known = knownId && SEED_PRODUCTS.find((s) => s.id === knownId);
      if (known && !product(known.id)) {
        p = { ...structuredClone(known), price: r2(price), stock, lowAt: Math.max(known.lowAt, 1), addedByVoice: true };
        state.products.push(p);
        p.addedByVoice = true;
        added.push({ id: p.id, name: p.name, mark: markOf(p), price: p.price, unit: p.unit, isNew: true, qtyLabel: fmtQty(p, r2(p.stock)) });
        continue;
      }
      const unit = ['kg', 'packet', 'piece', 'bottle'].includes(np.unit) ? np.unit : 'packet';
      p = {
        id: uniqueId(name), name, hindi: name, unit,
        ...(np.packKg > 0 ? { packKg: np.packKg } : {}), ...(np.packL > 0 ? { packL: np.packL } : {}),
        price: r2(price), stock,
        lowAt: Math.max(unit === 'kg' ? 1 : 2, Math.round(stock * 0.2)),
        boxQty: unit === 'kg' ? 10 : 12,
        supplier: unit === 'kg' ? 'mandi' : 'fmcg',
        aliases: [np.alias || name].filter(Boolean),
        addedByVoice: true,
      };
      state.products.push(p);
    }
    p.addedByVoice = true;
    added.push({ id: p.id, name: p.name, mark: markOf(p), price: p.price, unit: p.unit, isNew, qtyLabel: fmtQty(p, r2(p.stock)) });
  }
  save();
  if (!added.length) {
    return { intent: 'unknown', mode: 'catalog', reply: warnings[0] || 'Naam, daam aur stock boliye: "Tata namak 1 kilo 28 rupay, 40 packet hain"', say: 'नाम, दाम और स्टॉक बोलिए.', warnings };
  }
  const per = (a) => (a.unit === 'kg' ? '/kg' : '');
  return {
    intent: 'catalog_add', mode: 'catalog', added, warnings,
    reply: `${added.map((a) => `${a.isNew ? 'Added' : 'Updated'}: ${a.name} ₹${a.price}${per(a)}, stock ${a.qtyLabel}`).join(' · ')}`,
    say: added.map((a) => `${a.name}, ${a.price} रुपये, ${a.isNew ? 'जोड़ दिया' : 'अपडेट कर दिया'}`).join('. '),
  };
}

export function emptyCatalog() {
  state.products = [];
  state.cart = [];
  state.pendingBill = null;
  state.restock = [];
  save();
}

export function checkout() {
  const lines = cartLines(state.cart);
  if (!lines.length) return { intent: 'checkout', reply: 'Cart khaali hai', say: 'अभी कुछ नहीं जोड़ा.' };
  const total = cartTotal(lines);
  state.pendingBill = { no: state.nextBillNo, lines, total, createdAt: Date.now() };
  save();
  return { intent: 'checkout', reply: `Bill #${state.pendingBill.no}: ₹${total}. QR scan karke pay karein`, say: `कुल ${total} रुपये. क्यूआर स्कैन करके पेमेंट कीजिए.` };
}

export function markPaid() {
  if (!state.pendingBill) {
    if (!state.cart.length) return { intent: 'paid', reply: 'Koi bill pending nahi hai', say: 'कोई बिल बाकी नहीं है.' };
    checkout();
  }
  const bill = { ...state.pendingBill, paidAt: Date.now() };
  for (const l of bill.lines) {
    const p = product(l.id);
    if (p) p.stock = Math.max(0, r2(p.stock - l.qty));
  }
  state.bills.push(bill);
  state.nextBillNo += 1;
  state.cart = [];
  state.pendingBill = null;
  save();
  const low = lowStock();
  return {
    intent: 'paid',
    paidBill: bill,
    reply: `₹${bill.total} mil gaye. Dhanyavaad!${low.length ? ` Low stock: ${low.map((l) => l.name).join(', ')}` : ''}`,
    say: `${bill.total} रुपये मिल गए. धन्यवाद!${low.length ? ` ${low.map((l) => product(l.id).hindi).join(', ')} कम बचा है.` : ''}`,
  };
}

export function receiveRestock() {
  if (!state.restock.length) return { intent: 'receive', reply: 'Parchi khaali hai', say: 'पर्ची खाली है.' };
  const received = state.restock.map(({ id, qty }) => {
    const p = product(id);
    p.stock = r2(p.stock + qty);
    return { id, qty, name: p.name, mark: markOf(p), qtyLabel: fmtQty(p, qty) };
  });
  state.restock = [];
  save();
  return { intent: 'receive', received, reply: `Maal shelf pe laga diya: ${received.map((r) => `${r.qtyLabel} ${r.name}`).join(', ')}`, say: 'माल आ गया, शेल्फ पर लगा दिया.' };
}

export function removeFromCart(id) {
  state.cart = state.cart.filter((c) => c.id !== id);
  state.pendingBill = null;
  save();
}

export function removeFromRestock(id) {
  state.restock = state.restock.filter((r) => r.id !== id);
  save();
}

export function addLowStockToRestock() {
  for (const p of state.products.filter((x) => x.stock <= x.lowAt)) {
    if (!state.restock.some((r) => r.id === p.id)) state.restock.push({ id: p.id, qty: p.boxQty || 10 });
  }
  save();
}

export function resetDemo() {
  state = freshState();
  save();
}

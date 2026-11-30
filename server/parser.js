// Local Hinglish order parser. Works offline with no API key.
//
// Turns speech like "1 kilo namak, do Parle-G aur 20 rupay ka dhaniya"
// (in Latin or Devanagari script) into structured actions against the catalog.

// ---------- text normalisation ----------

const DEV_DIGITS = '०१२३४५६७८९';

export function normalize(input) {
  let t = String(input || '').normalize('NFC').toLowerCase();
  t = t.replace(/[०-९]/g, (d) => String(DEV_DIGITS.indexOf(d)));
  t = t.replace(/₹\s*(\d+(?:\.\d+)?)/g, '$1 rupay ');
  t = t.replace(/(\d)(kg|gm|g|ml|ltr|l|kilo)\b/g, '$1 $2');
  t = t.replace(/[,।!?;:"'()\-/+&*]+/g, ' ');
  t = t.replace(/\.(?!\d)/g, ' ');
  return t.replace(/\s+/g, ' ').trim();
}

// Build lookup tables with normalised keys, so Devanagari nukta forms match.
const table = (obj) => Object.fromEntries(Object.entries(obj).map(([k, v]) => [normalize(k), v]));
const set = (arr) => new Set(arr.map(normalize));

const NUMBERS = table({
  ek: 1, एक: 1, one: 1, do: 2, दो: 2, two: 2, teen: 3, tin: 3, तीन: 3, three: 3,
  char: 4, chaar: 4, चार: 4, four: 4, paanch: 5, panch: 5, पांच: 5, पाँच: 5, five: 5,
  chhe: 6, chhah: 6, chah: 6, छह: 6, छः: 6, six: 6, saat: 7, सात: 7, seven: 7,
  aath: 8, आठ: 8, eight: 8, nau: 9, नौ: 9, nine: 9, das: 10, दस: 10, ten: 10,
  gyarah: 11, ग्यारह: 11, barah: 12, baarah: 12, बारह: 12, twelve: 12,
  pandrah: 15, पंद्रह: 15, bees: 20, बीस: 20, twenty: 20, pachchis: 25, pachis: 25, पच्चीस: 25,
  tees: 30, तीस: 30, chalis: 40, chaalis: 40, चालीस: 40, pachas: 50, pachaas: 50, पचास: 50, fifty: 50,
  साठ: 60, sattar: 70, सत्तर: 70, assi: 80, अस्सी: 80, nabbe: 90, नब्बे: 90,
});
const FRACTIONS = table({ aadha: 0.5, adha: 0.5, aadhi: 0.5, आधा: 0.5, आधी: 0.5, half: 0.5,
  dedh: 1.5, derh: 1.5, डेढ़: 1.5, डेढ: 1.5, dhai: 2.5, dhaai: 2.5, ढाई: 2.5 });
const ADDERS = table({ sava: 0.25, सवा: 0.25, saade: 0.5, sade: 0.5, साढ़े: 0.5, साढे: 0.5 });
const MULTIPLIERS = table({ sau: 100, सौ: 100, hundred: 100, hazaar: 1000, hazar: 1000, हज़ार: 1000, हजार: 1000, thousand: 1000 });

// Words that make a following "do" mean "give", not "two" (e.g. "de do", "hata do").
const DO_GIVE_PREV = set(['de', 'दे', 'kar', 'कर', 'hata', 'हटा', 'nikal', 'निकाल', 'rakh', 'रख', 'bhej', 'भेज',
  'daal', 'dal', 'डाल', 'la', 'ला', 'bata', 'बता', 'mangwa', 'मंगवा', 'jod', 'जोड़', 'likh', 'लिख']);

const UNITS = table({
  kilo: 'kg', kg: 'kg', kgs: 'kg', kilogram: 'kg', किलो: 'kg', केजी: 'kg',
  gram: 'g', grams: 'g', gm: 'g', g: 'g', ग्राम: 'g',
  paav: 'paav', pav: 'paav', pao: 'paav', पाव: 'paav',
  litre: 'l', liter: 'l', ltr: 'l', l: 'l', लीटर: 'l', ml: 'ml', एमएल: 'ml',
  packet: 'pack', packets: 'pack', pack: 'pack', pkt: 'pack', paket: 'pack', पैकेट: 'pack', पैकेट्स: 'pack', पॉकेट: 'pack',
  bottle: 'pack', bottles: 'pack', बोतल: 'pack', piece: 'piece', pieces: 'piece', pc: 'piece', नग: 'piece', पीस: 'piece',
  dozen: 'dozen', darjan: 'dozen', दर्जन: 'dozen',
  peti: 'box', box: 'box', carton: 'box', dabba: 'box', पेटी: 'box', डिब्बा: 'box', डिब्बे: 'box', बॉक्स: 'box',
  bori: 'box', बोरी: 'box',
});
// Includes how Chrome's hi-IN speech recognition writes "Rs" ("आरएस") and short forms.
const RUPEE = set(['rupay', 'rupaye', 'rupye', 'rupees', 'rupee', 'rs', 'rupiya', 'rupaiya', 'inr',
  'रुपये', 'रुपए', 'रुपया', 'रूपये', 'रुपय', 'रुपैया', 'आरएस', 'आर एस', 'रु', 'रू', 'रुपीज़', 'रुपीज', 'रुपीस']);
const KA = set(['ka', 'ki', 'ke', 'का', 'की', 'के']);

const KEYWORDS = {
  remove: set(['hata', 'hatao', 'hatado', 'हटा', 'हटाओ', 'हटादो', 'nikal', 'nikalo', 'निकाल', 'निकालो', 'remove', 'cancel', 'कैंसल']),
  set: set(['kar', 'karo', 'कर', 'करो', 'karna', 'करना']),
  all: set(['sab', 'सब', 'saara', 'सारा', 'poora', 'पूरा', 'all']),
  checkout: set(['bill', 'बिल', 'total', 'टोटल', 'hua', 'हुआ', 'hue', 'हुए', 'qr']),
  stock: set(['bacha', 'bachi', 'bache', 'बचा', 'बची', 'बचे', 'stock', 'स्टॉक']),
  summary: set(['hisaab', 'hisab', 'हिसाब', 'bikri', 'बिक्री', 'summary', 'kamai', 'कमाई', 'sale', 'sales']),
  paid: set(['paid', 'pay', 'payment', 'पेमेंट', 'mil', 'मिल', 'paise', 'पैसे']),
  arrived: set(['aa', 'आ', 'aaya', 'आया', 'aayi', 'आई', 'aaye', 'आए', 'received', 'pahunch', 'पहुंच']),
  restock: set(['mangwa', 'mangwana', 'mangwao', 'मंगवा', 'मंगवाना', 'मंगवाओ', 'mangao', 'मंगाओ', 'मंगाना', 'supplier', 'सप्लायर', 'order']),
};

// ---------- alias matching ----------

function levenshtein(a, b) {
  if (a === b) return 0;
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

// Everyday words that must never fuzzy-match a product ("hai" vs "chai").
const STOPWORDS = set(['hai', 'hain', 'aur', 'bhi', 'hata', 'hatao', 'mil', 'maal', 'kitna', 'kitni', 'kitne',
  'chahiye', 'chaiye', 'wala', 'wali', 'dena', 'dijiye', 'bhaiya', 'gaya', 'gaye', 'karo', 'batao', 'packet', 'kilo']);

function tokenMatches(spoken, alias) {
  if (spoken === alias) return true;
  // Fuzzy matching only for longer Latin words (typos like "bisuit", "maggie").
  if (!/^[a-z]+$/.test(alias) || alias.length < 5 || STOPWORDS.has(spoken)) return false;
  const allowed = alias.length >= 7 ? 2 : 1;
  return Math.abs(spoken.length - alias.length) <= allowed && levenshtein(spoken, alias) <= allowed;
}

let aliasCache = null;
function aliasIndex(products) {
  // Products can be added by voice, so key the cache on the current product list.
  const key = products.map((p) => `${p.id}:${(p.aliases || []).length}`).join(',');
  if (aliasCache && aliasCache.key === key) return aliasCache.list;
  const list = [];
  for (const p of products) {
    for (const a of [...(p.aliases || []), p.name, p.hindi]) {
      const tokens = normalize(a).split(' ').filter(Boolean);
      if (tokens.length) list.push({ id: p.id, tokens });
    }
  }
  list.sort((x, y) => y.tokens.length - x.tokens.length); // longest alias wins
  aliasCache = { key, list };
  return list;
}

function findItemMatches(tokens, products) {
  const aliases = aliasIndex(products);
  const taken = new Array(tokens.length).fill(false);
  const matches = [];
  for (const { id, tokens: at } of aliases) {
    for (let i = 0; i + at.length <= tokens.length; i++) {
      let ok = true;
      for (let k = 0; k < at.length; k++) {
        if (taken[i + k] || !tokenMatches(tokens[i + k], at[k])) { ok = false; break; }
      }
      if (!ok) continue;
      // Number words like "do" must never be read as an item name.
      if (at.length === 1 && (NUMBERS[tokens[i]] !== undefined || UNITS[tokens[i]])) continue;
      for (let k = 0; k < at.length; k++) taken[i + k] = true;
      matches.push({ id, start: i, end: i + at.length });
    }
  }
  return matches.sort((a, b) => a.start - b.start);
}

// ---------- quantity parsing ----------

function parseQuantity(tokens) {
  let value = null;
  let add = 0;
  let unit = null;
  let money = false;
  let lastWasMult = false;
  let numberAt = -1;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (/^\d+(\.\d+)?$/.test(t)) {
      value = value !== null && lastWasMult ? value + parseFloat(t) : parseFloat(t);
      numberAt = i; lastWasMult = false;
    } else if (NUMBERS[t] !== undefined) {
      if ((t === 'do' || t === 'दो') && i > 0 && DO_GIVE_PREV.has(tokens[i - 1])) continue;
      value = value !== null && lastWasMult ? value + NUMBERS[t] : NUMBERS[t];
      numberAt = i; lastWasMult = false;
    } else if (FRACTIONS[t] !== undefined) {
      value = FRACTIONS[t]; numberAt = i; lastWasMult = false;
    } else if (ADDERS[t] !== undefined) {
      add = ADDERS[t];
    } else if (MULTIPLIERS[t] !== undefined) {
      value = (value ?? 1) * MULTIPLIERS[t]; numberAt = i; lastWasMult = true;
    } else if (UNITS[t]) {
      // "paav kilo" means a quarter kilo, so "kilo" must not override "paav".
      if (!(unit === 'paav' && UNITS[t] === 'kg')) unit = UNITS[t];
    } else if (RUPEE.has(t)) {
      money = true;
    } else if (KA.has(t) && numberAt === i - 1 && !unit) {
      money = true; // "20 ka dhaniya" means twenty rupees' worth
    }
  }
  if (value !== null) value += add;
  else if (add === 0.25) value = 1.25; // "sava kilo" on its own means 1.25
  return { value, unit, money };
}

const round = (n, d = 3) => Math.round(n * 10 ** d) / 10 ** d;

// Convert a spoken quantity into the product's own selling unit.
export function toProductQty(product, { value, unit, money }) {
  const isLoose = product.unit === 'kg';
  if (money && value) {
    return isLoose ? round(value / product.price) : Math.max(1, Math.floor(value / product.price));
  }
  let n = value ?? (unit === 'paav' ? 1 : 1);
  let qty;
  switch (unit) {
    case 'kg': qty = isLoose ? n : product.packKg ? n / product.packKg : n; break;
    case 'g': qty = isLoose ? n / 1000 : product.packKg ? n / 1000 / product.packKg : n; break;
    case 'paav': qty = isLoose ? n * 0.25 : product.packKg ? (n * 0.25) / product.packKg : n; break;
    case 'l': qty = product.packL ? n / product.packL : n; break;
    case 'ml': qty = product.packL ? n / 1000 / product.packL : n; break;
    case 'dozen': qty = n * 12; break;
    case 'box': qty = n * (product.boxQty || 1); break;
    default: qty = n;
  }
  return isLoose ? round(qty) : Math.max(1, Math.round(qty));
}

// ---------- catalog setup by voice ----------
// "Tata namak 1 kilo 28 rupay, 40 packet hain" -> new product with price, pack size and stock.

const PER = set(['per', 'prati', 'प्रति', 'ka', 'ki', 'ke', 'का', 'की', 'के', 'ek', 'एक']);
const SPLIT = set(['aur', 'और', 'phir', 'फिर', 'next', 'agla', 'अगला']);
const NAME_FILLER = set(['naya', 'nayi', 'new', 'saaman', 'saman', 'item', 'product', 'add', 'karo', 'jodo', 'wala', 'wali',
  'daam', 'dam', 'price', 'keemat', 'kimat', 'stock', 'mrp', 'दाम', 'कीमत', 'स्टॉक',
  'ka', 'ki', 'ke', 'का', 'की', 'के', 'नया', 'नई', 'सामान', 'वाला', 'वाली', 'hai', 'hain', 'है', 'हैं']);

// Read a number phrase starting at tokens[i]. Returns { value, end } or null.
// Handles "28", "do sau" (200), "dhai sau" (250), "do sau pachas" (250), "saade teen" (3.5), "sava" (1.25).
const baseNumber = (t) => (/^\d+(\.\d+)?$/.test(t || '') ? parseFloat(t) : NUMBERS[t] ?? FRACTIONS[t]);

function readNumberAt(tokens, i) {
  let j = i;
  let add = 0;
  if (ADDERS[tokens[j]] !== undefined) { add = ADDERS[tokens[j]]; j++; }
  let value = baseNumber(tokens[j]);
  if (value === undefined) {
    if (MULTIPLIERS[tokens[j]] !== undefined) value = 1; // "sau rupay" = 100
    else return add === 0.25 ? { value: 1.25, end: j } : null;
  } else {
    j++;
  }
  let multiplied = false;
  while (MULTIPLIERS[tokens[j]] !== undefined) { value *= MULTIPLIERS[tokens[j]]; j++; multiplied = true; }
  if (multiplied && baseNumber(tokens[j]) !== undefined) { value += baseNumber(tokens[j]); j++; }
  return { value: value + add, end: j };
}

const titleCase = (w) => (/^[a-z]/.test(w) ? w[0].toUpperCase() + w.slice(1) : w);
const sizeLabel = (n, u) => `${n}${{ kg: 'kg', g: 'g', l: 'L', ml: 'ml' }[u]}`;

function parseCatalogSegment(tokens, products) {
  // 1. Price: "28 rupay" or "Rs 28" / "आरएस 28".
  let price = null, priceStart = -1, after = -1;
  for (let i = 0; i < tokens.length; i++) {
    const n = readNumberAt(tokens, i);
    if (!n) continue;
    if (RUPEE.has(tokens[n.end])) { price = n.value; priceStart = i; after = n.end + 1; break; }
    if (i > 0 && RUPEE.has(tokens[i - 1])) { price = n.value; priceStart = i - 1; after = n.end; break; }
    i = n.end - 1;
  }
  // Fallback with no rupee word ("Parle-G 10, 50 packet"): the first bare number
  // (not followed by a unit like kilo or packet) is the price.
  if (price === null) {
    for (let i = 0; i < tokens.length; i++) {
      const n = readNumberAt(tokens, i);
      if (!n) continue;
      if (!UNITS[tokens[n.end]]) { price = n.value; priceStart = i; after = n.end; break; }
      i = n.end - 1;
    }
  }
  if (price === null) return { error: 'price' };

  // 2. "900 rupay kilo" / "rupay per kilo" means a loose item priced per kg.
  let perUnit = null;
  let k = after;
  while (k < tokens.length && PER.has(tokens[k])) k++;
  if (['kg', 'l'].includes(UNITS[tokens[k]])) { perUnit = UNITS[tokens[k]]; after = k + 1; }

  // 3. Stock: the first number after the price, with its unit.
  let stock = null, stockUnit = null;
  for (let i = after; i < tokens.length; i++) {
    const n = readNumberAt(tokens, i);
    if (!n) continue;
    stock = n.value;
    stockUnit = UNITS[tokens[n.end]] || null;
    break;
  }

  // 4. Name and pack size: words before the price, size = "1 kilo", "200 gram", "500 ml".
  const before = tokens.slice(0, priceStart);
  let nameTokens = before, size = null;
  for (let i = 0; i < before.length; i++) {
    const n = readNumberAt(before, i);
    if (!n) continue;
    const u = UNITS[before[n.end]];
    if (['kg', 'g', 'l', 'ml'].includes(u)) size = { value: n.value, unit: u };
    nameTokens = before.slice(0, i);
    break;
  }
  // Drop unit words from the name, but keep a one-letter "g" that is part of a brand ("Parle G").
  nameTokens = nameTokens.filter((t, i) => !NAME_FILLER.has(t) && (UNITS[t] === undefined || (t.length === 1 && i > 0)));
  if (!nameTokens.length) return { error: 'name' };

  // 5. Selling unit.
  let unit = 'packet', packKg, packL;
  if (perUnit === 'kg' || (!size && stockUnit === 'kg' && !perUnit)) unit = 'kg';
  else if (perUnit === 'l') { unit = 'bottle'; packL = 1; }
  else if (size) {
    if (size.unit === 'kg' || size.unit === 'g') packKg = size.unit === 'kg' ? size.value : size.value / 1000;
    else { packL = size.unit === 'l' ? size.value : size.value / 1000; unit = stockUnit === 'pack' ? 'packet' : 'bottle'; }
  } else if (stockUnit === 'piece' || stockUnit === 'dozen') unit = 'piece';

  // 6. Stock in the selling unit.
  let qty = 0;
  if (stock !== null) {
    if (unit === 'kg') qty = stockUnit === 'g' ? stock / 1000 : stockUnit === 'paav' ? stock * 0.25 : stock;
    else qty = stockUnit === 'dozen' ? stock * 12 : stockUnit === 'box' ? stock * 12 : Math.round(stock);
  }

  const baseName = nameTokens.map(titleCase).join(' ');
  const existing = findItemMatches(nameTokens, products)[0];
  return {
    name: size ? `${baseName} ${sizeLabel(size.value, size.unit)}` : baseName,
    alias: nameTokens.join(' '),
    price: round(price, 2),
    unit, packKg, packL,
    stock: round(qty),
    matchId: existing && existing.start === 0 && existing.end === nameTokens.length ? existing.id : null,
  };
}

export function parseCatalog(text, products) {
  const tokens = normalize(text).split(' ').filter(Boolean);
  // Several products in one breath: "... 28 rupay aur Parle-G 10 rupay ...".
  const segments = [[]];
  for (const t of tokens) {
    if (SPLIT.has(t)) segments.push([]);
    else segments[segments.length - 1].push(t);
  }
  const merged = [];
  for (const seg of segments) {
    if (!seg.length) continue;
    const hasPrice = seg.some((t) => RUPEE.has(t)) || seg.some((t, i) => readNumberAt(seg, i) && !UNITS[seg[readNumberAt(seg, i).end]]);
    if (!hasPrice && merged.length) merged[merged.length - 1].push(...seg);
    else merged.push(seg);
  }
  const newProducts = [];
  const problems = [];
  for (const seg of merged) {
    const r = parseCatalogSegment(seg, products);
    if (r.error) problems.push(r.error); else newProducts.push(r);
  }
  return {
    intent: newProducts.length ? 'catalog_add' : 'unknown',
    items: [], newProducts,
    unknown: newProducts.length ? [] : [problems.includes('price') ? 'price' : text.trim()],
    switchMode: null,
  };
}

// Used by the Gemini path to find an existing product by spoken name.
export function matchExisting(name, products) {
  const tokens = normalize(name).split(' ').filter(Boolean);
  const m = findItemMatches(tokens, products)[0];
  return m && m.start === 0 && m.end === tokens.length ? m.id : null;
}

// ---------- intent detection ----------

const hasAny = (tokens, words) => tokens.some((t) => words.has(t));

/**
 * Parse one utterance.
 * In "catalog" mode it returns { intent: 'catalog_add', newProducts: [...] } instead.
 * @returns {{intent: string, items: {id: string, qty: number}[], unknown: string[], switchMode: string|null}}
 */
export function parseUtterance(text, mode, products) {
  if (mode === 'catalog') return parseCatalog(text, products);
  const tokens = normalize(text).split(' ').filter(Boolean);
  const result = { intent: 'unknown', items: [], unknown: [], switchMode: null };
  if (!tokens.length) return result;

  const matches = findItemMatches(tokens, products);
  const byId = Object.fromEntries(products.map((p) => [p.id, p]));

  // Assign quantity words to each item: prefer words before the item
  // ("2 parle g"), else words after it ("parle g 50 packet").
  let cursor = 0;
  matches.forEach((m, idx) => {
    const nextStart = idx + 1 < matches.length ? matches[idx + 1].start : tokens.length;
    let q = parseQuantity(tokens.slice(cursor, m.start));
    cursor = m.end;
    if (q.value === null && !q.unit) {
      const after = tokens.slice(m.end, nextStart);
      // Only take trailing words up to the first number of the next item.
      const qa = parseQuantity(after.slice(0, Math.min(after.length, 3)));
      if (qa.value !== null || qa.unit) { q = qa; cursor = m.end + Math.min(after.length, 3); }
    }
    result.items.push({ id: m.id, qty: toProductQty(byId[m.id], q) });
  });

  // Words with a number that matched no product, e.g. "2 kilo kaju".
  if (!matches.length && parseQuantity(tokens).value !== null) result.unknown.push(text.trim());

  const has = (k) => hasAny(tokens, KEYWORDS[k]);
  const joined = ` ${tokens.join(' ')} `;

  if (has('restock') && mode !== 'restock') result.switchMode = 'restock';

  if (has('paid') && (joined.includes(' mil ') || joined.includes(' मिल ') || joined.includes('paid') || joined.includes(' ho ') || joined.includes(' हो ') || joined.includes('payment'))) {
    result.intent = 'paid';
  } else if (has('summary') && !matches.length) {
    result.intent = 'summary';
  } else if (has('stock') && matches.length) {
    result.intent = 'stock_query';
  } else if (has('arrived') && (mode === 'restock' || joined.includes('maal') || joined.includes('माल')) && !has('restock')) {
    result.intent = 'receive';
  } else if (has('remove') && has('all') && !matches.length) {
    result.intent = 'clear';
  } else if (has('remove') && matches.length) {
    result.intent = 'remove';
  } else if (has('set') && matches.length && !has('restock')) {
    result.intent = 'set';
  } else if (matches.length) {
    result.intent = mode === 'restock' || result.switchMode === 'restock' ? 'restock_add' : 'add';
  } else if (has('checkout')) {
    result.intent = 'checkout';
  }
  return result;
}

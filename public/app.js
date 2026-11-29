// Bolo Dukaan counter screen: shop scene, voice input, live bill and restock parchi.

const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Small DOM helper that always uses textContent (never innerHTML) for data.
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== null) el.setAttribute(k, v);
  }
  for (const c of children.flat()) if (c !== null && c !== undefined) el.append(c instanceof Node ? c : String(c));
  return el;
}

const EXAMPLES = {
  sale: ['1 kilo namak, 2 Parle-G, 20 rupay ka dhaniya', 'do Maggi aur ek dozen ande', 'Parle-G hata do', 'QR banao', 'paise mil gaye', 'Maggi kitni bachi hai?', 'aaj ka hisaab'],
  restock: ['50 packet biscuit chahiye', '2 peti Maggi aur 10 kilo cheeni mangwana hai', 'maal aa gaya'],
  catalog: ['Tata namak 1 kilo 28 rupay, 40 packet hain', 'Haldiram bhujia 200 gram 50 rupay, 20 packet', 'Kaju 900 rupay kilo, 5 kilo hai', 'Amul butter 100 gram 60 rupay, 15 packet', 'Parle-G 12 rupay'],
};

let mode = 'sale';
let latest = null;
let config = { shopName: 'Bolo Dukaan', upiId: '', brain: 'local' };
let ttsOn = true;
let animating = false;
let animQueue = Promise.resolve();
const tiles = {};

// ---------- boot ----------

async function boot() {
  try {
    config = await (await fetch('/api/config')).json();
  } catch { /* keep defaults */ }
  $('shopName').textContent = config.shopName;
  $('boardName').textContent = config.shopName;
  $('upiId').textContent = config.upiId ? `UPI: ${config.upiId}` : 'Demo QR: scan karke dekhiye';
  const badge = $('brainBadge');
  badge.textContent = config.brain === 'gemini' ? '🧠 Gemini' : '🧠 Local parser';
  badge.classList.toggle('ai', config.brain === 'gemini');
  setMode('sale');
  connect();
  placeKeeperHome(false);
  window.addEventListener('resize', () => placeKeeperHome(false));
}

function connect() {
  const es = new EventSource('/api/events');
  es.onmessage = (msg) => {
    const { state, event } = JSON.parse(msg.data);
    latest = state;
    render(state);
    if (event) handleEvent(event);
  };
  es.onerror = () => showReply('Server se connection toot gaya, dobara jod rahe hain…', true);
}

// ---------- rendering ----------

function render(state) {
  renderShelves(state.products);
  renderCart(state);
  renderRestock(state);
  renderCatalog(state);
  renderLowStock(state.lowStock);
  $('statSales').textContent = `₹${state.today.sales}`;
  $('statBills').textContent = state.today.bills;
  $('statTop').textContent = state.today.top || '-';
  if (!animating) renderBasket(state);
}

let shelvesReady = false;

function renderShelves(products) {
  const shelves = $('shelves');
  // Remove tiles for products that no longer exist (e.g. after "Khaali dukaan").
  const ids = new Set(products.map((p) => p.id));
  for (const id of Object.keys(tiles)) {
    if (!ids.has(id)) { tiles[id].remove(); delete tiles[id]; }
  }
  let emptyMsg = shelves.querySelector('.shelves-empty');
  if (!products.length && !emptyMsg) {
    emptyMsg = h('div', { class: 'shelves-empty' }, '🧹 Shelf khaali hai. "Naya Saaman" mein boliye: "Tata namak 1 kilo 28 rupay, 40 packet hain"');
    shelves.append(emptyMsg);
  } else if (products.length && emptyMsg) {
    emptyMsg.remove();
  }
  for (const p of products) {
    let tile = tiles[p.id];
    if (!tile) {
      tile = h('div', { class: 'tile', 'data-id': p.id, title: `${p.name} - ₹${p.price}/${p.unit}`, onclick: () => tapTile(p.id) },
        h('span', { class: 'price' }, `₹${p.price}`),
        h('span', { class: 'emoji' }, p.emoji),
        h('div', { class: 'name' }, p.name),
        h('div', { class: 'stock' }));
      tiles[p.id] = tile;
      shelves.append(tile);
      if (shelvesReady) tile.classList.add('fresh');
    }
    tile.querySelector('.price').textContent = `₹${p.price}`;
    tile.querySelector('.stock').textContent = p.stockLabel;
    tile.classList.toggle('low', p.low && p.stock > 0);
    tile.classList.toggle('empty', p.stock <= 0);
  }
  shelvesReady = true;
}

function renderCatalog(state) {
  const recent = state.products.filter((p) => p.addedByVoice).slice(-8).reverse();
  if (!recent.length) {
    $('catalogLines').replaceChildren(h('li', { class: 'empty-msg' }, 'Abhi kuch nahi joda. Mic dabake boliye 🎤'));
    return;
  }
  $('catalogLines').replaceChildren(...recent.map((p) => h('li', { class: 'cat' },
    h('span', { class: 'e' }, p.emoji),
    h('span', {}, h('div', { class: 'n' }, p.name), h('div', { class: 'q' }, `Stock: ${p.stockLabel}`)),
    h('span', { class: 't' }, `₹${p.price}${p.unit === 'kg' ? '/kg' : ''}`))));
}

function renderBasket(state) {
  const box = $('basketItems');
  box.replaceChildren(...state.cart.lines.map((l) => h('span', { class: 'bi' }, l.emoji, h('small', {}, l.qtyLabel))));
  $('sceneTotal').textContent = state.cart.total;
}

function renderCart(state) {
  const list = $('cartLines');
  const { lines, total } = state.cart;
  if (!lines.length) {
    list.replaceChildren(h('li', { class: 'empty-msg' }, 'Abhi khaali hai. Mic dabake order boliye 🎤'));
  } else {
    list.replaceChildren(...lines.map((l) => h('li', {},
      h('span', { class: 'e' }, l.emoji),
      h('span', {}, h('div', { class: 'n' }, l.name), h('div', { class: 'q' }, `${l.qtyLabel} × ₹${l.price}`)),
      h('span', { class: 't' }, `₹${l.total}`),
      h('button', { class: 'x', title: 'Hatao', 'aria-label': `${l.name} hatao`, onclick: () => post('/api/cart/remove', { id: l.id }) }, '×'))));
  }
  $('cartTotal').textContent = total;
  $('checkoutBtn').disabled = !lines.length;

  const bill = state.pendingBill;
  $('qrBox').classList.toggle('hidden', !bill);
  $('billNo').textContent = bill ? `#${bill.no}` : '';
  if (bill) {
    $('qrAmount').textContent = bill.total;
    const src = `/api/qr.svg?bill=${bill.no}&t=${bill.total}`;
    if ($('qrImg').getAttribute('src') !== src) $('qrImg').src = src;
  }
}

function waText(group) {
  const lines = group.items.map((i) => `• ${i.name} - ${i.qtyLabel}`).join('\n');
  return `Namaste ${group.name} ji,\n${config.shopName} ke liye ye maal bhejiye:\n${lines}\nDhanyavaad 🙏`;
}

function renderRestock(state) {
  const wrap = $('restockGroups');
  if (!state.restock.length) {
    wrap.replaceChildren(h('p', { class: 'muted' }, 'Parchi khaali hai. Boliye: "50 packet Parle-G chahiye"'));
  } else {
    wrap.replaceChildren(...state.restock.map((g) => h('div', { class: 'group' },
      h('div', { class: 'group-head' }, h('span', {}, `🏪 ${g.name}`),
        h('a', { class: 'wa', href: `https://wa.me/?text=${encodeURIComponent(waText(g))}`, target: '_blank', rel: 'noopener' }, 'WhatsApp ↗')),
      h('ul', {}, ...g.items.map((i) => h('li', {}, `${i.emoji} ${i.name}`,
        h('span', {}, i.qtyLabel, ' ', h('button', { class: 'x', 'aria-label': `${i.name} hatao`, onclick: () => post('/api/restock/remove', { id: i.id }) }, '×'))))))));
  }
  $('receiveBtn').disabled = !state.restock.length;
}

function renderLowStock(low) {
  $('lowStock').replaceChildren(...(low.length ? low.map((l) => h('span', { class: 'chip low' }, `${l.emoji} ${l.name}: ${l.stockLabel}`)) : [h('span', { class: 'muted small' }, 'Sab theek hai 👍')]));
}

function setMode(m) {
  mode = m;
  document.querySelectorAll('.mode').forEach((b) => {
    const active = b.dataset.mode === m;
    b.classList.toggle('active', active);
    b.setAttribute('aria-selected', active);
  });
  $('saleCard').classList.toggle('hidden', m !== 'sale');
  $('restockCard').classList.toggle('hidden', m !== 'restock');
  $('catalogCard').classList.toggle('hidden', m !== 'catalog');
  $('examples').replaceChildren(...EXAMPLES[m].map((ex) => h('button', { class: 'chip', type: 'button', onclick: () => sendCommand(ex) }, `"${ex}"`)));
}

// ---------- the shopkeeper ----------

const keeper = $('keeper');
let keeperX = 0;

function sceneX(el) {
  const s = $('scene').getBoundingClientRect();
  const r = el.getBoundingClientRect();
  return r.left - s.left + r.width / 2;
}

function clampX(x) {
  const max = $('scene').clientWidth - keeper.offsetWidth;
  return Math.max(0, Math.min(max, x));
}

async function walkToX(x) {
  const target = clampX(x - keeper.offsetWidth / 2);
  if (Math.abs(target - keeperX) < 4) return;
  keeper.classList.toggle('flip', target < keeperX);
  keeper.classList.add('walking');
  keeper.style.transform = `translateX(${target}px)`;
  keeperX = target;
  await sleep(720);
  keeper.classList.remove('walking', 'flip');
}

function placeKeeperHome(animate = true) {
  const x = $('scene').clientWidth / 2;
  if (!animate) {
    keeperX = clampX(x - keeper.offsetWidth / 2);
    keeper.style.transform = `translateX(${keeperX}px)`;
    return Promise.resolve();
  }
  return walkToX(x);
}

function bubble(text) {
  const b = $('bubble');
  b.textContent = text;
  b.classList.remove('pop');
  void b.offsetWidth; // restart the animation
  b.classList.add('pop');
}

async function flyEmoji(emoji, fromEl, toEl) {
  const a = fromEl.getBoundingClientRect();
  const b = toEl.getBoundingClientRect();
  const el = h('div', { class: 'fly' }, emoji);
  document.body.append(el);
  const x0 = a.left + a.width / 2 - 16, y0 = a.top + 4;
  const x1 = b.left + 20 + Math.random() * Math.max(10, b.width - 60), y1 = b.top + 8;
  const anim = el.animate([
    { transform: `translate(${x0}px, ${y0}px) scale(1)` },
    { transform: `translate(${(x0 + x1) / 2}px, ${Math.min(y0, y1) - 80}px) scale(1.5)`, offset: 0.5 },
    { transform: `translate(${x1}px, ${y1}px) scale(1)` },
  ], { duration: 650, easing: 'ease-in-out' });
  el.style.left = '0'; el.style.top = '0';
  await anim.finished.catch(() => {});
  el.remove();
}

function coinRain() {
  const till = document.querySelector('.till').getBoundingClientRect();
  for (let i = 0; i < 14; i++) {
    const el = h('div', { class: 'fly' }, i % 3 ? '🪙' : '✨');
    el.style.left = '0'; el.style.top = '0';
    document.body.append(el);
    const x = till.left + Math.random() * till.width, y = till.top - 120 - Math.random() * 120;
    el.animate([
      { transform: `translate(${x}px, ${y}px) rotate(0)`, opacity: 1 },
      { transform: `translate(${x + (Math.random() * 60 - 30)}px, ${till.top + 10}px) rotate(360deg)`, opacity: 0.2 },
    ], { duration: 900 + Math.random() * 500, delay: i * 50, easing: 'ease-in' }).finished.then(() => el.remove(), () => el.remove());
  }
}

function queue(fn) {
  animQueue = animQueue.then(async () => {
    animating = true;
    try { await fn(); } catch (e) { console.error(e); }
    animating = false;
    if (latest) renderBasket(latest);
  });
}

// ---------- events from the server ----------

function handleEvent(ev) {
  if (ev.mode && ev.mode !== mode && ['restock_add', 'receive', 'catalog_add'].includes(ev.intent)) setMode(ev.mode);
  if (ev.reply) showReply(ev.reply, ev.intent === 'unknown' || ev.warnings?.length, ev);
  if (ev.say) speak(ev.say);

  switch (ev.intent) {
    case 'add':
      queue(async () => {
        for (const it of ev.added || []) {
          const tile = tiles[it.id];
          if (!tile) continue;
          await walkToX(sceneX(tile));
          keeper.classList.add('reach');
          tile.classList.remove('picked'); void tile.offsetWidth; tile.classList.add('picked');
          bubble(`${it.emoji} ${it.qtyLabel} ${it.name} ✓`);
          await flyEmoji(it.emoji, tile, $('basket'));
          keeper.classList.remove('reach');
        }
        await placeKeeperHome();
        const till = document.querySelector('.till');
        till.classList.remove('bump'); void till.offsetWidth; till.classList.add('bump');
        bubble(ev.warnings?.length ? `⚠️ ${ev.warnings[0]}` : `Total ₹${latest?.cart.total ?? ''} 👍`);
      });
      break;
    case 'checkout':
      queue(async () => {
        await placeKeeperHome();
        keeper.classList.add('reach', 'wave');
        bubble(latest?.pendingBill ? `₹${latest.pendingBill.total} - QR scan karo! 📲` : 'Cart khaali hai 🤷');
        await sleep(1500);
        keeper.classList.remove('reach', 'wave');
      });
      break;
    case 'paid':
      queue(async () => {
        await placeKeeperHome();
        if (ev.paidBill) coinRain();
        keeper.classList.add('namaste');
        bubble(ev.paidBill ? `₹${ev.paidBill.total} mil gaye. Dhanyavaad! 🙏` : 'Koi bill pending nahi');
        await sleep(1800);
        keeper.classList.remove('namaste');
        if (latest?.lowStock.length) bubble(`⚠️ ${latest.lowStock[0].name} kam bacha hai!`);
      });
      break;
    case 'restock_add':
      queue(async () => {
        for (const it of ev.added || []) {
          const tile = tiles[it.id];
          if (!tile) continue;
          await walkToX(sceneX(tile));
          bubble(`📝 ${it.qtyLabel} ${it.name}`);
          tile.classList.remove('restocked'); void tile.offsetWidth; tile.classList.add('restocked');
          await sleep(500);
        }
        await placeKeeperHome();
        bubble('Parchi ready! WhatsApp pe bhejo 📲');
      });
      break;
    case 'receive':
      queue(async () => {
        const truck = $('truck');
        truck.classList.remove('drive'); void truck.offsetWidth; truck.classList.add('drive');
        bubble('Maal aa gaya! 📦');
        await sleep(1500);
        for (const r of ev.received || []) {
          const tile = tiles[r.id];
          if (tile) { tile.classList.remove('restocked'); void tile.offsetWidth; tile.classList.add('restocked'); }
        }
        await sleep(1700);
        bubble('Sab shelf pe laga diya ✅');
      });
      break;
    case 'catalog_add':
      queue(async () => {
        for (const it of ev.added || []) {
          const tile = tiles[it.id];
          if (!tile) continue;
          await walkToX(sceneX(tile));
          keeper.classList.add('reach');
          tile.classList.remove('restocked'); void tile.offsetWidth; tile.classList.add('restocked');
          bubble(`${it.isNew ? '🆕' : '✏️'} ${it.emoji} ${it.name} ₹${it.price}`);
          await sleep(900);
          keeper.classList.remove('reach');
        }
        await placeKeeperHome();
        bubble(`Shelf pe ${latest?.products.length ?? ''} cheezein 👍 Aur boliye!`);
      });
      break;
    case 'catalog_empty':
      queue(async () => { await placeKeeperHome(); bubble('Dukaan khaali! Naya saaman boliye 🧹'); });
      break;
    case 'stock_query':
      queue(async () => {
        const first = latest?.products.find((p) => ev.reply.includes(p.name));
        if (first && tiles[first.id]) {
          await walkToX(sceneX(tiles[first.id]));
          keeper.classList.add('reach');
        }
        bubble(ev.reply.split(' · ')[0]);
        await sleep(1600);
        keeper.classList.remove('reach');
        await placeKeeperHome();
      });
      break;
    case 'summary':
      queue(async () => { await placeKeeperHome(); bubble(`📊 Aaj ₹${latest?.today.sales ?? 0} ki bikri!`); });
      break;
    case 'remove':
    case 'set':
    case 'clear':
      queue(async () => { bubble(ev.intent === 'clear' ? 'Naya grahak! 👋' : '👌 Ho gaya'); });
      break;
    case 'reset':
      queue(async () => { await placeKeeperHome(); bubble('Nayi shuruaat! Bolo, kya chahiye? 🙏'); });
      break;
    case 'unknown':
      queue(async () => { bubble('🤔 Samajh nahi aaya, phir se boliye'); });
      break;
    default:
  }
}

function showReply(text, warn = false, ev = null) {
  const el = $('reply');
  el.replaceChildren(text);
  if (ev?.brain) el.append(h('span', { class: 'meta' }, `${ev.brain === 'gemini' ? 'Gemini' : 'local'} · ${ev.ms} ms`));
  el.classList.toggle('warn', Boolean(warn));
}

// ---------- talking to the server ----------

async function post(url, body = {}) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `HTTP ${res.status}`);
  return res.json();
}

async function sendCommand(text) {
  $('transcript').classList.remove('interim');
  $('transcript').textContent = `🗣️ "${text}"`;
  $('micBtn').classList.add('busy');
  try {
    await post('/api/command', { text, mode });
  } catch (err) {
    showReply(`Gadbad ho gayi: ${err.message}`, true);
  } finally {
    $('micBtn').classList.remove('busy');
  }
}

function tapTile(id) {
  const p = latest?.products.find((x) => x.id === id);
  if (!p) return;
  if (mode === 'catalog') { bubble(`${p.emoji} ${p.name}: ₹${p.price}, stock ${p.stockLabel}`); return; }
  sendCommand(mode === 'restock' ? `1 peti ${p.name}` : `1 ${p.name}`);
}

// ---------- voice input (browser speech recognition, no key needed) ----------

const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
let listening = false;

function toggleMic() {
  if (!SpeechRec) {
    showReply('Is browser mein voice input nahi hai. Google Chrome use karein, ya neeche type karein.', true);
    return;
  }
  if (listening) { rec?.stop(); return; }
  if ('speechSynthesis' in window) speechSynthesis.cancel();

  rec = new SpeechRec();
  rec.lang = $('langSelect').value;
  rec.interimResults = true;
  rec.continuous = false;
  rec.maxAlternatives = 1;
  let finalText = '';

  rec.onresult = (e) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) finalText += r[0].transcript; else interim += r[0].transcript;
    }
    const t = $('transcript');
    t.classList.add('interim');
    t.textContent = `🎙️ ${finalText}${interim}`;
  };
  rec.onerror = (e) => {
    const msg = { 'not-allowed': 'Mic ki permission dijiye (browser ke address bar mein 🎤)', 'no-speech': 'Kuch suna nahi, phir se boliye', network: 'Voice ke liye internet chahiye' }[e.error];
    if (msg) showReply(msg, true);
  };
  rec.onend = () => {
    listening = false;
    $('micBtn').classList.remove('listening');
    if (finalText.trim()) sendCommand(finalText.trim());
  };

  rec.start();
  listening = true;
  $('micBtn').classList.add('listening');
  $('transcript').classList.add('interim');
  $('transcript').textContent = '🎙️ Sun raha hoon…';
  bubble('👂 Boliye…');
}

// ---------- voice replies (browser text-to-speech) ----------

let hindiVoice = null;
function pickVoice() {
  const voices = speechSynthesis.getVoices();
  hindiVoice = voices.find((v) => v.lang === 'hi-IN') || voices.find((v) => v.lang.startsWith('hi')) || null;
}
if ('speechSynthesis' in window) {
  pickVoice();
  speechSynthesis.onvoiceschanged = pickVoice;
}

function speak(text) {
  if (!ttsOn || !text || !('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'hi-IN';
  if (hindiVoice) u.voice = hindiVoice;
  u.rate = 1.05;
  speechSynthesis.speak(u);
}

// ---------- wiring ----------

$('micBtn').addEventListener('click', toggleMic);
document.addEventListener('keydown', (e) => {
  const typing = ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName);
  if (e.code === 'Space' && !typing && !e.repeat) { e.preventDefault(); toggleMic(); }
});
$('typeForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $('typeInput').value.trim();
  if (text) { sendCommand(text); $('typeInput').value = ''; }
});
document.querySelectorAll('.mode').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
$('checkoutBtn').addEventListener('click', () => post('/api/checkout'));
$('paidBtn').addEventListener('click', () => post('/api/paid'));
$('clearBtn').addEventListener('click', () => post('/api/cart/clear'));
$('receiveBtn').addEventListener('click', () => post('/api/receive'));
$('addLowBtn').addEventListener('click', () => post('/api/restock/low'));
$('emptyShopBtn').addEventListener('click', () => {
  if (confirm('Saari shelf khaali karein? Phir boliye aur naya saaman jodiye.')) post('/api/catalog/empty');
});
$('resetBtn').addEventListener('click', () => { if (confirm('Demo reset karein? Stock aur bills shuru se.')) post('/api/reset'); });
$('ttsToggle').addEventListener('click', () => {
  ttsOn = !ttsOn;
  $('ttsToggle').classList.toggle('off', !ttsOn);
  $('ttsToggle').textContent = ttsOn ? '🔊' : '🔇';
  if (!ttsOn && 'speechSynthesis' in window) speechSynthesis.cancel();
});

boot();

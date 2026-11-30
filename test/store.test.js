// End-to-end: run the full demo script through parser + store, the same path /api/command uses.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let store, parseUtterance;

before(async () => {
  // Keep test state out of the real data/ folder.
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'bolo-dukaan-'));
  store = await import('../server/store.js');
  ({ parseUtterance } = await import('../server/parser.js'));
});

const say = (text, mode) => store.applyParsed(parseUtterance(text, mode, store.getProducts()), mode);
const EMOJI = /\p{Extended_Pictographic}/u;
const product = (id) => store.snapshot().products.find((p) => p.id === id);

test('full demo day: inventory, billing, questions, restock', () => {
  store.resetDemo();
  store.emptyCatalog();
  const events = [];
  const run = (text, mode) => { const ev = say(text, mode); events.push(ev); return ev; };

  // Inventory by voice
  let ev = run('Tata Namak, ek kilo ka packet, daam 28 rupaye, stock 40 packet', 'catalog');
  assert.equal(ev.intent, 'catalog_add');
  assert.match(ev.reply, /^Added: Tata Namak 1kg ₹28, stock 40 packet$/);
  ev = run('Parle-G, daam 10 rupaye, stock 50 packet', 'catalog');
  assert.equal(ev.added[0].name, 'Parle-G'); // known brand keeps its proper name
  run('Kaju, 900 rupaye kilo, stock 5 kilo', 'catalog');
  assert.equal(store.getProducts().length, 3);

  // Billing
  ev = run('Ek kilo namak, do Parle-G aur paav kilo kaju dijiye', 'sale');
  assert.equal(ev.intent, 'add');
  assert.equal(store.snapshot().cart.total, 28 + 20 + 225);
  ev = run('Parle-G hata dijiye', 'sale');
  assert.equal(ev.intent, 'remove');
  ev = run('Bill bana do', 'sale');
  assert.equal(ev.intent, 'checkout');
  assert.equal(store.snapshot().pendingBill.total, 253);
  ev = run('Payment mil gaya', 'sale');
  assert.equal(ev.intent, 'paid');
  assert.equal(product('kaju').stock, 4.75);
  assert.equal(product('namak').stock, 39);

  // Questions
  ev = run('Kaju kitna bacha hai?', 'sale');
  assert.equal(ev.reply, 'Kaju: 4.75 kg bacha hai');
  ev = run('Aaj ka hisaab batao', 'sale');
  assert.match(ev.reply, /^Aaj ₹253 ki bikri, 1 bill/);
  assert.match(ev.say, /1 बिल बना\./); // singular, not "बने"
  ev = run('Do kilo badam milega?', 'sale');
  assert.equal(ev.intent, 'unknown');

  // Restock
  run('Supplier se 50 packet Parle-G mangwana hai', 'restock');
  run('Do peti namak aur das kilo kaju bhi', 'restock');
  const groups = store.snapshot().restock;
  assert.deepEqual(groups.map((g) => g.supplier).sort(), ['fmcg', 'mandi']);
  ev = run('Delivery aa gayi', 'restock');
  assert.equal(ev.intent, 'receive');
  assert.equal(product('parleg').stock, 100);
  assert.equal(product('kaju').stock, 14.75);

  // Professional output: no emoji anywhere in replies, speech or screen data.
  for (const e of events) {
    assert.ok(!EMOJI.test(e.reply), `emoji in reply: ${e.reply}`);
    assert.ok(!EMOJI.test(e.say), `emoji in speech: ${e.say}`);
  }
  assert.ok(!EMOJI.test(JSON.stringify(store.snapshot())), 'emoji in snapshot');
  for (const p of store.snapshot().products) assert.ok(p.mark?.text && p.mark?.tone, `mark for ${p.id}`);
});

test('seed catalog has monogram marks and no emoji', () => {
  store.resetDemo();
  const snap = store.snapshot();
  assert.ok(snap.products.length > 20);
  assert.ok(!EMOJI.test(JSON.stringify(snap)));
  assert.equal(snap.products.find((p) => p.id === 'namak').mark.text, 'TN');
});

test('every phrase in the README judge guide works', () => {
  store.resetDemo();
  store.emptyCatalog();
  const run = (text, mode) => say(text, mode);

  run('Tata Namak, ek kilo ka packet, daam 28 rupaye, stock 40 packet', 'catalog');
  run('Parle-G, daam 10 rupaye, stock 50 packet', 'catalog');
  let ev = run('Haldiram Bhujia, 200 gram, daam 50 rupaye, stock 20 packet', 'catalog');
  assert.equal(ev.added[0].name, 'Haldiram Bhujia 200g');
  assert.equal(ev.added[0].price, 50);
  run('Kaju, 900 rupaye kilo, stock 5 kilo', 'catalog');
  ev = run('Tata Namak, daam 30 rupaye', 'catalog');
  assert.equal(ev.added[0].isNew, false);
  assert.equal(product('namak').price, 30);
  assert.equal(product('namak').stock, 40); // price update keeps stock

  ev = run('Do Haldiram Bhujia', 'sale');
  assert.equal(ev.intent, 'add');
  assert.equal(ev.added[0].qty, 2);
  assert.equal(run('Kitna hua?', 'sale').intent, 'checkout');
  assert.equal(run('Paise mil gaye', 'sale').intent, 'paid');

  // Seed shop: examples shown as chips in the UI
  store.resetDemo();
  ev = run('Ek kilo namak, do Parle-G aur 20 rupaye ka dhaniya', 'sale');
  assert.deepEqual(ev.added.map((a) => a.id), ['namak', 'parleg', 'dhaniya']);
  assert.equal(run('Do Maggi aur ek dozen ande', 'sale').added.length, 2);
  assert.equal(run('Cheeni ek kilo kar do', 'sale').intent, 'set');
  assert.equal(store.snapshot().cart.lines.find((l) => l.id === 'cheeni').qty, 1);
  assert.equal(run('Maggi kitni bachi hai?', 'sale').intent, 'stock_query');
  ev = run('Do peti Maggi aur das kilo cheeni', 'restock');
  assert.equal(ev.intent, 'restock_add');
  assert.deepEqual(ev.added.map((a) => [a.id, a.qty]), [['maggi', 96], ['cheeni', 10]]);
  assert.equal(run('Maal aa gaya', 'restock').intent, 'receive');
});

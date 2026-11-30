import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseUtterance } from '../server/parser.js';
import { SEED_PRODUCTS, initials, markOf } from '../server/catalog.js';

const parse = (text, mode = 'sale') => parseUtterance(text, mode, SEED_PRODUCTS);
const items = (r) => Object.fromEntries(r.items.map((i) => [i.id, i.qty]));

test('Hinglish order with units and rupee amounts', () => {
  const r = parse('1 kilo namak, 2 Parle-G, aadha kilo cheeni, 20 rupay ka dhaniya');
  assert.equal(r.intent, 'add');
  assert.deepEqual(items(r), { namak: 1, parleg: 2, cheeni: 0.5, dhaniya: 0.2 });
});

test('Devanagari order (Chrome hi-IN output)', () => {
  const r = parse('एक किलो नमक दो पारले जी आधा किलो चीनी और 20 रुपये का धनिया');
  assert.deepEqual(items(r), { namak: 1, parleg: 2, cheeni: 0.5, dhaniya: 0.2 });
});

test('Hindi fractions, paav and dozen', () => {
  assert.deepEqual(items(parse('ढाई सौ ग्राम दाल, एक पाव टमाटर, दो दर्जन अंडे')), { dal: 0.25, tamatar: 0.25, ande: 24 });
  assert.deepEqual(items(parse('saade teen kilo aloo aur sava kilo pyaz')), { aloo: 3.5, pyaaz: 1.25 });
  assert.deepEqual(items(parse('paav kilo dal aur do paav cheeni')), { dal: 0.25, cheeni: 0.5 });
});

test('"de do" means give, not two', () => {
  assert.deepEqual(items(parse('namak de do')), { namak: 1 });
});

test('restock lists, including peti and typos', () => {
  const r = parse('50 पैकेट बिस्कुट और 2 पेटी मैगी मंगवाना है');
  assert.equal(r.intent, 'restock_add');
  assert.equal(r.switchMode, 'restock');
  assert.deepEqual(items(r), { parleg: 50, maggi: 96 });
  assert.deepEqual(items(parse('bisuilt 50 packt chahiye', 'restock')), { parleg: 50 });
});

test('other intents', () => {
  assert.equal(parse('parle g hata do').intent, 'remove');
  assert.equal(parse('cheeni ek kilo kar do').intent, 'set');
  assert.equal(parse('maggi kitni bachi hai').intent, 'stock_query');
  assert.equal(parse('aaj ka hisaab batao').intent, 'summary');
  assert.equal(parse('पैसे मिल गए').intent, 'paid');
  assert.equal(parse('bill banao').intent, 'checkout');
  assert.equal(parse('maal aa gaya', 'restock').intent, 'receive');
});

test('common words never fuzzy-match products', () => {
  assert.deepEqual(parse('parle g hata do').items.map((i) => i.id), ['parleg']);
  assert.deepEqual(parse('maggi kitni bachi hai').items.map((i) => i.id), ['maggi']);
  assert.equal(parse('paise mil gaye').items.length, 0);
});

test('catalog: packet with size, price and stock updates an existing product', () => {
  const r = parse('Tata namak 1 kilo 28 rupay, 40 packet hain', 'catalog');
  assert.equal(r.intent, 'catalog_add');
  const [p] = r.newProducts;
  assert.equal(p.name, 'Tata Namak 1kg');
  assert.equal(p.price, 28);
  assert.equal(p.unit, 'packet');
  assert.equal(p.packKg, 1);
  assert.equal(p.stock, 40);
  assert.equal(p.matchId, 'namak');
});

test('catalog: new loose item priced per kilo', () => {
  const [p] = parse('Kaju 900 rupay kilo, 5 kilo hai', 'catalog').newProducts;
  assert.equal(p.name, 'Kaju');
  assert.equal(p.unit, 'kg');
  assert.equal(p.price, 900);
  assert.equal(p.stock, 5);
  assert.equal(p.matchId, null);
});

test('catalog: grams, Hindi numbers, Devanagari and two products at once', () => {
  const [b] = parse('Haldiram bhujia 200 gram pachas rupay, bees packet', 'catalog').newProducts;
  assert.equal(b.name, 'Haldiram Bhujia 200g');
  assert.equal(b.packKg, 0.2);
  assert.equal(b.price, 50);
  assert.equal(b.stock, 20);

  const [d] = parse('टाटा नमक एक किलो 28 रुपये, 40 पैकेट हैं', 'catalog').newProducts;
  assert.equal(d.price, 28);
  assert.equal(d.stock, 40);
  assert.equal(d.matchId, 'namak');

  const two = parse('Amul butter 100 gram 60 rupay 15 packet aur kaju 900 rupay kilo 5 kilo', 'catalog').newProducts;
  assert.deepEqual(two.map((x) => x.name), ['Amul Butter 100g', 'Kaju']);
  assert.equal(two[0].matchId, null); // "Amul butter" is not "Amul doodh"
});

test('catalog: "Rs 10" before the number, as Chrome hi-IN writes it', () => {
  const [p] = parse('पारले-जी आरएस 10 50 पैकेट', 'catalog').newProducts;
  assert.equal(p.matchId, 'parleg');
  assert.equal(p.price, 10);
  assert.equal(p.stock, 50);
});

test('catalog: no rupee word, bare number is the price', () => {
  const [p] = parse('Parle-G 10, 50 packet', 'catalog').newProducts;
  assert.equal(p.price, 10);
  assert.equal(p.stock, 50);
  const [k] = parse('Haldiram bhujia 200 gram 50, 20 packet', 'catalog').newProducts;
  assert.equal(k.price, 50);
  assert.equal(k.packKg, 0.2);
  assert.equal(k.stock, 20);
});

test('catalog: price is required', () => {
  const r = parse('Tata namak 40 packet', 'catalog');
  assert.equal(r.intent, 'unknown');
});

test('unknown products are reported', () => {
  const r = parse('2 kilo kaju');
  assert.equal(r.intent, 'unknown');
  assert.equal(r.unknown.length, 1);
});

test('catalog: natural phrasing with "daam" and "stock" words', () => {
  const [n] = parse('Tata Namak, ek kilo ka packet, daam 28 rupaye, stock 40 packet', 'catalog').newProducts;
  assert.equal(n.name, 'Tata Namak 1kg');
  assert.equal(n.packKg, 1);
  assert.equal(n.price, 28);
  assert.equal(n.stock, 40);
  assert.equal(n.matchId, 'namak');

  const [p] = parse('Parle-G, daam 10 rupaye, stock 50 packet', 'catalog').newProducts;
  assert.equal(p.name, 'Parle G'); // the "G" is kept, not read as grams
  assert.equal(p.matchId, 'parleg');
  assert.equal(p.price, 10);
  assert.equal(p.stock, 50);

  const [k] = parse('Kaju, 900 rupaye kilo, stock 5 kilo', 'catalog').newProducts;
  assert.equal(k.name, 'Kaju');
  assert.equal(k.unit, 'kg');
  assert.equal(k.stock, 5);
});

test('demo phrases: polite and natural Hinglish', () => {
  assert.deepEqual(items(parse('Ek kilo namak, do Parle-G aur paav kilo dal dijiye')), { namak: 1, parleg: 2, dal: 0.25 });
  assert.equal(parse('Parle-G hata dijiye').intent, 'remove');
  assert.equal(parse('Bill bana do').intent, 'checkout');
  assert.equal(parse('Payment mil gaya').intent, 'paid');
  assert.equal(parse('Aaj ka hisaab batao').intent, 'summary');
  assert.equal(parse('Do kilo badam milega?').intent, 'unknown');
  const r = parse('Supplier se 50 packet Parle-G mangwana hai', 'restock');
  assert.equal(r.intent, 'restock_add');
  assert.deepEqual(items(r), { parleg: 50 });
  assert.equal(parse('Delivery aa gayi', 'restock').intent, 'receive');
});

test('monogram initials for product tiles', () => {
  assert.deepEqual(['Tata Namak 1kg', 'Parle-G', 'Kaju', 'Amul Doodh 500ml', "Lay's Chips"].map(initials), ['TN', 'PG', 'Ka', 'AD', 'LC']);
  assert.equal(markOf({ name: 'Aloo', supplier: 'mandi', unit: 'kg' }).tone, 'loose');
  assert.equal(markOf({ name: 'Bread', supplier: 'dairy', unit: 'packet' }).tone, 'dairy');
});

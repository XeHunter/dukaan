// Bolo Dukaan server: static files, JSON API and live updates (server-sent events).
// Starts with no API keys and no .env file; Gemini is an optional upgrade.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import { parseUtterance, matchExisting } from './parser.js';
import { parseWithGemini, parseCatalogWithGemini, aiEnabled, aiModel } from './gemini.js';
import * as store from './store.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(here, '..', 'public');
const PORT = Number(process.env.PORT) || 3000;
const SHOP_NAME = process.env.SHOP_NAME || 'Sharma General Store';
// Real UPI ID is optional. Without one, the QR is a demo receipt instead of a payment request.
const SHOP_UPI_ID = (process.env.SHOP_UPI_ID || '').trim();
const MAX_BODY = 10_000;

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' };

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; connect-src 'self'",
  // Allow the microphone on this origin for voice input.
  'Permissions-Policy': 'microphone=(self)',
};

// ---------- live updates ----------

const clients = new Set();

function broadcast(event = null) {
  const data = `data: ${JSON.stringify({ state: store.snapshot(), event })}\n\n`;
  for (const res of clients) res.write(data);
}

// ---------- helpers ----------

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, ...SECURITY_HEADERS });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(new Error('too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { reject(new Error('bad json')); }
    });
    req.on('error', reject);
  });
}

const VALID_MODES = new Set(['sale', 'restock', 'catalog']);
const VALID_ID = /^[a-z0-9_-]{1,40}$/;

// With a UPI ID: a standard UPI payment link any UPI app can pay.
// Without one: plain text, so scanning with any phone camera shows the payment message.
function qrPayload(amount, billNo) {
  if (SHOP_UPI_ID) {
    const params = new URLSearchParams({ pa: SHOP_UPI_ID, pn: SHOP_NAME, am: amount.toFixed(2), cu: 'INR', tn: `Bill ${billNo}` });
    return `upi://pay?${params.toString()}`;
  }
  return `Demo payment: ₹${amount} to ${SHOP_NAME}\nBill #${billNo} · Bolo Dukaan`;
}

function serveStatic(req, res, pathname) {
  const clean = pathname === '/' ? '/index.html' : pathname === '/display' ? '/display.html' : pathname;
  const file = path.resolve(PUBLIC_DIR, '.' + decodeURIComponent(clean));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) return send(res, 403, { error: 'forbidden' });
  fs.readFile(file, (err, buf) => {
    if (err) return send(res, 404, { error: 'not found' });
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache', ...SECURITY_HEADERS });
    res.end(buf);
  });
}

// ---------- routes ----------

async function handleApi(req, res, url) {
  const route = `${req.method} ${url.pathname}`;

  if (route === 'GET /api/config') {
    return send(res, 200, { shopName: SHOP_NAME, upiId: SHOP_UPI_ID || null, brain: aiEnabled() ? 'gemini' : 'local' });
  }

  if (route === 'GET /api/state') return send(res, 200, store.snapshot());

  if (route === 'GET /api/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', ...SECURITY_HEADERS });
    res.write(`data: ${JSON.stringify({ state: store.snapshot(), event: null })}\n\n`);
    clients.add(res);
    const ping = setInterval(() => res.write(': ping\n\n'), 25_000);
    req.on('close', () => { clearInterval(ping); clients.delete(res); });
    return;
  }

  if (route === 'GET /api/qr.svg') {
    const bill = store.snapshot().pendingBill;
    if (!bill) return send(res, 404, { error: 'no pending bill' });
    const svg = await QRCode.toString(qrPayload(bill.total, bill.no), { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
    return send(res, 200, svg, 'image/svg+xml');
  }

  if (req.method !== 'POST') return send(res, 404, { error: 'not found' });

  let body;
  try { body = await readJson(req); } catch { return send(res, 400, { error: 'invalid request body' }); }

  switch (url.pathname) {
    case '/api/command': {
      const text = typeof body.text === 'string' ? body.text.trim().slice(0, 500) : '';
      const mode = VALID_MODES.has(body.mode) ? body.mode : 'sale';
      if (!text) return send(res, 400, { error: 'text is required' });

      const started = Date.now();
      let parsed = mode === 'catalog'
        ? await parseCatalogWithGemini(text, store.getProducts(), matchExisting)
        : await parseWithGemini(text, mode, store.getProducts());
      let brain = 'gemini';
      if (!parsed) { parsed = parseUtterance(text, mode, store.getProducts()); brain = 'local'; }

      const result = store.applyParsed(parsed, mode);
      const event = { ...result, text, brain, ms: Date.now() - started };
      broadcast(event);
      return send(res, 200, event);
    }
    case '/api/checkout': { const r = store.checkout(); broadcast(r); return send(res, 200, r); }
    case '/api/paid': { const r = store.markPaid(); broadcast(r); return send(res, 200, r); }
    case '/api/receive': { const r = store.receiveRestock(); broadcast(r); return send(res, 200, r); }
    case '/api/cart/remove':
    case '/api/restock/remove': {
      if (!VALID_ID.test(body.id || '')) return send(res, 400, { error: 'invalid id' });
      if (url.pathname === '/api/cart/remove') store.removeFromCart(body.id); else store.removeFromRestock(body.id);
      broadcast(null);
      return send(res, 200, { ok: true });
    }
    case '/api/cart/clear': { store.applyParsed({ intent: 'clear', items: [], unknown: [] }, 'sale'); broadcast({ intent: 'clear' }); return send(res, 200, { ok: true }); }
    case '/api/restock/low': { store.addLowStockToRestock(); broadcast(null); return send(res, 200, { ok: true }); }
    case '/api/catalog/empty': { store.emptyCatalog(); broadcast({ intent: 'catalog_empty' }); return send(res, 200, { ok: true }); }
    case '/api/reset': { store.resetDemo(); broadcast({ intent: 'reset' }); return send(res, 200, { ok: true }); }
    default: return send(res, 404, { error: 'not found' });
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
    return serveStatic(req, res, url.pathname);
  } catch (err) {
    console.error('Request failed:', err);
    if (!res.headersSent) send(res, 500, { error: 'something went wrong' });
  }
});

server.requestTimeout = 30_000;
server.headersTimeout = 10_000;

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Bolo Dukaan running on http://localhost:${PORT}`);
  console.log(`   Counter screen:  http://localhost:${PORT}/`);
  console.log(`   Customer screen: http://localhost:${PORT}/display`);
  console.log(`   Understanding:   ${aiEnabled() ? `Gemini (${aiModel()}), local parser as fallback` : 'local Hinglish parser (no API key needed)'}`);
  console.log(`   QR code:         ${SHOP_UPI_ID ? 'UPI payment link' : 'demo receipt (set SHOP_UPI_ID for real UPI)'}`);
});

// Customer-facing screen: live cart, bill with UPI QR, thank-you after payment.

const $ = (id) => document.getElementById(id);
const views = ['vIdle', 'vCart', 'vPay', 'vThanks'];
let thanksUntil = 0;

function show(id) {
  for (const v of views) $(v).classList.toggle('hidden', v !== id);
}

function lineEl(l) {
  const li = document.createElement('li');
  // Monogram tile ("TN" for Tata Namak), coloured by product category.
  const e = document.createElement('span'); e.className = `mono tone-${l.mark?.tone || 'packaged'}`; e.textContent = l.mark?.text || '';
  const n = document.createElement('span'); n.textContent = l.name;
  const q = document.createElement('span'); q.className = 'q'; q.textContent = `${l.qtyLabel} × ₹${l.price}`;
  n.append(q);
  const t = document.createElement('span'); t.className = 't'; t.textContent = `₹${l.total}`;
  li.append(e, n, t);
  return li;
}

function render(state) {
  if (Date.now() < thanksUntil) return;
  const bill = state.pendingBill;
  if (bill) {
    $('dBillNo').textContent = `#${bill.no}`;
    $('dAmount').textContent = bill.total;
    $('dPayLines').replaceChildren(...bill.lines.map(lineEl));
    const src = `/api/qr.svg?bill=${bill.no}&t=${bill.total}`;
    if ($('dQr').getAttribute('src') !== src) $('dQr').src = src;
    show('vPay');
  } else if (state.cart.lines.length) {
    $('dLines').replaceChildren(...state.cart.lines.map(lineEl));
    $('dTotal').textContent = state.cart.total;
    show('vCart');
  } else {
    show('vIdle');
  }
}

async function boot() {
  try {
    const cfg = await (await fetch('/api/config')).json();
    $('dShop').textContent = cfg.shopName;
    if (cfg.upiId) {
      $('dScan').textContent = 'Scan with any UPI app';
      $('dUpi').textContent = `UPI ID: ${cfg.upiId}`;
    } else {
      $('dUpi').textContent = 'Demo QR';
    }
  } catch { /* keep defaults */ }

  let latest = null;
  const es = new EventSource('/api/events');
  es.onmessage = (msg) => {
    const { state, event } = JSON.parse(msg.data);
    latest = state;
    if (event?.intent === 'paid' && event.paidBill) {
      $('dPaid').textContent = event.paidBill.total;
      show('vThanks');
      thanksUntil = Date.now() + 4000;
      setTimeout(() => latest && render(latest), 4100);
      return;
    }
    render(state);
  };
}

boot();

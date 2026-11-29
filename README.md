# 🛒 Bolo Dukaan: run your kirana store by voice

**Bas bolo, dukaan chalao.** A voice-first point-of-sale for Indian kirana stores. The shopkeeper (or customer) just speaks in Hindi, English or Hinglish, and Bolo Dukaan builds the bill, shows a UPI QR with the exact amount, tracks stock and writes the supplier order.

Built for the *India Runs on Voice* hackathon · Track: **Livelihoods and small business**

## Quick start

```bash
docker compose up --build
```

Then open:
- **Counter screen:** http://localhost:3000
- **Customer screen:** http://localhost:3000/display (open on a second screen or tablet)

**No API keys and no `.env` file are needed.** Voice input uses the browser's built-in speech recognition and orders are understood by a built-in Hinglish parser. Use **Google Chrome** for voice input; any browser works with the text box.

Without Docker: `npm install && npm start` (Node 20+).

## 🎬 Demo guide for judges (about 5 minutes)

### Before you start
1. Open http://localhost:3000 in **Google Chrome** (voice input needs Chrome and an internet connection).
2. Open http://localhost:3000/display in a **second Chrome window** next to it. This is what the customer sees.
3. Click 🎤 once and **allow microphone access** when Chrome asks.
4. To talk: click 🎤 **or press Space**, speak naturally, then pause. It sends by itself when you stop talking.
5. Keep the language on **हिंदी / Hinglish** (bottom right). Speak Hindi, English or a mix.

No mic, or a noisy room? Click any blue example chip under the text box, or type the same sentence and press **Bhejo**. Every step below also works by typing.

### Step 1 · 🧾 Naya Saaman tab: set up the shop by voice
Click **🧹 Khaali dukaan se shuru** to empty the shelves, then say each line:

| Say | What you will see |
|---|---|
| "Tata namak ek kilo 28 rupay, 40 packet hain" | 🧂 a new tile pops onto the shelf and the shopkeeper walks to it |
| "Parle-G 10 rupay, 50 packet" | 🍪 Parle-G added |
| "Haldiram bhujia 200 gram 50 rupay, 20 packet" | 🥨 a brand-new product with its pack size |
| "Kaju 900 rupay kilo, 5 kilo hai" | 🥜 a loose item priced per kg |
| "Tata namak 30 rupay" | ✏️ the price is updated |

### Step 2 · 🛍️ Bikri tab: sell by voice
| Say | What you will see |
|---|---|
| "ek kilo namak, do Parle-G aur paav kilo kaju" | the shopkeeper picks each item, it flies onto the counter, and the bill fills up live on both screens |
| "Parle-G hata do" | Parle-G is removed from the bill |
| "do Haldiram bhujia" | added to the bill |
| "bill banao" | the customer screen shows the bill and a QR with the exact amount |
| *(scan the QR with any phone camera)* | the phone shows "✅ ₹… paid to Sharma General Store" |
| "paise mil gaye" | coins fall, the shopkeeper says "Dhanyavaad 🙏", and stock goes down |

### Step 3 · Ask the shop
| Say | What you will see |
|---|---|
| "Kaju kitna bacha hai?" | the shopkeeper points at the shelf and answers out loud |
| "aaj ka hisaab" | today's sales, spoken back |
| "2 kilo badam" | "Ye item list mein nahi hai": it knows what the shop doesn't sell |

### Step 4 · 📦 Maal Mangao tab: restock by voice
| Say | What you will see |
|---|---|
| "50 packet biscuit chahiye" | Parle-G goes onto the supplier parchi |
| "do peti namak aur das kilo kaju" | the parchi is grouped by supplier, each with a **WhatsApp ↗** button that opens a ready order message |
| "maal aa gaya" | a delivery truck drives in and shelf stock goes up |

Click **↺ Reset** (top right) at any time to restore the original shop.

### Things worth noticing
- **Indian units and numbers:** paav, aadha kilo, dhai sau gram, dozen, peti, "20 rupay ka dhaniya".
- **Hindi in Devanagari works too:** Chrome often writes Hindi speech in Devanagari, and the app understands both scripts.
- **Two screens stay in sync:** the counter and the customer display update live.
- **Works offline from AI:** the built-in parser handles all of the above with no API key. With a `GEMINI_API_KEY` it also understands messier speech, such as *"do sau, nahi nahi, dhai sau gram dal"* or *"noodles wala packet"*.
- The small text after each reply shows which engine answered (**local** or **Gemini**) and how fast.

## What it does (one core flow, end to end)

0. 🧾 **Set up the shop by voice** (Naya Saaman tab): walk along the shelves and say *"Tata namak 1 kilo 28 rupay, 40 packet hain"*. Each sentence creates a product with price, pack size and starting stock (or updates an existing one). *"🧹 Khaali dukaan se shuru"* starts from empty shelves.
1. 🎤 **Speak the order:** *"1 kilo namak, 2 Parle-G, aadha kilo cheeni, 20 rupay ka dhaniya"*
2. 🧑‍🦱 The animated shopkeeper walks to each shelf, picks the item and drops it on the counter; the bill fills live.
3. 📲 **"QR banao"** shows the bill and a QR with the exact amount on the customer screen. With `SHOP_UPI_ID` set it is a real UPI payment QR; without it, it is a demo QR that shows "₹119 paid to Sharma General Store" when scanned with any phone camera.
4. ✅ **"Paise mil gaye"** saves the bill and reduces stock automatically. Low stock is flagged.
5. 📝 **Restock by voice:** *"50 packet biscuit chahiye"* or *"2 peti Maggi mangwana hai"* creates a parchi grouped by supplier, sent on WhatsApp in one tap.
6. 🚚 **"Maal aa gaya"** adds the delivery back to stock.

### Voice commands it understands
| Say | What happens |
|---|---|
| `1 kilo namak, do Parle-G, 20 rupay ka dhaniya` | Adds items with the right units and prices |
| `ढाई सौ ग्राम दाल, एक पाव टमाटर, दो दर्जन अंडे` | Devanagari, Hindi fractions, paav, dozen |
| `Parle-G hata do` / `cheeni ek kilo kar do` | Remove / change an item |
| `bill banao` / `kitna hua` | Bill + UPI QR |
| `paise mil gaye` | Payment received, stock updated |
| `50 packet biscuit chahiye` (restock mode) / `2 peti Maggi mangwana hai` | Supplier parchi |
| `maal aa gaya` | Delivery received |
| `Maggi kitni bachi hai?` | Stock check, answered by voice |
| `Tata namak 1 kilo 28 rupay, 40 packet hain` (catalog mode) | New product with price, pack size and stock |
| `Kaju 900 rupay kilo, 5 kilo hai` (catalog mode) | Loose item priced per kg |
| `Parle-G 12 rupay` (catalog mode) | Updates the price of an existing product |
| `aaj ka hisaab` | Today's sales summary |

Tip: press **Space** to start/stop the mic. Click any shelf item to add it by tap. Prices can be said either way: "28 rupay" or "Rs 28".

## How it works

```
Mic (browser speech recognition, hi-IN / en-IN)
   → POST /api/command
   → Understanding: Gemini (if GEMINI_API_KEY is set) or the built-in Hinglish parser
   → Shop state: cart, bill, stock, restock list (JSON file)
   → Live updates to every screen (server-sent events)
   → Voice reply (browser text-to-speech, Hindi)
```

- `server/parser.js`: offline Hinglish parser. Latin and Devanagari script, Hindi number words (do, dhai, sava, saade, sau), units (kilo, gram, paav, litre, packet, dozen, peti), rupee-amount orders, fuzzy matching for typos, and intents.
- `server/gemini.js`: optional Gemini structured-JSON parser for messier speech; falls back to the local parser on any error.
- `server/store.js`: cart, bills, stock and restock logic.
- `server/index.js`: HTTP API, live updates, UPI QR generation.
- `public/`: counter screen (animated shop scene) and customer screen.

## Configuration (all optional)

Copy `.env.example` to `.env` if you want to change anything. The app starts without a `.env` file.

| Variable | Default | Purpose |
|---|---|---|
| `SHOP_NAME` | `Sharma General Store` | Shown on screens and in the UPI QR |
| `SHOP_UPI_ID` | not set | Real UPI ID for payment QRs. Not set: demo QR that shows the paid amount when scanned |
| `GEMINI_API_KEY` | not set | Turns on Gemini for understanding |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Gemini model to use |

## Dependencies and fallbacks

| Depends on | If it gets costly or stops working |
|---|---|
| Browser speech recognition (Chrome) | Text box always works; roadmap: Sarvam / Bhashini / on-device Indic speech models |
| Gemini API (optional) | Built-in Hinglish parser handles the core flow offline, at zero cost |
| Browser text-to-speech | Replies are also shown on screen |
| UPI QR (`qrcode` library, open standard) | No payment gateway or fees involved |

## Tests

```bash
npm test
```

## Demo data

All products, prices and suppliers are synthetic. Use **↺ Reset** on the counter screen to restore the starting stock.

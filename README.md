# Bolo Dukaan: voice billing for India's kirana stores

**Your voice runs the shop.** Bolo Dukaan is a voice-first point-of-sale for Indian kirana stores. The shop owner (or the customer) speaks in Hindi, English or Hinglish, and Bolo Dukaan builds the bill, shows a UPI QR with the exact amount, tracks stock and writes the supplier order.

Built for the *India Runs on Voice* hackathon · Track: **Livelihoods and small business**

## Pitch deck and demo video

- **Pitch deck (PDF):** [docs/pitch-deck/Bolo_Dukaan_Pitch_Deck.pdf](docs/pitch-deck/Bolo_Dukaan_Pitch_Deck.pdf)
- **Demo video (MP4):** [docs/demo_video/demo.mp4](docs/demo_video/demo.mp4): Bolo Dukaan in action, with voice billing, UPI QR and restock.

## Screenshots

**The shop at opening.** Sharma General Store starts with 22 everyday products on the shelf, each with its price and stock. In the demo the shelves are cleared and restocked by voice.

![Counter screen: the starting shelf of 22 products with prices and stock](docs/screenshots/starting-shelf.png)

**Bill and get paid.** *"Bill bana do"* builds the bill and shows a UPI QR for the exact amount, on the counter and on the customer screen.

![Billing tab: bill #101 for ₹253 with a UPI QR on the counter and the customer screen](docs/screenshots/billing-upi-qr.png)

**Restock from suppliers.** *"Do peti namak aur das kilo kaju bhi"* writes the order, grouped by supplier, with a WhatsApp button for each.

![Restock tab: supplier orders grouped by supplier with Send on WhatsApp buttons](docs/screenshots/restock.png)

## Quick start

```bash
docker compose up --build
```

Then open:
- **Counter screen:** http://localhost:3000
- **Customer screen:** http://localhost:3000/display (open on a second screen or tablet)

**No API keys and no `.env` file are needed.** Voice input uses the browser's built-in speech recognition and orders are understood by a built-in Hinglish parser. Use **Google Chrome** for voice input; any browser works with the text box.

Without Docker: `npm install && npm start` (Node 20+).

## Demo guide for judges (about 5 minutes)

### Before you start
1. Open http://localhost:3000 in **Google Chrome** (voice input needs Chrome and an internet connection).
2. Open http://localhost:3000/display in a **second Chrome window** next to it. This is what the customer sees.
3. Click the mic once and **allow microphone access** when Chrome asks.
4. To talk: click the mic **or press Space**, speak naturally, then pause. It sends by itself when you stop talking.
5. Keep the language on **हिंदी / Hinglish** (bottom right). Speak Hindi, English or a mix.

No mic, or a noisy room? Click any example chip under the text box, or type the same sentence and press **Send**. Every step below also works by typing.

### Step 1 · Inventory tab: set up the shop by voice
Click **Start with empty shelves**, then say each line:

| Say | What you will see |
|---|---|
| "Tata Namak, ek kilo ka packet, daam 28 rupaye, stock 40 packet" | a new product tile appears on the shelf and the assistant walks to it |
| "Parle-G, daam 10 rupaye, stock 50 packet" | Parle-G added |
| "Haldiram Bhujia, 200 gram, daam 50 rupaye, stock 20 packet" | a brand-new product with its pack size |
| "Kaju, 900 rupaye kilo, stock 5 kilo" | a loose item priced per kg |
| "Tata Namak, daam 30 rupaye" | the price is updated |

### Step 2 · Billing tab: sell by voice
| Say | What you will see |
|---|---|
| "Ek kilo namak, do Parle-G aur paav kilo kaju dijiye" | the assistant picks each item, it moves onto the counter, and the bill fills up live on both screens |
| "Parle-G hata dijiye" | Parle-G is removed from the bill |
| "Do Haldiram Bhujia" | added to the bill |
| "Bill bana do" | the customer screen shows the bill and a QR with the exact amount |
| *(scan the QR with any phone camera)* | the phone shows "Demo payment: ₹… to Sharma General Store" |
| "Payment mil gaya" | "₹… received" confirmation, the assistant says thank you, and stock goes down |

### Step 3 · Ask the shop
| Say | What you will see |
|---|---|
| "Kaju kitna bacha hai?" | the assistant goes to the shelf and answers out loud |
| "Aaj ka hisaab batao" | today's sales, spoken back |
| "Do kilo badam milega?" | "Ye item list mein nahi hai": it knows what the shop doesn't sell |

### Step 4 · Restock tab: supplier orders by voice
| Say | What you will see |
|---|---|
| "Supplier se 50 packet Parle-G mangwana hai" | Parle-G goes onto the supplier order |
| "Do peti namak aur das kilo kaju bhi" | the order is grouped by supplier, each with a **Send on WhatsApp** button that opens a ready order message |
| "Delivery aa gayi" | a delivery van drives in and shelf stock goes up |

Click **Reset demo** (top right) at any time to restore the original shop.

### Things worth noticing
- **Indian units and numbers:** paav, aadha kilo, dhai sau gram, dozen, peti, "20 rupaye ka dhaniya".
- **Hindi in Devanagari works too:** Chrome often writes Hindi speech in Devanagari, and the app understands both scripts.
- **Two screens stay in sync:** the counter and the customer display update live.
- **Works offline from AI:** the built-in parser handles all of the above with no API key. With a `GEMINI_API_KEY` it also understands messier speech, such as *"do sau, nahi nahi, dhai sau gram dal"* or *"noodles wala packet"*.
- The small text after each reply shows which engine answered (**local** or **Gemini**) and how fast.

## What it does (one core flow, end to end)

0. **Set up the shop by voice** (Inventory tab): walk along the shelves and say *"Tata Namak, ek kilo ka packet, daam 28 rupaye, stock 40 packet"*. Each sentence creates a product with price, pack size and starting stock (or updates an existing one). **Start with empty shelves** begins from an empty shop.
1. **Speak the order:** *"Ek kilo namak, do Parle-G, aadha kilo cheeni aur 20 rupaye ka dhaniya"*
2. The on-screen assistant walks to each shelf, picks the item and places it on the counter; the bill fills live.
3. **"Bill bana do"** shows the bill and a QR with the exact amount on the customer screen. With `SHOP_UPI_ID` set it is a real UPI payment QR; without it, it is a demo QR that shows "Demo payment: ₹119 to Sharma General Store" when scanned with any phone camera.
4. **"Payment mil gaya"** saves the bill and reduces stock automatically. Low stock is flagged.
5. **Restock by voice:** *"Supplier se 50 packet Parle-G mangwana hai"* or *"Do peti Maggi aur das kilo cheeni"* builds a supplier order grouped by supplier, sent on WhatsApp in one tap.
6. **"Delivery aa gayi"** adds the delivery back to stock.

### Voice commands it understands
| Say | What happens |
|---|---|
| `Ek kilo namak, do Parle-G aur 20 rupaye ka dhaniya` | Adds items with the right units and prices |
| `ढाई सौ ग्राम दाल, एक पाव टमाटर, दो दर्जन अंडे` | Devanagari, Hindi fractions, paav, dozen |
| `Parle-G hata dijiye` / `Cheeni ek kilo kar do` | Remove / change an item |
| `Bill bana do` / `Kitna hua?` | Bill + UPI QR |
| `Payment mil gaya` / `Paise mil gaye` | Payment received, stock updated |
| `Supplier se 50 packet Parle-G mangwana hai` / `Do peti Maggi` (Restock tab) | Supplier order |
| `Delivery aa gayi` / `Maal aa gaya` | Delivery received |
| `Maggi kitni bachi hai?` | Stock check, answered by voice |
| `Tata Namak, ek kilo ka packet, daam 28 rupaye, stock 40 packet` (Inventory tab) | New product with price, pack size and stock |
| `Kaju, 900 rupaye kilo, stock 5 kilo` (Inventory tab) | Loose item priced per kg |
| `Parle-G, daam 12 rupaye` (Inventory tab) | Updates the price of an existing product |
| `Aaj ka hisaab batao` | Today's sales summary |

Shorter forms work too, e.g. *"Tata namak 1 kilo 28 rupay, 40 packet"*. Tip: press **Space** to start/stop the mic. Click any shelf item to add it by tap. Prices can be said either way: "28 rupaye" or "Rs 28".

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
- `public/`: counter screen (animated store scene) and customer screen.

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

All products, prices and suppliers are synthetic. Use **Reset demo** on the counter screen to restore the starting stock.

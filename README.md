# medKit

> Winter Hacks (AWS). A voice assistant for elderly people that remembers their prescriptions and gets medicines delivered home, so they don't have to go out in the cold.

Kamla ji (72) says *"I need my thyroid tablet"*. medKit finds it in her **latest** prescription ("Dr. Sharma, 2 Nov 2026, Thyronorm 50 mcg, one tablet before breakfast"), asks before ordering, then checks nearby pharmacies one by one. Each pharmacy has **60 seconds** to confirm stock and delivery, otherwise the next one is asked. When a pharmacy accepts, a delivery rider is booked, and Kamla ji hears every step in a natural Indian voice.

## Three independent apps

| App | Who uses it | Server | Website |
|---|---|---|---|
| **medkit/** | 👵 the patient (voice) + 🧑‍⚕️ caregiver (uploads prescriptions) | :4000 | http://localhost:3000 |
| **medShop/** | 🏪 2 pharmacies: get order requests, accept/decline within 60 s | :4001 | http://localhost:3001/shop_1 and http://localhost:3001/shop_2 |
| **medBook/** | 🛵 delivery partner: rider picks up → on the way → delivered | :4002 | http://localhost:3002 |

They only talk over HTTP APIs and webhooks, like three separate companies:

```
medKit ── order request (60 s) ──► medShop      shop 1 (nearest) ✗ → shop 2 ✓
medKit ◄────── webhook answer ──── medShop
medKit ── delivery job ──────────► medBook
medKit ◄── picked up / on the way / delivered ── medBook   → spoken to the patient
```

## AWS (Sydney, ap-southeast-2)
- **Amazon S3**: prescription photos
- **Amazon DynamoDB**: each app has its own tables (`medkit_*`, `medshop_*`, `medbook_*`), including the medicine embeddings used for RAG
- **Amazon Polly**: the assistant's voice (Kajal, neural, English + Hindi)

## AI (runs locally with Ollama, Gemini optional)
| Job | Model |
|---|---|
| Read the prescription photo | `qwen3-vl:4b` (OCR) → `qwen3:4b-instruct` (structured JSON) |
| Conversation + ordering tool | `qwen3:4b-instruct` |
| RAG embeddings | `nomic-embed-text` |

Switch to Gemini by setting `LLM_PROVIDER` / `OCR_PROVIDER` / `EMBED_PROVIDER=gemini` in `medkit/server/.env`.

## Run it

Needs Node 20+, an AWS CLI profile named `medkit`, and Ollama with the three models:
```
ollama pull qwen3:4b-instruct
ollama pull qwen3-vl:4b
ollama pull nomic-embed-text
```

```
npm run install:all     # installs all 6 packages
cp .env.example medkit/server/.env   # then fill in bucket name etc.
npm run setup           # DynamoDB tables + demo patient, 2 pharmacies, 2 riders
npm run check           # tests S3, DynamoDB, Polly, Ollama
npm run demo:reset      # clears orders in all apps + reloads the 2 sample prescriptions
npm run dev             # starts all 3 servers + 3 websites
```

Open **4 browser windows** (Chrome or Edge for voice): patient, shop 1, shop 2, delivery.

### Patient features (medKit website)
- **Sign up / log in** with name, mobile number and a PIN. Demo account: **9000000001 / PIN 1234**.
- **Profile**: age, sex, blood group, address, allergies, conditions and emergency contact (not asked at sign-up; required fields are marked `*`).
- **QR medical card**: a QR code on the profile opens a public emergency card (no address, no login data) with call buttons. You can download it, share it, or make a new one (the old QR stops working). To scan from a phone, open the site via the laptop's Wi-Fi address (`http://192.168.x.x:3000`).
- **Where does it hurt?**: a 3D skeleton you can rotate. Tap a body part, choose a symptom and how bad it is (1–10), and type or say "I am having pain…". It's saved for the family and doctor; serious cases show call buttons for 112 and the emergency contact.

### Simulating the whole flow
1. **Window 1, patient:** http://localhost:3000. Log in (9000000001 / 1234), then allow the microphone and location. The bar under the greeting shows your location and the nearest shop. If you're not in Delhi, click **Use home** (the shops are in South Delhi).
2. **Window 2, shop 1:** http://localhost:3001/shop_1 (nearest; it is out of Thyronorm 50 on purpose)
3. **Window 3, shop 2:** http://localhost:3001/shop_2. The **Medicines** tab has 30 medicines with images, prices and stock you can change.
4. **Window 4, delivery:** http://localhost:3002
5. In window 1, tap the mic and say *"I need my thyroid medicine"*, then *"yes"*.
6. In window 2, the order appears with a 60 s countdown: click **Out of stock** (or let it time out). It jumps to window 3: click **In stock & can deliver**.
7. In window 4, a rider is assigned. Click **Picked up → On the way → Delivered**. Kamla ji hears every step.

Tip for recording: set `SHOP_TIMEOUT_SECONDS=15` in `medkit/server/.env`.

Shop locations are fixed (South Delhi). The patient's location comes from the browser, shops are asked **nearest first**, and delivery time depends on distance. Medicine images are generated with `npm --prefix medShop/web run images`.

Other commands:
- `npm run chat`: talk to the agent from the terminal
- `npm run test:e2e`: full order → 3 shops → delivery test across all apps

## Docs
[PLAN](PLAN.md) · [REQUIREMENTS](REQUIREMENTS.md) · [AWS_SETUP](AWS_SETUP.md) · [ARCHITECTURE](ARCHITECTURE.md) · [IMPLEMENTATION](IMPLEMENTATION.md) · [PROGRESS](PROGRESS.md)

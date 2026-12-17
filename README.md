# medKit

> Winter Hacks (AWS). A voice assistant for elderly people that remembers their prescriptions and gets medicines delivered home, so they don't have to go out in the cold.

Kamla ji (72) says *"I need my thyroid tablet"*. medKit finds it in her **latest** prescription ("Dr. Sharma, 2 Nov 2026, Thyronorm 50 mcg, one tablet before breakfast"), asks before ordering, then checks nearby pharmacies one by one. Each pharmacy has **60 seconds** to confirm stock and delivery, otherwise the next one is asked. When a pharmacy accepts, a delivery rider is booked, and Kamla ji hears every step in a natural Indian voice.

## Three independent apps

| App | Who uses it | Server | Website |
|---|---|---|---|
| **medkit/** | 👵 the patient (voice) + 🧑‍⚕️ caregiver (uploads prescriptions) | :4000 | http://localhost:3000 |
| **medShop/** | 🏪 pharmacies: get order requests, accept/decline within 60 s | :4001 | http://localhost:3001 (one shop: `/shop_1`) |
| **medBook/** | 🛵 delivery partner: rider picks up → on the way → delivered | :4002 | http://localhost:3002 |

They only talk over HTTP APIs and webhooks, like three separate companies:

```
medKit ── order request (60 s) ──► medShop      shop 1 ✗ → shop 2 ✗ → shop 3 ✓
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
npm run setup           # DynamoDB tables + demo patient, 3 pharmacies, 2 riders
npm run check           # tests S3, DynamoDB, Polly, Ollama
npm run demo:reset      # loads the 2 sample prescriptions from samples/
npm run dev             # starts all 3 servers + 3 websites
```

Open the three websites in three browser windows (Chrome or Edge for voice).

Other commands:
- `npm run chat`: talk to the agent from the terminal
- `npm run test:e2e`: full order → 3 shops → delivery test across all apps

## Docs
[PLAN](PLAN.md) · [REQUIREMENTS](REQUIREMENTS.md) · [AWS_SETUP](AWS_SETUP.md) · [ARCHITECTURE](ARCHITECTURE.md) · [IMPLEMENTATION](IMPLEMENTATION.md) · [PROGRESS](PROGRESS.md)

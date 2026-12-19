# medKit

A voice-first medication assistant for elderly patients. medKit reads uploaded prescriptions, answers questions about them, and orders medicines from nearby pharmacies, with home delivery and live spoken updates.

Built for the **Winter Hacks** hackathon on AWS.

---

## Overview

Many elderly patients find it hard to visit a pharmacy, especially in winter, and often don't remember the exact medicine or strength a doctor prescribed. medKit addresses both problems:

1. **Prescription memory.** Prescriptions are uploaded once as photos. A vision model extracts each medicine (name, strength, dosage, frequency, instructions, prescribing doctor and date), and the records are indexed for retrieval-augmented generation (RAG).
2. **Grounded answers.** The patient speaks naturally ("I need my thyroid medicine"). The assistant answers only from the stored prescriptions and always cites the source, for example: "In your prescription from Dr. S. Sharma dated 2 November 2026, I found Thyronorm 50 mcg, one tablet every morning before breakfast." When a medicine appears in several prescriptions, the latest one is used.
3. **Ordering with fallback.** After explicit confirmation, the order is sent to the nearest pharmacy. Each pharmacy has a configurable window (60 s by default) to confirm stock and delivery. If it declines or doesn't answer, the next nearest pharmacy is asked.
4. **Delivery tracking.** When a pharmacy accepts, a delivery job is booked with a rider, and every step (assigned, picked up, on the way, delivered) is shown and spoken to the patient.
5. **Family and doctor.** The family contact gets order updates (WhatsApp message ready to send, and email through Amazon SES when set up), and a doctor appointment is one WhatsApp message away. If something sounds serious, the assistant tells the patient to call 108.
6. **Medicines without a prescription.** If the patient asks for a medicine that is not in their prescriptions, medKit says so, explains what the medicine is used for and orders it only after they confirm. Prescription-only medicines (antibiotics, BP, thyroid, diabetes and similar) are never ordered without a prescription.

## System architecture

The system is three independent services. Each has its own API server, web front end and DynamoDB tables, and they communicate only through HTTP APIs and webhooks.

| Service | Role | API | Web |
|---|---|---|---|
| `medkit/` | Patient assistant: voice chat, prescriptions, RAG, profile, ordering engine | `:4000` | `:3000` |
| `medShop/` | Pharmacy partner portal: each pharmacy signs in to its own order checklist and stock | `:4001` | `:3001` |
| `medBook/` | Delivery partner (captain) app: order offers, pickup and drop-off | `:4002` | `:3002` |

```mermaid
flowchart LR
  P["Patient<br/>medKit web :3000"] <--> K["medKit API :4000<br/>agent · RAG · orders"]
  K -- "order request (timeout)" --> S["medShop API :4001"]
  S -- "accept / decline (webhook)" --> K
  K -- "delivery job" --> B["medBook API :4002"]
  B -- "status updates (webhook)" --> K
  S <--> SW["Pharmacy portal :3001"]
  B <--> BW["Captain app :3002"]

  K --> S3[("Amazon S3<br/>prescription images")]
  K --> DDB[("Amazon DynamoDB")]
  S --> DDB
  B --> DDB
  K --> POL["Amazon Polly<br/>speech"]
  K --> AI["Ollama (local)<br/>Qwen3-VL · Qwen3 · nomic-embed"]
```

### Prescription pipeline
1. The image is stored in **Amazon S3**.
2. `qwen3-vl:4b-instruct` performs OCR on the photo.
3. `qwen3:4b-instruct` converts the text into structured JSON (medicines, doctor, date, confidence).
4. Each medicine is embedded with `nomic-embed-text` and stored in **Amazon DynamoDB**.

### Conversation (RAG)
For every user message, the most relevant medicines are retrieved (cosine similarity plus everyday-term matching, with the latest prescription taking priority). They are passed to the model as the only facts it may use. Ordering is exposed to the model as a tool, and the server checks for explicit user confirmation before placing an order.

## Features

**Patient app (medKit)**
- Voice conversation in English or Hindi: browser speech recognition for input, Amazon Polly (neural voice) for output, with a text fallback
- Answers cite the doctor and date; the assistant never states a dose that isn't in a prescription
- Order tracking with prices, product images, a live delivery map and spoken status updates
- Prescription upload with extracted results shown for review
- Home page, then email sign-up / log in; a sidebar app with a Perplexity-style chat as the first screen
- Profile with medical and emergency-contact details; required fields are enforced on the profile page, not at sign-up
- **QR emergency medical card**: a public, revocable link showing blood group, allergies, conditions, current medicines and emergency contacts (no address or login data)
- **3D body check**: tap the exact spot on a male or female 3D body; the AI maps it to a likely condition (e.g. headache, knee pain) and suggests medicines from your prescriptions or common over-the-counter options, with emergency prompts for severe symptoms
- Browser geolocation: pharmacies are contacted nearest first

**Pharmacy portal (medShop)**
- Two independent pharmacies (City Care Pharmacy, Apollo Medicos). Each owner signs in with email + password and sees only their own pharmacy's orders, stock and activity; accounts are provisioned, there is no sign-up
- Order checklist: medKit orders arrive live with a sound and a countdown. Each item shows the pharmacy's stock; tick "Med available to customer" to accept, or "Not available" to pass the order to the next pharmacy
- Medicine catalogue and stock: 30 medicines with in stock / low / out of stock status, search and filters; owners edit stock, and accepted orders reduce it automatically
- Activity log of sign-ins, order decisions (with who made them) and stock changes

**Doctor, family and safety (medKit)**
- Doctor appointments (sidebar, Body check, or "book an appointment" in chat) open WhatsApp to the clinic number (`DOCTOR_WHATSAPP`) with the patient's details, reason, preferred time and current medicines; the patient presses Send
- For small everyday problems the assistant may suggest one common over-the-counter medicine (checked against allergies and conditions), always ending with "please consult your doctor"
- A message that sounds like an emergency (chest pain, a fall, too many tablets...) always gets "please call 108 now"
- Family messages: order accepted, out for delivery, delivered or failed; "tell my son ..." in the chat opens WhatsApp with the message ready

**Delivery captain app (medBook)**
- Mobile-first app in a phone frame, with email + password login and sign-up
- On/off duty toggle; new orders are offered to on-duty captains with a 30-second countdown, and a declined or expired offer moves to the next captain
- Offer card with payout, pickup and drop-off, a countdown ring, an alert sound and swipe-to-accept
- Turn-by-turn navigation on real roads (OpenStreetMap routing via OSRM): the scooter moves along the route with a live ETA, and its position is streamed to the patient's map in medKit
- Item checklist at the pharmacy, and a 4-digit delivery PIN (shown to the patient in medKit) to complete the drop-off
- Bottom tabs for order history, earnings (today and the last 7 days) and profile

## Tech stack

| Layer | Technology |
|---|---|
| Front end | Next.js 16, React 19, Tailwind CSS v4, shadcn/ui, Lucide icons, three.js, Leaflet (OpenStreetMap), Socket.IO client |
| Back end | Node.js 22, Express 5, Socket.IO |
| Cloud (AWS, `ap-southeast-2`) | Amazon S3, Amazon DynamoDB, Amazon Polly |
| AI (local) | Ollama with `qwen3-vl:4b-instruct`, `qwen3:4b-instruct`, `nomic-embed-text` |
| AI (optional) | Google Gemini, switchable per task via environment variables |

## Getting started

### Prerequisites
- Node.js 20 or later
- An AWS account with access to S3, DynamoDB and Polly, and an AWS CLI profile (default name `medkit`)
- [Ollama](https://ollama.com) with the following models:
  ```bash
  ollama pull qwen3:4b-instruct
  ollama pull qwen3-vl:4b-instruct
  ollama pull nomic-embed-text
  ```
- A GPU with about 6 GB of VRAM is recommended for the local models
- Chrome or Edge, for voice input

### Installation
```bash
git clone https://github.com/awaishh/medKit.git
cd medKit
npm run install:all
```

### Configuration
Copy the template and fill in your values:
```bash
cp .env.example medkit/server/.env
```

| Variable | Description |
|---|---|
| `AWS_REGION`, `AWS_PROFILE` | AWS region and CLI profile |
| `S3_BUCKET` | Bucket for prescription images |
| `LLM_PROVIDER`, `OCR_PROVIDER`, `EMBED_PROVIDER` | `ollama` (default) or `gemini` |
| `OLLAMA_*`, `GEMINI_*` | Model names and keys |
| `POLLY_VOICE_ID`, `POLLY_ENGINE` | Voice settings (default `Kajal`, `neural`) |
| `SHOP_TIMEOUT_SECONDS` | How long each pharmacy has to respond before the next one is asked (default 240 = 4 minutes) |
| `AUTH_SECRET` | Secret used to sign login tokens (use a long random value) |
| `PARTNER_KEY` | Shared secret for calls between medKit, medShop and medBook. Put the same long random value in all three `.env` files |
| `SES_FROM` | Verified Amazon SES sender address for family emails. Leave empty to turn email off (WhatsApp messages still work) |
| `DOCTOR_WHATSAPP` | WhatsApp number of the clinic that receives appointment requests (default `6201664423`) |

`medShop/server/.env` and `medBook/server/.env` need `AWS_REGION`, `AWS_PROFILE`, `PORT`, `WEB_ORIGIN` and the same `PARTNER_KEY` as medKit.

AWS credentials are read from the AWS CLI profile and are never stored in the repository.

### Setup and run
```bash
npm run setup        # create DynamoDB tables and seed demo data (patient, 2 pharmacies, 3 delivery captains)
npm run check        # verify S3, DynamoDB, Polly and Ollama connectivity
npm run demo:reset   # clear orders in all services and load the sample prescriptions
npm run dev          # start all three APIs and web apps
```

| Application | URL |
|---|---|
| Patient app | http://localhost:3000 |
| Pharmacy portal (open two tabs: one per pharmacy) | http://localhost:3001 |
| Delivery captain app | http://localhost:3002 |

Demo accounts:
- Patient app: email `demo@gmail.com`, password `123456`
- Captain app: email `captain@gmail.com`, password `123456`
- Pharmacy owners: `citycare@gmail.com` (City Care Pharmacy) and `apollo@gmail.com` (Apollo Medicos), password `123456`. The session belongs to the browser tab, so each tab can be signed in to a different pharmacy

## Live demo (deployment)

The three apps run online on one AWS EC2 server (Sydney), each with its own address:

| App | Website | API |
|---|---|---|
| medKit (patient) | https://medkit.3-24-41-234.sslip.io | https://api.medkit.3-24-41-234.sslip.io |
| medShop (pharmacy) | https://medshop.3-24-41-234.sslip.io | https://api.medshop.3-24-41-234.sslip.io |
| medBook (delivery) | https://medbook.3-24-41-234.sslip.io | https://api.medbook.3-24-41-234.sslip.io |

Logins are the same demo accounts as locally (patient `demo@gmail.com`, pharmacies `citycare@gmail.com` / `apollo@gmail.com`, captain `captain@gmail.com`, password `123456`).

How it is set up:
- **AWS**: one EC2 `t3.medium` with a fixed (Elastic) IP; an IAM role gives it DynamoDB, S3 and Polly access, so no AWS keys are stored on it. The online site uses its own `prod_` tables and bucket, separate from local development.
- **HTTPS**: Caddy gets certificates automatically; `sslip.io` turns the IP into hostnames, so no domain is needed. Browsers need HTTPS for location and the microphone.
- **AI**: online the app uses Google Gemini (chat and prescription reading `gemini-3.5-flash-lite`, embeddings `gemini-embedding-001`); locally it uses Ollama. The provider is chosen in each server's `.env`, so the code is the same.
- **Processes**: PM2 runs the six parts and restarts them on crash or reboot ([deploy/ecosystem.config.cjs](deploy/ecosystem.config.cjs), [deploy/Caddyfile](deploy/Caddyfile)).

Update the live site after committing: `bash deploy/update.sh` (uploads the latest commit, builds the websites and restarts; the server's own `.env` files are kept).

Moving to your own domain later: point DNS records (`medkit.example.com`, `api.medkit.example.com`, and the same for medshop and medbook) at the server IP, replace the hostnames in `/etc/caddy/Caddyfile`, update `WEB_ORIGIN` in the three server `.env` files and `NEXT_PUBLIC_API_URL` in the three `web/.env.production` files on the server, then run `bash deploy/update.sh`.

## Usage walkthrough

1. Open the four URLs above in separate browser windows. The patient app starts at a home page; log in with the demo account to reach the chat. Allow microphone and location access when prompted.
2. In the patient app, say or type "I need my thyroid medicine". The assistant cites the latest prescription and asks for confirmation. Reply "yes".
3. In two tabs of the pharmacy portal, sign in as City Care Pharmacy and as Apollo Medicos. Pharmacy 1 (nearest) receives the order in its checklist. Its Thyronorm 50 is out of stock, so click **Not available** (or let the timer run out).
4. Pharmacy 2 receives the order. Tick **Med available to customer**.
5. In the captain app, log in and swipe **Go on duty** (before or after the order). Swipe to accept the offer and follow the route to the pharmacy (**Skip** fast-forwards the ride). Tick the items, swipe to confirm pickup, ride to the customer and enter the delivery PIN shown in the patient app.
6. The patient app shows and speaks each step until delivery is complete.

Locations follow the browser. The patient app and the captain app use the device's current location (allow location access when asked). If the patient is more than 8 km from the demo pharmacies, the two pharmacies move to real streets about 0.5 km and 1.4 km away (addresses from OpenStreetMap). With location turned off, medKit uses the last known location or the home address from the profile. For shorter demos, set `SHOP_TIMEOUT_SECONDS=15`.

## Scripts

| Command | Description |
|---|---|
| `npm run install:all` | Install dependencies for all six packages |
| `npm run setup` | Create DynamoDB tables and seed demo data |
| `npm run check` | Connectivity check for AWS services and AI providers |
| `npm run dev` | Run all services in development mode |
| `npm run demo:reset` | Reset orders and reload the sample prescriptions |
| `npm run chat` | Chat with the assistant from the terminal |
| `npm run test:e2e` | End-to-end test: order → pharmacy cascade → delivery |
| `npm --prefix medkit/server run reembed` | Rebuild embeddings after changing the embedding provider |
| `npm --prefix medShop/web run images` | Regenerate medicine pack images |

## Project structure

```
medkit/
  server/    Express API: agent, RAG, ingestion, orders, auth, Polly
    src/ai/        provider layer (Ollama, Gemini)
    src/agent/     system prompt, tools, conversation loop
    src/services/  ingest, rag, orders, accounts, tts
    scripts/       setup, check, demo reset, chat CLI, e2e test
  web/       Next.js patient app (assistant, prescriptions, profile, body map, QR card)
medShop/
  server/    pharmacy API, catalogue, stock
  web/       pharmacy partner portal (sign in, order checklist, stock)
medBook/
  server/    delivery API, riders, jobs
  web/       captain app (mobile)
samples/     sample prescription images
```

## Security and safety
- Passwords are hashed with scrypt; sessions use HMAC-signed tokens. Pharmacy and rider sessions are also recorded on the server, so signing out really ends them; 5 wrong passwords lock an account for 5 minutes
- Every call between the three apps (order requests, answers, delivery bookings and webhooks) must carry the shared `PARTNER_KEY`; requests without it are rejected
- Each pharmacy can only read and change its own orders and stock; the shop list given to medKit has no stock or owner details; order decisions and stock changes are logged with who made them
- Riders get live updates only for their own offers and trips. The delivery PIN is never sent to the rider app, and 5 wrong PINs block the drop-off
- Patient data endpoints require authentication; prescription files are only served to their owner
- The S3 bucket is private and encrypted at rest
- The public medical card exposes only emergency-relevant information, and its link can be revoked at any time
- The assistant gives no medical advice, cites its sources, and requires explicit confirmation before ordering

## Roadmap
- Integration with real pharmacy and delivery partner APIs
- Amazon Bedrock as an additional model provider
- Hosting in the Mumbai region (`ap-south-1`) for data residency in India
- Caregiver notifications by SMS

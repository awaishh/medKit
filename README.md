# medKit

*A voice-first medicine assistant for elderly people.* medKit remembers every prescription, answers questions about them in plain words by voice (English or Hindi), and gets medicines delivered from the nearest pharmacy, so nobody has to step out in the cold.

Built for the *Winter Hacks* hackathon on *AWS*.

### 🌐 Live demo

| App | Who it's for | Link |
|---|---|---|
| *medKit* | Patient and family | *https://medkit.website* |
| *medShop* | Pharmacy owners | *https://shop.medkit.website* |
| *medBook* | Delivery riders (captains) | *https://book.medkit.website* |

| Demo login | Email | Password |
|---|---|---|
| Patient (medKit) | demo@gmail.com | 123456 |
| Pharmacy 1, City Care (medShop) | citycare@gmail.com | 123456 |
| Pharmacy 2, Apollo Medicos (medShop) | apollo@gmail.com | 123456 |
| Rider (medBook) | captain@gmail.com | 123456 |

> Allow *location* and *microphone* access when the browser asks: medKit finds the pharmacies near you and listens to your voice.

---

## Contents
- [The problem](#the-problem)
- [What medKit does](#what-medkit-does)
- [Architecture](#architecture)
- [The AI agent](#the-ai-agent)
- [Features](#features)
- [Safety](#safety)
- [Tech stack](#tech-stack)
- [Run it locally](#run-it-locally)
- [Demo walkthrough](#demo-walkthrough)
- [Deployment](#deployment)
- [Scripts](#scripts)
- [Project structure](#project-structure)
- [Security](#security)
- [Roadmap](#roadmap)

---

## The problem

Elderly people often find it hard to get to a pharmacy, especially in winter, and many don't remember the exact name or strength of the medicine their doctor prescribed. Typing into apps is hard for them too. Families worry, but can't always be there.

## What medKit does

1. *Remembers prescriptions.* Upload a photo once. A vision model reads every medicine (name, strength, dose, timing, doctor, date), and the records are indexed for retrieval (RAG).
2. *Answers from them, by voice.* "I need my thyroid medicine" → "In your prescription from Dr. S. Sharma dated 2 November 2026, I found Thyronorm 50 mcg, one tablet every morning before breakfast. Shall I order one strip?" When a medicine appears on several prescriptions, the latest one wins, and a dose change is pointed out.
3. *Orders from the nearest pharmacy.* After a clear "yes" ("haan", "hnn order kro" and many more work), the order goes to the nearest pharmacy. Each pharmacy has *4 minutes* to confirm; if it declines or doesn't answer, the next nearest is asked.
4. *Delivers and tracks.* A rider is booked with the pharmacy as pickup and the patient's current location as drop-off. Every step is shown, spoken and pushed as a notification on any page, with a live map and a delivery PIN.
5. *Helps with everyday problems.* For a headache or acidity it suggests one common over-the-counter medicine, checked against allergies and conditions, always with "please consult your doctor".
6. *Keeps family and doctor close.* "Tell my son I took my medicine" opens WhatsApp with the message ready. Doctor appointments are one tap from a list of your own doctors.

## Architecture

**[Open the full architecture diagram in Excalidraw](https://excalidraw.com/#json=KqWYIl1EycQa3oBqcws0d,xCD48JdRs__sUe1CC_9fHA)**

One diagram holds all three views: the overall architecture, the detailed view (every app, its parts, the AWS services and the order flow) and the OCR + RAG pipelines. It opens in Excalidraw, where you can zoom and pan. The sections below explain each view in words.

[![medKit architecture diagram](docs/medkit-architecture-icons.png)](https://excalidraw.com/#json=KqWYIl1EycQa3oBqcws0d,xCD48JdRs__sUe1CC_9fHA)

*Click the picture to open the interactive diagram.*

### 1. Overall architecture

Three independent apps, each with its own website, API server and DynamoDB tables. They talk only through HTTP APIs and webhooks, signed with a shared partner key. In the diagram, the red numbers follow one request, from "I need my thyroid medicine" to the delivery.

| App | Role | API | Web |
|---|---|---|---|
| medkit/ | Patient assistant: voice chat, prescriptions, RAG agent, ordering engine | :4000 | :3000 |
| medShop/ | Pharmacy partner portal: each pharmacy's order checklist and stock | :4001 | :3001 |
| medBook/ | Delivery partner (captain) app: offers, navigation, pickup and drop-off | :4002 | :3002 |

*Order flow:* patient says yes → request to the nearest pharmacy → accepted? (declined or silent for 4 minutes = the next nearest pharmacy) → delivery job to a rider → live status and GPS back to the patient → Amazon Polly speaks every update.

### 2. OCR + RAG architecture

How a prescription is read once (OCR), and how every question is answered from it (RAG: retrieve the saved facts first, then let the AI answer using only those facts).

*A. Reading a prescription (OCR), once per upload*
1. The photo or PDF is saved privately to *Amazon S3*, then straightened and resized.
2. *Gemini* reads the printed or handwritten text off the photo.
3. *Gemini* turns it into structured data: medicines, doctor, date and a confidence level per item.
4. medKit cleans it up: removes "Tab.", turns 1-0-1 into "morning and night", and adds everyday words ("sugar", "BP", "thyroid").
5. *Gemini embeddings* (gemini-embedding-001) turn each medicine into a search vector.
6. Everything is saved to *Amazon DynamoDB*; low-confidence items are flagged for review.

*B. Answering a question (RAG), on every message*
1. The patient speaks or types: "I need my thyroid tablet".
2. The question becomes a search vector with the same Gemini embedding model.
3. It is compared with every saved medicine (cosine similarity, plus a bonus for shared words).
4. Only strong matches are kept; no match means "not found", never a guess.
5. If a medicine is on several prescriptions, the newest wins and the older strength is mentioned.
6. *Gemini* answers from those records only, naming the doctor and date, and asks before ordering.
7. The reply is shown on screen and spoken by *Amazon Polly*; a clear "yes" starts the order.

## The AI agent

medKit is a *tool-calling agent with RAG*, built directly on **Google Gemini's** native function calling (no LangChain), so every step can be guarded in code.

- *Tools:* find_medicine, list_current_medicines, place_order, get_order_status, message_family, book_appointment
- *Loop:* the model calls a tool, the code runs it, the result goes back, up to 6 steps per turn
- *Memory:* the conversation per chat session
- *Guardrails in code:* ordering needs an explicit "yes"; family messages and appointments are always actually written; emergencies always get "call 108"; replies are cleaned (no repeats or emojis)
- *Models:* gemini-3.5-flash-lite for chat and reading prescriptions, gemini-embedding-001 for search vectors

## Features

### medKit: patient app
- *Voice chat* in English or Hindi: browser speech recognition in, Amazon Polly neural voice out, with typing as a fallback
- *Thinking indicator, replies that type out word by word*, and a chat that scrolls with the conversation
- *Prescriptions*: upload a photo, review what was read; answers always cite the doctor and date
- *Order any medicine*:
  - from your prescriptions
  - or by name ("order paracetamol", "order an inhaler"): medKit explains what it is for and asks before ordering
  - prescription-only medicines (antibiotics, inhalers…) are explained with a reminder to keep the prescription ready
- *74 products* at the partner pharmacies: everyday medicines, antibiotics, inhalers, cough and cold, stomach, vitamins, *women's care (sanitary pads, liners, period pain)*, first aid and skin care
- *Order tracking*: prices, product images, a live map with the rider moving, a delivery PIN, spoken updates, and notifications on every page
- *Your doctors*: saved doctors plus those found on your prescriptions; pick one and book in one tap (WhatsApp to the doctor's own number, or the clinic line). A one-time form books any other doctor without saving them. The chat can book too ("book an appointment with Dr. Sharma")
- *Family messages*: "message my son…", "Amit ko bata do…" → WhatsApp opens with the message ready; order updates can be shared automatically
- *3D body check*: tap where it hurts on a 3D body; the AI suggests what it commonly is, your relevant prescribed medicines or a safe over-the-counter option, and when to see a doctor
- *QR medical card*: a public, revocable link with blood group, allergies, conditions, current medicines and the emergency contact
- *Current location everywhere*: GPS, then the last known location, then the home address; addresses are always shown in English letters

### medShop: pharmacy portal
- Two independent pharmacies (City Care Pharmacy, Apollo Medicos); each owner sees only their own orders and stock
- *Order checklist:* medKit orders arrive live with a sound and a 4-minute countdown; each item shows the pharmacy's stock; tick *available* to accept, or *Not available* to pass it on
- *Medicine catalogue and stock*: 74 products with stock status, search and category filters (incl. Women's Care, First Aid & Skin); accepted orders reduce stock automatically
- Owner accounts only (no public sign-up); sessions end on sign-out; 5 wrong passwords lock an account for 5 minutes

### medBook: delivery captain app
- Mobile app in a phone frame; email and password login and sign-up
- On/off duty; offers go to on-duty captains with a 30-second countdown and pass on if declined
- Offer card with payout, pickup and drop-off, an alert sound and swipe-to-accept
- Turn-by-turn navigation on real roads (OpenStreetMap + OSRM); the live position is streamed to the patient's map
- Item checklist at the pharmacy and a 4-digit delivery PIN at the door
- Order history, earnings (today and last 7 days) and profile

## Safety

- Answers about prescribed medicines come only from the prescriptions, with the source
- Never changes, stops or doubles a prescribed dose; a *missed dose* gets a fixed safe answer ("don't take two together, ask your doctor or pharmacist")
- Everyday advice only from a small vetted list of over-the-counter medicines, filtered against the patient's allergies and conditions, always ending with "please consult your doctor"
- Medicines the patient is *allergic* to are never ordered
- Anything that sounds like an *emergency* (chest pain, a fall, too many tablets…) always gets "call 108 now" and an offer to message the family
- Talk of *self-harm* gets a fixed, caring reply with the Tele-MANAS helpline (14416) and 108, and ordering is paused
- Nothing is ordered without an explicit confirmation from the patient

## Tech stack

| Layer | Technology |
|---|---|
| Front end | Next.js 16, React 19, Tailwind CSS v4, shadcn/ui, Lucide icons, three.js, Leaflet (OpenStreetMap), Socket.IO client |
| Back end | Node.js 22, Express 5, Socket.IO |
| AWS (ap-southeast-2) | Amazon DynamoDB, Amazon S3, Amazon Polly, Amazon EC2 (live site), IAM roles, Amazon SES (optional family emails) |
| AI | Google Gemini: gemini-3.5-flash-lite (agent chat, OCR and structuring), gemini-embedding-001 (RAG embeddings) |
| Hosting | EC2 + Caddy (automatic HTTPS) + PM2, domain medkit.website |

## Run it locally

### Prerequisites
- Node.js 20 or later
- An AWS account with DynamoDB, S3 and Polly, and an AWS CLI profile named medkit (aws configure --profile medkit)
- A *Google Gemini API key* 


### Install
bash
git clone https://github.com/awaishh/medKit.git
cd medKit
npm run install:all


### Configure
bash
cp .env.example medkit/server/.env


| Variable (medkit/server/.env) | Description |
|---|---|
| AWS_REGION, AWS_PROFILE | AWS region and CLI profile |
| S3_BUCKET | Private bucket for prescription photos |
| DDB_TABLE_PREFIX | Table name prefix (default medkit_) |
| LLM_PROVIDER, OCR_PROVIDER, EMBED_PROVIDER | gemini |
| GEMINI_API_KEY | Your Gemini API key |
| GEMINI_CHAT_MODEL, GEMINI_EMBED_MODEL | gemini-3.5-flash-lite, gemini-embedding-001 |
| POLLY_VOICE_ID, POLLY_ENGINE | Voice (default Kajal, neural) |
| SHOP_TIMEOUT_SECONDS | How long each pharmacy has to answer (default 240 = 4 minutes) |
| AUTH_SECRET | Long random secret for login tokens |
| PARTNER_KEY | Shared secret between the three apps: the same long random value in all three .env files |
| DOCTOR_WHATSAPP | Clinic line for doctors without their own number (default 6201664423) |
| SES_FROM | Optional verified Amazon SES sender for family emails (WhatsApp works without it) |

medShop/server/.env and medBook/server/.env need AWS_REGION, AWS_PROFILE, PORT, WEB_ORIGIN and the same PARTNER_KEY (optional TABLE_PREFIX for separate tables). AWS keys stay in the AWS CLI profile and are never stored in the repository.

### Set up and run
bash
npm run setup        # create the DynamoDB tables and demo data (patient, 2 pharmacies, 3 captains)
npm run check        # check S3, DynamoDB, Polly and Gemini
npm run demo:reset   # clear orders and load the sample prescriptions
npm run dev          # start all three apps (6 processes)


| App | Local URL |
|---|---|
| medKit | http://localhost:3000 |
| medShop (open two tabs, one per pharmacy) | http://localhost:3001 |
| medBook | http://localhost:3002 |

## Demo walkthrough

1. Open medKit, medShop (two tabs: City Care and Apollo) and medBook side by side, and log in with the demo accounts.
2. In medKit, say or type *"I need my thyroid medicine"*. It cites the latest prescription and asks to order; say *"yes"*.
3. City Care (nearest) gets the order with a 4-minute countdown. Its Thyronorm 50 is out of stock, so press *Not available*.
4. Apollo Medicos gets it next. Tick *available*.
5. In medBook, go on duty and swipe to accept. Follow the route to the pharmacy (*Skip* fast-forwards), tick the items, confirm pickup, ride to the patient and enter the *PIN* shown in medKit.
6. medKit shows and speaks every step, with the rider moving on the map, until *delivered*.

More to try: "I have a headache", "message my son that I took my medicine", "book an appointment with my doctor", "I forgot my tablet this morning".

## Deployment

The live site runs on one *AWS EC2* server in Sydney with a fixed IP:

- *Six HTTPS addresses* (three websites, three APIs) under medkit.website; *Caddy* handles certificates; www and old links redirect
- *PM2* runs the six parts and restarts them on crash or reboot ([deploy/ecosystem.config.cjs](deploy/ecosystem.config.cjs), [deploy/Caddyfile](deploy/Caddyfile))
- An *IAM role* gives the server DynamoDB, S3 and Polly access, so no AWS keys are stored on it
- The live site has its own prod_ tables and bucket, separate from local development
- Update after committing: bash deploy/update.sh (uploads the latest commit, rebuilds, restarts; the server keeps its own .env)

## Scripts

| Command | Description |
|---|---|
| npm run install:all | Install all six packages |
| npm run setup | Create DynamoDB tables and demo data |
| npm run check | Check AWS services and Gemini |
| npm run dev | Run everything in development mode |
| npm run demo:reset | Reset orders and reload the sample prescriptions |
| npm run chat | Chat with the assistant in the terminal |
| npm run test:e2e | End-to-end test: order → pharmacy cascade → rider → PIN → delivered |
| npm --prefix medkit/server run reembed | Rebuild embeddings after changing the embedding provider |
| npm --prefix medShop/web run images | Regenerate product images |
| bash deploy/update.sh | Ship the latest commit to the live server |

## Project structure


medkit/
  server/          Express API
    src/ai/          Gemini client (chat, OCR, embeddings)
    src/agent/       system prompt, tools, agent loop and guardrails
    src/services/    ingest (OCR), rag, orders, appointments, family, location, catalog, tts
    scripts/         setup, check, demo reset, chat CLI, end-to-end test
  web/             Next.js patient app (chat, prescriptions, body check, doctors, profile, QR card)
medShop/
  server/          pharmacy API, 74-product catalogue, stock
  web/             pharmacy portal (sign in, order checklist, catalogue and stock)
medBook/
  server/          delivery API, riders, jobs
  web/             captain app (mobile)
deploy/            server update script, PM2 and Caddy config
docs/              architecture diagrams
samples/           sample prescription images


## Security

- Passwords hashed with scrypt; HMAC-signed session tokens; pharmacy and rider sessions are stored server-side, so signing out really ends them; 5 wrong passwords lock an account for 5 minutes
- Every call between the three apps carries the shared PARTNER_KEY; requests without it are rejected
- Each pharmacy can read and change only its own orders and stock
- Riders get updates only for their own offers and trips; the delivery PIN is never sent to the rider app, and 5 wrong PINs block the drop-off
- Patient data needs login; prescription photos are served only to their owner from a private S3 bucket
- The live server uses an IAM role (no stored AWS keys) and HTTPS everywhere
- The public medical card shows only emergency-relevant information and can be revoked at any time

## Roadmap
- Medicine reminders with "taken" tracking and a missed-dose alert to the family
- Refill prediction: "your Thyronorm runs out in 3 days, shall I reorder?"
- "Is this the right tablet?" photo check of a medicine strip
- Real pharmacy and delivery partner integrations
- Amazon Bedrock as a model provider, and hosting in Mumbai (ap-south-1)

---

<p align="center">Made with ❤️ by <b>Awaish</b> &amp; <b>Gautam</b></p>
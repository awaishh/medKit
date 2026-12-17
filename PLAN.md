# medKit — Project Plan

## 1. The idea, restated

**Problem.** In winter, many elderly people find it hard to go to a medical shop. Many also don't remember exactly which medicines the doctor prescribed, or at what strength. For example: "I take a thyroid tablet... 25? 50? 75 mcg?"

**Solution.** medKit is a voice assistant that does three things:

1. **Remembers prescriptions.** A family member or caregiver uploads the prescriptions once (photo or PDF). The file is stored in **Amazon S3**. **Gemini** reads the photo (OCR) and turns it into structured medicine records: name, strength, dosage, frequency, doctor, date. These records and their embeddings are stored in **Amazon DynamoDB** for retrieval (RAG).
2. **Answers from the prescription, never from guesswork.** The user says *"I need my thyroid medicine."* The agent searches the stored prescriptions and replies:
   > "In your latest prescription from **Dr. Sharma** dated **2 Nov 2026**, I found **Thyronorm 50 mcg**, one tablet every morning before breakfast. Shall I order a strip of 30?"
3. **Orders with automatic fallback.** After the user says yes, the agent sends the order to **Med Shop 1**. The shop must confirm **(a) in stock** and **(b) delivery available** within **60 seconds**. If it doesn't (no answer, out of stock, or no delivery), the order moves to **Shop 2**, then **Shop 3**, and so on. The user hears every update in **Amazon Polly**'s voice.

## 2. Decisions made

| Topic | Decision | Why |
|---|---|---|
| AWS region | **Sydney `ap-southeast-2`** | Our AWS Free-plan project is locked to it; other regions are denied |
| AWS services | **S3, DynamoDB, Polly** | Tested 2026-12-17: these work. **Bedrock and Textract are blocked** on our Free plan |
| AI (main) | **Gemini**: OCR (vision), chat agent (function calling), embeddings | Free tier/credits; very good at reading handwriting |
| AI (backup) | **Ollama + Qwen** running locally | Works offline if Gemini hits rate limits during recording |
| Med shops | **Mock shop portals** that we build: a dashboard with a 60 s countdown and Accept/Reject buttons, plus an optional auto mode | Real pharmacy sites can't be automated legally or reliably |
| Interface | **Web app with voice**: browser speech-to-text, Polly text-to-speech, plus typed chat | Simple, and it looks good on video |
| Stack | **Node.js**: Express + Socket.io backend, React (Vite) frontend | Your choice |
| Deployment | **None.** Runs on `localhost` and calls real AWS + Gemini; we record a video | – |
| Cost | **$0 risk.** Free plan ($120 credits) can't charge the card; Gemini free tier | – |

> **Switching later:** if you ever upgrade the AWS plan, Bedrock can be added as a third provider. The code is built around provider switches (`LLM_PROVIDER`, `OCR_PROVIDER`, `EMBED_PROVIDER`).

## 3. Assumptions
- One demo user ("Kamla Devi, 72") plus a caregiver who uploads the prescriptions. No full login system; we use a fixed `userId`.
- 3 mock shops.
- `SHOP_TIMEOUT_SECONDS` is configurable (use 15–20 s while recording).
- Payment is out of scope: cash on delivery.

## 4. Scope

### MVP (must have for the video)
- [ ] Upload prescription → S3 → Gemini OCR + extraction → DynamoDB
- [ ] RAG: embed each medicine record; retrieve by meaning ("thyroid" → Thyronorm/Levothyroxine)
- [ ] Agent with tools: find medicine, list current medicines, place order, check order status
- [ ] Always cite doctor and date; ask for confirmation before ordering
- [ ] 3 mock shop dashboards with live requests and a 60 s countdown
- [ ] Cascade: shop 1 → 2 → 3 → "all failed, call caregiver"
- [ ] Voice in (browser speech) and voice out (Amazon Polly, voice Kajal)
- [ ] Elderly-friendly UI: huge text, a single big button, high contrast
- [ ] Provider switch Gemini ↔ Ollama (Qwen) tested once

### Stretch
- [ ] Hindi conversation (Kajal speaks Hindi too)
- [ ] Prescription older than 6 months → "please confirm with your doctor"
- [ ] Strands Agents (AWS open-source agent framework) for the agent loop, for a stronger AWS story
- [ ] Bedrock as a provider (only if the AWS plan is upgraded)

## 5. Demo video story (about 3 minutes)
1. **Hook (15 s):** an elderly person, cold weather, can't remember the medicine name.
2. **Caregiver uploads a prescription (30 s):** the file goes to S3, Gemini reads it, medicine cards appear, and the DynamoDB items are shown.
3. **Elder speaks (45 s):** "I need my thyroid tablet." The agent answers with the doctor, date and dose (in Polly's voice) and asks to confirm. The elder says "Yes."
4. **Cascade (45 s):** Shop 1 times out, Shop 2 is out of stock, Shop 3 accepts, and each step is announced.
5. **Architecture (30 s):** diagram with S3, DynamoDB, Polly and Gemini, plus the Ollama fallback.
6. **Close (15 s):** impact and roadmap (Bedrock, Mumbai region for Indian data, real pharmacy APIs).

## 6. Phases

| Phase | Name | Output | Est. time |
|---|---|---|---|
| 0 | Setup | AWS user + CLI ✅, bucket ✅, Gemini key ✅, Node installed, (optional) Ollama | – |
| 1 | Skeleton + health check | `npm run check` shows S3, DynamoDB, Polly and Gemini OK | 1–2 h |
| 2 | Database | DynamoDB tables + demo user + 3 shops | 1 h |
| 3 | Prescription ingestion | Upload image → S3 → Gemini → medicines in DynamoDB | 3 h |
| 4 | RAG retrieval | "thyroid" → the right medicine, with citation | 2 h |
| 5 | Agent (text) | Chat with tools, citations, confirmation; Ollama switch | 3–4 h |
| 6 | Shop portals + cascade | Live dashboards; timeout and fallback work | 3–4 h |
| 7 | Voice | Mic in, Polly out | 2 h |
| 8 | UI polish | Patient, caregiver and shop screens | 2–3 h |
| 9 | Demo prep | Seed data, script, recording | 2 h |

## 7. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Gemini free tier hits a rate limit (HTTP 429) while recording | Retry with backoff; keep test runs low before recording; switch `LLM_PROVIDER=ollama` (Qwen, local) |
| Gemini key exposed in the video | Never open `server/.env` on screen |
| Agent invents a dose | It may only state doses returned by `find_medicine`; the prompt forbids guessing; the UI shows the source |
| Bad handwriting | Gemini vision handles it well; demo uses clean printed samples; caregiver can edit fields before saving |
| AWS denies a service | Everything we use was tested in Sydney; the region is set in `.env` |
| Browser speech fails | Use Chrome/Edge; a typed chat box is always visible |

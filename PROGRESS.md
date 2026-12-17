# medKit — Progress

**Status:** MVP built and tested end to end (2026-12-17). Next: UI walkthrough in the browser, voice test, demo recording.

## Account facts (tested 2026-12-17)
AWS Free plan, $120 credits, project locked to **Sydney `ap-southeast-2`**.
Works: S3 ✅, DynamoDB ✅, Polly ✅. Blocked: Bedrock ❌, Textract ❌, other regions ❌.
AI runs locally on Ollama (RTX 3050 6 GB, models on `D:\ollama\models`); Gemini is a switchable backup.

## Done
- [x] AWS setup: IAM user, CLI profile, S3 bucket, DynamoDB tables for all 3 apps
- [x] Split into 3 independent apps: **medkit** (patient), **medShop** (pharmacies), **medBook** (delivery), which talk over APIs and webhooks
- [x] Prescription pipeline: S3 upload → `qwen3-vl:4b` OCR → `qwen3:4b-instruct` JSON → embeddings → DynamoDB (both samples read correctly, all fields high confidence, ~30–45 s each)
- [x] RAG: lay terms ("sugar", "BP", "heart"), latest prescription wins, older strength shown, no false matches ("cough syrup", "eye drops" → nothing). 12/12 probe queries correct
- [x] Agent: retrieves facts for every message, cites doctor and date, asks before ordering, server-side "yes" check, order status, list all medicines
- [x] Shop cascade with 60 s timeout, decline handling, auto-reply from stock
- [x] Delivery: rider assignment → picked up → on the way → delivered, each step pushed to the patient
- [x] Polly voice (English + Hindi), browser speech input
- [x] `npm run test:e2e`: order → shop 1 no delivery → shop 2 out of stock → shop 3 accepts → delivered ✅

- [x] medShop catalogue: 30 medicines with generated pack images, prices and stock; fixed shop locations; nearest shop first from the browser location
- [x] Accounts: sign up / log in (scrypt + signed tokens), profile page with required fields, QR emergency medical card (public, resettable link), 3D skeleton "Where does it hurt?" symptom log
- [x] UI walkthrough in headless Edge (sign up → profile → QR card → 3D body click → symptom → patient page): no errors

## Next
- [ ] Click through all three websites together in the browser; test voice with a microphone
- [ ] Gemini key: re-add to `medkit/server/.env` (it was lost when the file was rebuilt)
- [ ] Optional: delete the unused `qwen3:4b` thinking model (`ollama rm qwen3:4b`)
- [ ] Demo: set `SHOP_TIMEOUT_SECONDS=15`, rehearse the script in PLAN.md, record

## Session log
| Date | What got done |
|---|---|
| 2026-12-17 | Planning docs; AWS setup; found Free-plan limits (Sydney only, no Bedrock/Textract); switched to Gemini, then to local Qwen on Ollama |
| 2026-12-17 | Built everything; split into medkit / medShop / medBook; fixed slow vision (thinking off, 4k context, two-step OCR); improved RAG; switched the agent to retrieve facts for every message (the 4B model wasn't calling its search tool reliably); all tests pass |

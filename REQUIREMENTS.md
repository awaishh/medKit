# medKit — Requirements (tools, access, config)

How to set each of these up: [AWS_SETUP.md](AWS_SETUP.md).

---

## 1. Software on your Windows laptop

| Tool | Version | Why | Status |
|---|---|---|---|
| **Node.js LTS** | 22.x (20+ works) | Runs backend + frontend | Check: `node -v` |
| **Git** | latest | Version control | Check: `git --version` |
| **AWS CLI v2** | 2.x | Credentials + quick tests | ✅ installed (2.44.2) |
| **Chrome or Edge** | latest | Voice input (Web Speech API) | – |
| **Ollama** *(backup AI)* | latest | Runs Qwen locally if Gemini fails | Optional: https://ollama.com/download |
| OBS Studio *(optional)* | – | Record the video | https://obsproject.com |

---

## 2. AWS services (account: Free plan, $120 credits, **Sydney `ap-southeast-2`**)

| Service | What it does in medKit | Status (tested 2026-12-17) |
|---|---|---|
| **IAM** | User `medkit-dev` + access key for local code | ✅ done |
| **Amazon S3** | Stores prescription images | ✅ bucket `medkit-prescriptions-awaish-2026` created |
| **Amazon DynamoDB** | Users, prescriptions, medicines (+ embedding vectors), shops, orders | ✅ allowed (tables created by script in Phase 2) |
| **Amazon Polly** | The agent's voice (Kajal, neural, Indian English/Hindi) | ✅ allowed |
| Amazon Bedrock | (was planned for LLM) | ❌ "Operation not allowed" on Free plan |
| Amazon Textract | (was planned for OCR) | ❌ denied by the organization policy |
| Other regions | – | ❌ denied; always use `ap-southeast-2` |

Cost risk: **none**. The Free plan can't charge your card. Our usage is tiny anyway.

---

## 3. AI providers

### Gemini (main)
| Job | Model (env var) | Notes |
|---|---|---|
| OCR + structuring (reads the photo) | `GEMINI_CHAT_MODEL=gemini-2.5-flash` | Multimodal: image in, JSON out |
| Agent chat with tools | same | Function calling |
| Embeddings (RAG) | `GEMINI_EMBED_MODEL=gemini-embedding-001` | `outputDimensionality: 768` |

- Key from https://aistudio.google.com → **Get API key** (✅ already in `server/.env`).
- If AI Studio lists a newer "flash" model, you can put its name in `GEMINI_CHAT_MODEL`.
- Free tier has per-minute/per-day limits. That's fine for development and a video; the code retries on 429.
- npm package: `@google/genai`.

### Ollama + Qwen (backup, local, optional)
| Job | Model | Pull command | Size |
|---|---|---|---|
| Agent chat with tools | `qwen3:8b` | `ollama pull qwen3:8b` | ~5 GB |
| OCR (vision) | `qwen2.5vl:7b` | `ollama pull qwen2.5vl:7b` | ~6 GB |
| Embeddings | `nomic-embed-text` | `ollama pull nomic-embed-text` | ~0.3 GB |

- Needs about **16 GB RAM** (or a GPU with 8 GB+) to run smoothly. On a weaker laptop, use `qwen3:4b`.
- No npm package is needed; we call Ollama's local HTTP API (`http://localhost:11434`).
- ⚠️ Embeddings from Gemini and Ollama are **not compatible**. If you switch `EMBED_PROVIDER`, re-ingest the prescriptions (one command).

---

## 4. Credentials and where they live

| Item | Where it lives | In git? |
|---|---|---|
| AWS Access key ID + Secret | `C:\Users\awais\.aws\credentials` (via `aws configure --profile medkit`) | Never |
| Gemini API key | `server/.env` → `GEMINI_API_KEY` | Never (`.env` is git-ignored) |
| Bucket name, region, models | `server/.env` | Template only: `.env.example` |

🔒 Never show `server/.env`, the `.aws` folder or the AWS console's key pages in the video.

---

## 5. Environment config (`server/.env`)

Template: [.env.example](.env.example).
```ini
AWS_REGION=ap-southeast-2
AWS_PROFILE=medkit
S3_BUCKET=medkit-prescriptions-awaish-2026
DDB_TABLE_PREFIX=medkit_

LLM_PROVIDER=gemini        # gemini | ollama
OCR_PROVIDER=gemini        # gemini | ollama
EMBED_PROVIDER=gemini      # gemini | ollama  (re-ingest after changing)
EMBED_DIMENSIONS=768

GEMINI_API_KEY=...
GEMINI_CHAT_MODEL=gemini-2.5-flash
GEMINI_EMBED_MODEL=gemini-embedding-001

OLLAMA_URL=http://localhost:11434
OLLAMA_CHAT_MODEL=qwen3:8b
OLLAMA_VISION_MODEL=qwen2.5vl:7b
OLLAMA_EMBED_MODEL=nomic-embed-text

POLLY_VOICE_ID=Kajal
POLLY_ENGINE=neural
POLLY_LANGUAGE=en-IN

PORT=4000
WEB_ORIGIN=http://localhost:5173
SHOP_TIMEOUT_SECONDS=60
DEMO_USER_ID=user_kamla
```
(In the real file, comments sit on their own lines.)

Frontend `web/.env`:
```ini
VITE_API_URL=http://localhost:4000
```

---

## 6. npm packages (installed in Phase 1)

**server/**
```
express cors dotenv multer socket.io uuid
@aws-sdk/client-s3 @aws-sdk/client-dynamodb @aws-sdk/lib-dynamodb @aws-sdk/client-polly
@google/genai
nodemon (dev)
```
**web/**
```
react react-dom react-router-dom socket.io-client
```

---

## 7. Sample data
- 2 prescription images: an **old** one (Thyronorm 25 mcg) and a **latest** one (Thyronorm 50 mcg + 3 others). Templates are in IMPLEMENTATION.md Phase 3.
- 3 mock shops (seeded by script).

# Setup Guide: AWS + Gemini + Ollama

What your account actually allows, what's done, and what's left.

---

## Your AWS account (found 2026-12-17)

| Fact | Value |
|---|---|
| Plan | **Free plan**, $120 credits, about 183 days. **AWS cannot charge your card** on this plan |
| Account type | Managed by an AWS Organization (the "New Project" menu at the top right). Its rules (SCPs) deny some services |
| Allowed region | **Asia Pacific (Sydney) `ap-southeast-2`** only. Every other region is denied |
| Works | S3 ✅, DynamoDB ✅, Polly ✅ |
| Blocked | Bedrock model calls ❌ ("Operation not allowed"), Textract ❌, all non-Sydney regions ❌ |

> ⚠️ Don't click **"Activate advanced features" / upgrade plan** unless we decide to. Upgrading lets AWS charge your card.

---

## ✅ Done already

| Step | Result |
|---|---|
| IAM user `medkit-dev` with S3/DynamoDB/Polly (+Bedrock/Textract, unused) policies | ✅ |
| Access key created; keys saved outside the project | ✅ |
| AWS CLI v2 installed | ✅ |
| `aws configure --profile medkit` | ✅ `get-caller-identity` → `user/medkit-dev` |
| S3 bucket in Sydney | ✅ `medkit-prescriptions-awaish-2026` |
| Gemini API key in `server/.env` | ✅ |
| `server/.env` set to Sydney + Gemini | ✅ |

---

## Remaining steps

### Step 1: Set the CLI's default region to Sydney (30 sec)
In a terminal:
```cmd
aws configure set region ap-southeast-2 --profile medkit
```
Check:
```cmd
aws configure get region --profile medkit
```
✅ It prints `ap-southeast-2`.

### Step 2: Set the console to Sydney (10 sec)
The region dropdown at the top right should say **Asia Pacific (Sydney)**. Always use this when looking at S3/DynamoDB in the console (for example, while recording the video).

### Step 3: Check Node.js (2 min)
```cmd
node -v
npm -v
```
✅ `v20` or higher. If it isn't installed, get the **LTS** version from https://nodejs.org and reopen VS Code.

### Step 4 (optional backup): Install Ollama + Qwen (15–30 min, mostly downloading)
Only needed if you want the offline backup in case Gemini fails.
1. Download and install: https://ollama.com/download (Windows).
2. In a new terminal:
   ```cmd
   ollama pull qwen3:8b
   ollama pull nomic-embed-text
   ollama pull qwen2.5vl:7b
   ```
   On a laptop with under 16 GB of RAM, use `qwen3:4b` instead of `qwen3:8b`, and update `OLLAMA_CHAT_MODEL` in `server/.env`.
3. Test:
   ```cmd
   ollama run qwen3:8b "Say hello in one line"
   ```
✅ It answers. Ollama keeps running in the background (tray icon) on `http://localhost:11434`.

### Step 5: Nothing else on AWS
DynamoDB tables are created by our script (Phase 2). Polly needs no setup. Phase 1's `npm run check` script tests everything from code.

---

## Where things are in the console (for the video)
| Show this | Console path (region: Sydney) |
|---|---|
| Uploaded prescriptions | S3 → Buckets → `medkit-prescriptions-awaish-2026` → `users/` |
| Medicines + vectors | DynamoDB → Tables → `medkit_medicines` → Explore items |
| Orders with all shop attempts | DynamoDB → Tables → `medkit_orders` → Explore items |
| The voice | Polly → Text-to-speech → Neural → English, Indian → Kajal |

🔒 Don't show IAM → Security credentials, `server/.env` or `.aws\credentials` on screen.

---

## After the hackathon (cleanup)
1. IAM → Users → medkit-dev → Security credentials → **Deactivate + Delete** the access key.
2. S3 → empty and delete the bucket.
3. DynamoDB → delete the `medkit_*` tables.
4. AI Studio → delete the Gemini API key.

---

## Troubleshooting

| Error | Meaning / fix |
|---|---|
| `AccessDenied ... explicit deny in a service control policy` | Wrong region (must be `ap-southeast-2`) or a blocked service (Bedrock/Textract). Check `AWS_REGION` in `.env` |
| `ValidationException: Operation not allowed` (Bedrock) | Free plan. Expected; we use Gemini |
| `UnrecognizedClientException` / `InvalidSignatureException` | Bad keys. Re-run `aws configure --profile medkit` |
| `ResourceNotFoundException` (DynamoDB) | Tables not created yet (Phase 2), or wrong region |
| Gemini `429 RESOURCE_EXHAUSTED` | Free-tier rate limit. Wait a minute, or switch `LLM_PROVIDER=ollama` |
| Gemini `400 API key not valid` | Check `GEMINI_API_KEY` in `server/.env` (no spaces or quotes) |
| `ECONNREFUSED 127.0.0.1:11434` | Ollama isn't running. Start the Ollama app |
| `aws: command not found` | Restart VS Code fully after installing the CLI |

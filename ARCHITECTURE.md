# medKit — Architecture

> **Current build (2026-12-17):** the system is split into 3 independent apps, each with its own server, website and DynamoDB tables:
> - `medkit/` (server :4000, web :3000): patient voice assistant, caregiver uploads, RAG, agent, order cascade, Polly
> - `medShop/` (server :4001, web :3001): pharmacy portal. medKit POSTs `/api/requests`; the pharmacist answers; medShop calls medKit's webhook `/api/webhooks/shop-response`
> - `medBook/` (server :4002, web :3002): delivery partner. medKit POSTs `/api/jobs`; the rider advances the job; medBook calls `/api/webhooks/delivery`
>
> AI runs on local Ollama (`qwen3-vl:4b` for OCR, `qwen3:4b-instruct` for structuring and chat, `nomic-embed-text` for embeddings). The agent retrieves prescription facts for **every** message (classic RAG) instead of relying on the small model to call a search tool. The diagrams below show the original single-server design; the logic is the same, but the shop/delivery parts now live in medShop/medBook.

Mermaid diagrams render in GitHub and in the VS Code Markdown preview. Use the "Markdown Preview Mermaid Support" extension if they don't show.

## 1. High-level view

```mermaid
flowchart LR
  subgraph Browser["Browser (localhost:5173, React)"]
    P["Patient screen<br/>big mic button"]
    C["Caregiver screen<br/>upload prescriptions"]
    S1["Shop 1 dashboard"]
    S2["Shop 2 dashboard"]
    S3["Shop 3 dashboard"]
  end

  subgraph Server["Node.js server (localhost:4000)<br/>Express + Socket.io"]
    API["REST API"]
    AG["Agent<br/>(LLM + tools loop)"]
    ING["Ingestion pipeline"]
    RAG["RAG retriever<br/>(cosine similarity)"]
    ORD["Order cascade engine<br/>(60s timer per shop)"]
    WS["Socket.io hub"]
    PROV["AI provider switch<br/>gemini | ollama"]
  end

  subgraph AWS["AWS, Sydney ap-southeast-2"]
    S3B[("Amazon S3<br/>prescription files")]
    DDB[("Amazon DynamoDB<br/>users, prescriptions,<br/>medicines+vectors, shops, orders")]
    PL["Amazon Polly<br/>voice Kajal"]
  end

  GEM["Google Gemini<br/>vision OCR · chat+tools · embeddings"]
  OLL["Ollama on laptop (backup)<br/>Qwen3 · Qwen2.5-VL · nomic-embed"]

  C -- upload --> API --> ING
  ING --> S3B
  ING --> PROV
  ING --> DDB
  P -- "speech→text (Web Speech API)" --> API --> AG
  AG --> PROV
  PROV --> GEM
  PROV -. fallback .-> OLL
  AG --> RAG --> DDB
  RAG --> PROV
  AG --> ORD
  API --> PL
  ORD <--> WS
  WS <--> S1 & S2 & S3
  WS --> P
  ORD --> DDB
```

## 2. Components

| Component | Tech | Responsibility |
|---|---|---|
| **Patient screen** (`/`) | React | One huge mic button, large-font transcript, plays Polly audio, live order status |
| **Caregiver screen** (`/caregiver`) | React | Upload a prescription, view the extracted text + medicine cards, edit/approve, list prescriptions |
| **Shop dashboard** (`/shop/:shopId`) | React | Receives order requests in real time, 60 s countdown, ✅ *In stock & can deliver* / ❌ *Out of stock* / 🚫 *Can't deliver*, "auto mode" toggle |
| **REST API** | Express | `/api/prescriptions`, `/api/chat`, `/api/tts`, `/api/orders`, `/api/shops` |
| **Ingestion pipeline** | Node | S3 upload → vision OCR + structuring (one LLM call) → embeddings → DynamoDB |
| **RAG retriever** | Node | Embed the query → load the user's medicine vectors from DynamoDB → cosine similarity + "latest prescription wins" |
| **Agent** | LLM with function calling | Conversation, tool calls, citation rules, confirmation before ordering |
| **AI provider layer** | `ai/gemini.js`, `ai/ollama.js` | Same 3 functions for both: `readPrescription(image)`, `runTurn(...)`, `embed(text)`, picked by env switches |
| **Order cascade engine** | Node timers + Socket.io | Sends the request to shops by priority, waits `SHOP_TIMEOUT_SECONDS`, falls back, logs every attempt |
| **Voice** | Web Speech API (in), **Amazon Polly** (out) | `POST /api/tts` returns MP3 |

## 3. Flow A: Prescription ingestion

```mermaid
sequenceDiagram
  autonumber
  participant CG as Caregiver UI
  participant API as Server
  participant S3 as Amazon S3
  participant AI as Gemini (vision)
  participant EMB as Gemini embeddings
  participant DB as DynamoDB

  CG->>API: POST /api/prescriptions (image)
  API->>S3: PutObject users/{userId}/rx/{rxId}.jpg
  API->>AI: image + "extract rawText, doctor, date, medicines[] as JSON"
  AI-->>API: { rawText, doctorName, date, medicines[...] }
  loop each medicine
    API->>EMB: embed("Thyronorm (Levothyroxine) 50 mcg for thyroid ... Dr Sharma 2026-11-02")
    EMB-->>API: vector[768]
  end
  API->>DB: put prescription + medicines (with vectors)
  API-->>CG: show the extracted cards (editable)
```

**One call does OCR and structuring.** Gemini sees the image and directly returns JSON: the raw text (shown in the UI as "what the AI read") plus fields such as `name`, `strength`, `frequency` ("1-0-1" → "twice daily, morning and night"), `instructions`, `durationDays`, and the extras that make search work: `genericName` (Levothyroxine) and `conditionHint` ("thyroid").

## 4. Flow B: Conversation and RAG

```mermaid
sequenceDiagram
  autonumber
  participant U as Elder (voice)
  participant UI as Patient UI
  participant API as Server / Agent
  participant LLM as Gemini (function calling)
  participant RAG as Retriever
  participant DB as DynamoDB
  participant PL as Amazon Polly

  U->>UI: 🎤 "I need my thyroid medicine"
  UI->>API: POST /api/chat {text}
  API->>LLM: system + history + tools
  LLM-->>API: call find_medicine("thyroid")
  API->>RAG: search(userId, "thyroid")
  RAG->>DB: Query medicines by userId
  RAG-->>API: top matches (+ doctor, date, rxId, previousVersions)
  API->>LLM: function result
  LLM-->>API: "Latest prescription from Dr Sharma (2 Nov 2026): Thyronorm 50 mcg ... order?"
  API-->>UI: reply text (+ medicine card)
  UI->>API: POST /api/tts
  API->>PL: SynthesizeSpeech (Kajal, neural)
  PL-->>UI: mp3 🔊
```

### Retrieval ranking
1. `score = cosine(queryVec, medVec)`
2. Keep matches with `score ≥ minScore` (start at 0.35 and tune).
3. **Group by `genericName`**. In each group, keep the one from the **most recent prescription**; older ones become `previousVersions` (so the agent can say *"Earlier you had 25 mcg; the latest says 50 mcg"*).
4. Return the top 3.

**Why no vector database?** One user has 5–50 medicine records. A DynamoDB `Query` plus cosine similarity in JavaScript takes about 1 ms and costs nothing.

## 5. Flow C: Order cascade

```mermaid
sequenceDiagram
  autonumber
  participant AG as Agent
  participant OE as Order engine
  participant DB as DynamoDB
  participant SH1 as Shop 1
  participant SH2 as Shop 2
  participant SH3 as Shop 3
  participant UI as Patient UI

  AG->>OE: placeOrder(items) [user confirmed]
  OE->>DB: order status=SEARCHING
  OE->>SH1: socket "order:request" (60s)
  Note over SH1: no response...
  OE-->>UI: "Shop 1 did not respond, trying Shop 2"
  OE->>SH2: order:request
  SH2-->>OE: {inStock:false}
  OE-->>UI: "Shop 2 is out of stock, trying Shop 3"
  OE->>SH3: order:request
  SH3-->>OE: {inStock:true, canDeliver:true, etaMins:40}
  OE->>DB: status=CONFIRMED, shop=3, attempts[]
  OE-->>UI: "Confirmed by Shop 3, delivery in about 40 min" 🔊
```

```mermaid
stateDiagram-v2
  [*] --> SEARCHING
  SEARCHING --> WAITING_SHOP: send to next shop
  WAITING_SHOP --> CONFIRMED: inStock && canDeliver
  WAITING_SHOP --> SEARCHING: rejected / timeout
  SEARCHING --> FAILED: no shops left
  CONFIRMED --> [*]
  FAILED --> [*]
```
Rules: a shop counts as accepted only when **both** flags are true; late replies are ignored ("Request expired"); shops are tried by `priority`; on FAILED the agent suggests contacting the caregiver.

## 6. Agent design

**Loop:** call the LLM with the tool definitions. While it asks for a tool, run it in Node and send back the result. Then return the final text. Gemini and Ollama each have their own `runTurn`, behind one shared interface.

| Tool | Input | Returns |
|---|---|---|
| `find_medicine` | `{ query }` | Top matches: `medicineId, name, strength, dosage, frequency, instructions, doctorName, prescriptionDate, previousVersions[]` |
| `list_current_medicines` | `{}` | Medicines from the latest prescription |
| `place_order` | `{ items:[{medicineId, quantity}], userConfirmed }` | `{ orderId, status }`. Refuses if `userConfirmed !== true` |
| `get_order_status` | `{ orderId }` | Status + attempts |

**System prompt rules:** short, warm sentences (they are spoken); **never** state a name or dose that didn't come from a tool; always cite doctor + date; mention it when an older prescription had a different strength; read the order back and get an explicit yes before `place_order`; no medical advice; flag prescriptions older than 6 months; reply in the user's language.

## 7. Data model (DynamoDB, on-demand, Sydney)

| Table | Partition key | Sort key | Main attributes |
|---|---|---|---|
| `medkit_users` | `userId` | – | name, age, language, address, caregiverName, caregiverPhone |
| `medkit_prescriptions` | `userId` | `rxId` (`2026-11-02#rx_ab12`, sorts by date) | doctorName, clinic, date, s3Key, rawText, status |
| `medkit_medicines` | `userId` | `medicineId` | rxId, name, genericName, conditionHint, strength, form, dosage, frequency, instructions, durationDays, doctorName, prescriptionDate, searchText, embedding (768 numbers), embedProvider |
| `medkit_shops` | `shopId` | – | name, priority, address, etaMins, autoMode, inventory |
| `medkit_orders` | `orderId` | – | userId, items[], status, confirmedShopId, etaMins, attempts[], createdAt |

## 8. Real-time events (Socket.io)

| Event | Direction | Payload |
|---|---|---|
| `join` | client → server | `{ room: "shop:shop_1" }` / `{ room: "user:user_kamla" }` |
| `order:request` | server → shop | `{ orderId, items, patientArea, expiresAt }` |
| `order:respond` | shop → server | `{ orderId, shopId, inStock, canDeliver, etaMins }` |
| `order:expired` | server → shop | `{ orderId }` |
| `order:update` | server → user | `{ orderId, status, message, shopName? }` (spoken by the patient UI) |

## 9. Folder structure

```
hackathon-winter-aws/
├─ *.md  .env.example  .gitignore
├─ samples/                       # sample prescription images
├─ server/
│  ├─ package.json  .env
│  ├─ scripts/
│  │  ├─ check.js                 # Phase 1 health check (S3, DynamoDB, Polly, Gemini, Ollama)
│  │  ├─ create-tables.js         # Phase 2
│  │  ├─ seed.js                  # demo user + 3 shops
│  │  ├─ ingest-file.js           # ingest a local image
│  │  ├─ reembed.js               # recompute embeddings after switching EMBED_PROVIDER
│  │  └─ chat-cli.js              # terminal chat
│  └─ src/
│     ├─ index.js  config.js
│     ├─ aws/clients.js           # S3, DynamoDB, Polly clients
│     ├─ db/repo.js
│     ├─ ai/{index,gemini,ollama}.js   # provider switch
│     ├─ services/{ingest,rag,orders,tts}.js
│     ├─ agent/{agent,tools,prompt}.js
│     ├─ realtime/socket.js
│     └─ routes/{prescriptions,chat,tts,orders,shops}.js
└─ web/
   └─ src/
      ├─ main.jsx  App.jsx  api.js  socket.js
      ├─ pages/{Patient,Caregiver,Shop}.jsx
      ├─ hooks/{useSpeech,usePolly}.js
      └─ styles.css
```

## 10. Security and privacy (worth saying in the video)
- The S3 bucket is private (Block Public Access on by default) and encrypted at rest by default.
- No credentials in code: AWS keys come from the local CLI profile, and the Gemini key from the git-ignored `.env`.
- Medical safety: the agent only repeats prescription facts with citations, always confirms before ordering, and gives no medical advice.
- Production roadmap: Mumbai region (`ap-south-1`) for Indian health data, Cognito login, Bedrock for an all-AWS model, real pharmacy APIs.

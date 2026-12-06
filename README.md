# CampusMemory

A living, searchable knowledge memory for college students whose course deadlines, exam schedules, lab venues, and announcements are scattered across PDFs, lecture notes, screenshots, and WhatsApp group chats.

## Features

- **Multi-Source Ingestion (`/add`)**: Upload digital or scanned PDFs, TXT files, and screenshots (PNG/JPG/WEBP), paste lecture notes, or import exported WhatsApp chats (Android & iOS `.txt` formats) with per-page and per-message-date attribution.
- **Grounded Q&A with Clickable Citations (`/ask`)**: Retrieves relevant chunks via `gemini-embedding-2` semantic vectors + lexical boost and answers strictly from retrieved sources using `gemini-4-hydrogen`. Clicking any citation opens the exact excerpt and full chunk. Refuses with `"I don't have this information."` when evidence is insufficient.
- **Living Memory & Conflict Resolution (`/changes`)**: Extracts structured facts (deadlines, exam dates, venues, tasks) and flags conflicts when newer notes contradict older records, allowing side-by-side confirmation (`Confirm New Value` vs `Keep Existing Value`).
- **Fact Evolution Timeline (`/timeline`)**: Tracks how each campus fact was created, re-confirmed, conflicted, and resolved over time.
- **Upcoming Dashboard (`/`)**: Consolidated view of upcoming exams/deadlines, pending conflicts, and indexed sources, plus a one-click **Load Sample Data** flow.
- **Evaluation Harness (`/evaluation`)**: Runs custom test suites against both CampusMemory RAG and a Keyword-Search Baseline, reporting measured answer accuracy, citation correctness, refusal accuracy, and mean/P95 latency, with CSV export.
- **Privacy & Accessibility (`/privacy`)**: Pre-storage PII masking (emails, phone numbers, student/ID numbers), explicit upload consent gate, prompt-injection delimiters (`<untrusted_source_data>`), single-source deletion, full workspace wipe, English & Tamil UI, voice input, read-aloud, large-text mode, dark mode, and keyboard navigation.

## Architecture

```mermaid
flowchart TD
  U[Student Browser: React + TypeScript] -->|Bearer Session Token| API[Express API Server on Cloud Run]
  API -->|1. Check Consent & Rate Limit| SEC[Auth, Rate Limiter & PII Masking]
  SEC -->|Digital PDF| UNPDF[Local PDF Extractor: unpdf]
  SEC -->|WhatsApp / TXT / Paste| PARSE[WhatsApp & Chunk Parser]
  SEC -->|Image / Scanned PDF| GEM_OCR[Gemini Multimodal OCR]
  UNPDF --> MASK[PII Redactor: Emails, Phones, IDs]
  GEM_OCR --> MASK
  PARSE --> MASK
  MASK -->|Masked Chunks| CACHE{SHA-256 Embedding Cache}
  CACHE -->|Cache Miss| GEM_EMB[Gemini API: gemini-embedding-2]
  CACHE -->|Cache Hit| STORE[(Per-User Isolated Store)]
  GEM_EMB --> STORE
  MASK -->|Untrusted Data Delimiters| GEM_GEN[Gemini API: gemini-4-hydrogen]
  GEM_GEN -->|Extracted Facts & Conflicts| STORE
  U -->|Ask Question| API
  API -->|Top-K Cosine + Lexical| STORE
  STORE -->|Grounded Context| GEM_GEN
  GEM_GEN -->|Answer + Citations or Refusal| U
```

## Setup Steps

### Local Development

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Configure environment variables**:
   Set `GEMINI_API_KEY` in your environment (or AI Studio **Settings > Secrets**). Never commit secrets or expose `GEMINI_API_KEY` to the browser.
3. **Start the development server** (runs Express backend + Vite middleware on port `3000`):
   ```bash
   npm run dev
   ```
4. **Type-check and build**:
   ```bash
   npm run lint
   npm run build
   ```

### Deploy to Google Cloud Run

```bash
gcloud run deploy campusmemory \
  --source . \
  --platform managed \
  --region asia-east1 \
  --allow-unauthenticated \
  --set-env-vars GEMINI_API_KEY="YOUR_SERVER_KEY"
```

## Reproducible Demo Script

1. **Sign In**: Open the app and click **Quick Sign-In as Demo Student** (or enter your name & email).
2. **Consent & Load Sample Data**: On **Home**, click **Load Sample Data** and accept the **Data Privacy & Responsible Processing Notice**. CampusMemory ingests three fictional sources:
   - `CS301_Syllabus_Fall2026.txt` (Midterm originally Dec 18 in LH-204; contains sample email/phone/ID)
   - `CS301_StudyGroup_WhatsApp.txt` (Class Rep message moving Midterm to **Dec 23** in **Main Examination Hall E-101**)
   - `Campus_Hackathon_Notice.txt` (Hackathon deadline Dec 14, Innovation Center Auditorium)
3. **Verify Conflict Detection (`/changes`)**: Open **Changes** to see the flagged CS301 Midterm Exam Date and Venue conflicts side-by-side. Click **Confirm New Value**.
4. **Inspect Evolution (`/timeline`)**: Open **Timeline** to view the chronological audit trail from initial syllabus capture to conflict detection and user confirmation.
5. **Ask Grounded Questions (`/ask`)**:
   - Ask: *"When is the CS301 Midterm Exam and where is it held?"* -> Returns Dec 23, 2026 at Main Examination Hall E-101 with clickable citations.
   - Ask: *"What is the Wi-Fi password for the North Hostel Mess?"* -> Refuses cleanly with `"I don't have this information."`
   - Toggle **தமிழ்** in the sidebar/header and test voice input or **Read aloud**.
6. **Verify PII Masking (`/privacy`)**: Check the PII Masking Tester or source previews to verify `[EMAIL_REDACTED]`, `[PHONE_REDACTED]`, and `[ID_REDACTED]` replacements, and test single-source deletion.
7. **Run Evaluation (`/evaluation`)**: Click **Load Sample Test Suite** -> **Run All Tests** to measure real RAG vs Keyword-Search Baseline accuracy, citations, refusals, and latencies, then export CSV.

## Reliability, Cost & Scaling Decisions

- **Embedding Caching**: Every chunk and query string is SHA-256 hashed and cached in memory + `.data/embedding-cache.json` (bounded to 5,000 entries), avoiding duplicate `gemini-embedding-2` API calls on repeated queries or re-uploads.
- **Local-First PDF & Text Processing**: Digital PDFs are parsed locally with `unpdf`, and PII masking runs *before* any chunk or fact-extraction call leaves the server. Multimodal Gemini OCR is invoked only for images or scanned PDFs lacking a text layer.
- **Retry with Exponential Backoff & Jitter**: Transient `429`/`5xx`/network failures retry up to 3 times with exponential backoff (`450ms`, `900ms`, `1800ms` + jitter).
- **Guardrails & Quotas**: 8 MB max upload size (`multer`), per-user sliding-window rate limiting (`30 AI calls/min`), and strict prompt-injection delimiters (`<untrusted_source_data>`).
- **Cloud Run Scaling**: Single-container Express + Vite static bundle (`PORT` env-aware, `0.0.0.0`) scales horizontally on Cloud Run; swapping `.data/users/<id>.json` for Firestore or Cloud Storage buckets requires updating only `server/store.ts`.

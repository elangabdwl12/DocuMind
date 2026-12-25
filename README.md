# DocuMind

Ask your documents a question and see the page every answer came from.

**[Try the live demo](https://documind-elangabdwl12.vercel.app)**: pick a demo account on the sign-in page, no sign-up needed.

🇮🇩 Versi Bahasa Indonesia: [README.id.md](README.id.md)

[![CI](https://github.com/elangabdwl12/DocuMind/actions/workflows/ci.yml/badge.svg)](https://github.com/elangabdwl12/DocuMind/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6)
![React](https://img.shields.io/badge/React-19-61dafb)
![NestJS](https://img.shields.io/badge/NestJS-12-e0234e)
![Python](https://img.shields.io/badge/Python-FastAPI-3776ab)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-pgvector-336791)
![License: MIT](https://img.shields.io/badge/license-MIT-0f766e)

![Dashboard](docs/screenshots/dashboard.jpg)

DocuMind is a workspace for PDF files. Upload contracts, policies, or reports, then search them, summarize them, and ask questions in English or Indonesian. Every number in an answer opens the original page with the sentence highlighted, so you can check the AI instead of trusting it.

## Screenshots

| An answer opens the page it came from                         | Questions about every document                         |
| ------------------------------------------------------------- | ------------------------------------------------------ |
| ![Highlighted source in the PDF](docs/screenshots/source.jpg) | ![Ask page](docs/screenshots/ask.jpg)                  |
| **Search inside documents**                                   | **Dark mode**                                          |
| ![Search results](docs/screenshots/search.jpg)                | ![Dark dashboard](docs/screenshots/dashboard-dark.jpg) |

<img src="docs/screenshots/mobile-dashboard.jpg" alt="Dashboard on a phone" width="260" />

## Features

- **Upload:** several PDFs at once, by button or by dropping them on the page, with progress for each file
- **Reading:** a Python service takes the text out of each PDF together with its position
- **Reader:** the original PDF next to its text; choose a passage and it is highlighted on the page
- **Search** inside every document, by exact words and by meaning; each result opens the page with the passage highlighted
- **Questions** about one document or the whole workspace; the answer appears while it is written, and every number in it opens the passage it came from
- **Summaries** with key facts, each linked to its page, in English or Indonesian
- **Dashboard** with questions per day, the share of answers that name a source, and the most cited documents. It shows counts only, never what someone asked
- **Notifications** when a document you uploaded has been read
- **Folders, labels, and filters** that live in the page address
- **Workspaces** with invite links and three roles: Owner, Admin, Member
- English and Indonesian, light and dark mode, desktop and phone

## Architecture

```mermaid
flowchart LR
    B[Browser<br/>React] --> A[API<br/>NestJS]
    A --> D[(PostgreSQL<br/>pgvector, pg_trgm)]
    A --> F[PDF files]
    A --> P[Reader<br/>Python, FastAPI]
    A --> G[Gemini]
```

- **TypeScript owns the product:** sign-in, roles, search, answers, and all data.
- **Python does one thing it is best at:** PDF in, text with positions out. It has no database access.

## How an upload works

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as API (NestJS)
    participant S as File storage
    participant R as Reader (Python)
    B->>A: name, size, folder
    A-->>B: permission (status: uploading)
    B->>A: the PDF
    A->>S: save
    A-->>B: status: reading
    A->>R: temporary link, limits
    R->>A: download through the link
    R-->>A: passages with page and position
    A->>A: save passages, status: ready, notify
```

## How search works

```mermaid
flowchart LR
    Q[Search text] --> W[Words: PostgreSQL pg_trgm]
    Q --> G[Gemini turns it into 768 numbers]
    G --> M[Meaning: pgvector finds the closest passages]
    W --> C[Combine the two rankings]
    M --> C
    C --> R[Top 10 passages]
```

- **Words** match inside other words, because Indonesian adds prefixes: "batal" finds "dibatalkan". Matches at the start of a word come first.
- **Meaning** needs a Gemini API key, entered in Settings by an Owner or Admin. New documents are prepared in the background. Weak matches are left out: the limit was set by asking real Gemini 18 questions about the demo documents. That is a small sample, so expect to adjust it for other documents.
- **Together** they use Reciprocal Rank Fusion: only the positions in the two lists count, because their scores cannot be compared.
- **Without a key, or when Gemini fails,** word search still answers and the page says why.

## How an answer is made

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as API (NestJS)
    participant G as Gemini
    B->>A: question
    A->>A: find the closest passages in this workspace
    A->>G: numbered passages + question
    G-->>A: text with [numbers], piece by piece
    A->>A: keep only numbers that were really sent
    A-->>B: text and sources, piece by piece
    A->>A: save the question, answer, and sources
```

- **Sources are checked by code, not by the model.** A number that does not belong to a passage we sent is removed. An answer without any source says so.
- **A valid number is not proof.** It shows which passage the model pointed to, so the passage is one click away to check.
- **Short documents are sent whole** (up to 60 passages). For longer ones and for the whole workspace, the 12 closest passages are sent. A question with two parts is searched part by part, so one half cannot hide the other. The opening of each document goes along, because contracts often name the parties only there.
- **The last two questions** are sent along, so "and for part-time staff?" works.
- **Questions are private** to the person who asked. Summaries are shared with the workspace.
- **When Gemini is busy,** or has written nothing after 12 seconds, a smaller model answers. For the next two minutes that model goes first, so nobody waits for the busy one. A workspace can ask for 100 answers and summaries in 24 hours (`AI_DAILY_LIMIT`).

## How the answers are measured

`backend/src/eval` asks 56 questions about the demo documents and checks every answer against a key that was written from the documents beforehand:

| Check    | Question it answers                                                                |
| -------- | ---------------------------------------------------------------------------------- |
| found    | Did the search pass on every page that is needed?                                  |
| cited    | Does the answer cite those pages?                                                  |
| correct  | Does it name every fact in the key, or admit that the documents do not contain it? |
| grounded | Is every number in the answer found in the passages or the key?                    |
| language | Is the answer in the language of the question, without our own jargon?             |

The questions include Indonesian questions about English documents, answers that need two documents, short answers that mislead without their condition, follow-ups, and questions the documents cannot answer. The checks are plain code, so the same answer always gets the same score. They look for facts, not style: a clumsy sentence can still pass.

```bash
cd backend && npm run eval -- --model gemini-3.5-flash-lite --label baseline
```

It needs the demo workspace connected to Gemini, and stores no questions in it. Run the same command again to continue after a limit.

### Results

Measured on 23 December 2026 with `gemini-3.5-flash-lite`, the backup model:

| Run      | Passed every check | What changed before it                                                                        |
| -------- | ------------------ | --------------------------------------------------------------------------------------------- |
| Baseline | 41 of 44           |                                                                                               |
| Second   | 52 of 56           | Question parts are searched separately, the model may do simple arithmetic, 12 new questions  |
| Final    | 53 of 56           | The opening of each document goes along, the reminder about changing amounts moved to the end |

- **The 12 new questions** were written after the first fixes and never used for tuning. 11 of them passed in both runs.
- **In the final run** the search passed on every page that was needed, and all 9 questions without an answer in the documents were answered honestly.
- **Of the 3 that failed,** one is wrong (it counts one rent increase too many), one is right, and one has the right amount with an unnecessary detour. The checker did not know the numbers of their calculations.
- **Reading all 56 answers** found two more that passed with a wrong detail. The checker looks for facts in the key and cannot see everything else that is said.
- **Not measured yet:** the main model, `gemini-3.8-flash`. It was overloaded, and then the free key reached its limit.

These are single runs with small numbers, and the model does not answer the same way every time. A difference of one or two questions says little.

On a free Gemini key, [Google may use what you send](https://ai.google.dev/gemini-api/terms) to improve its products. Use sample documents only, or a paid key.

## Security

- **Access:** every query is limited to one workspace. People outside get `404`, so ids cannot be probed. The server decides; the interface only hides what would be refused.
- **Sessions:** the token is in an httpOnly, SameSite cookie. Changing a password ends every other session. Sign-in allows 5 attempts a minute for each account and address.
- **PDFs are untrusted.** Type and size are checked before the file is stored. Each file is opened in its own process with limits on time, memory, pages, and text, because a small PDF can unpack into a huge one.
- **PDF text can try to command the AI.** The model is told that documents are material, not instructions, and it has no tools to act with. Answers are shown as plain text, so a PDF cannot place links or code in them.
- **API keys** are encrypted with AES-256-GCM and tied to their workspace. They are tested before they are saved and never sent back to the browser.
- **The AI limit cannot be reset by deleting history.** Usage is counted separately, before the model is called.
- **Known gap:** rate limits are kept in memory, so with several servers each one counts on its own. Move them to Redis before scaling out. The AI limit is in the database and does not have this problem.

`npm audit` and `pip-audit` reported no known vulnerabilities on 23 December 2026.

## Design decisions

- **The reader stores nothing and trusts nothing.** It has one job: a link goes in, text comes out. It accepts only calls that carry a shared secret and downloads only from the API's address. Each PDF is opened in its own process with a time limit, so a broken file cannot take the service down.
- **Positions are fractions of the page.** The highlight is correct at any zoom level. A browser test compares the boxes from Python with where PDF.js draws the same words.
- **Interrupted work continues.** The status is in the database. If the server stops while reading, the document is picked up again the next time the list is opened.
- **Limits are checked before the file is accepted:** 10 MB and 100 pages for each PDF, 100 MB for each workspace. The size counts from the moment permission is given, so parallel uploads cannot pass the limit together.
- **No vector index, on purpose.** An HNSW index searches across all workspaces first and filters afterwards, so a small workspace could lose results. Comparing every passage of one workspace is exact, and took 84 ms with 20,000 passages in our test.
- **Members manage only what they uploaded.** Owners and Admins manage everything.
- **Deleting a folder keeps its documents.** Deleting a document removes its file and text.

## Known limits

- Scanned PDFs are recognized but not read, because there is no text inside them. They can still be opened.
- Tables are read row by row. The numbers stay with their row, but the column headings are not repeated.
- Text rotated sideways is read, but its paragraphs may be split differently.
- Files are stored on the server's disk, so run the full version on a server with a disk that stays. Only `backend/src/storage/file-storage.ts` knows where files live, so cloud storage means changing one class.

## Stack

- **Backend:** NestJS 12, Prisma 7, PostgreSQL with pgvector and pg_trgm, JWT in an httpOnly cookie
- **Reader:** Python, FastAPI, pypdfium2
- **AI:** Gemini Embedding 2 for search, Gemini 3.8 Flash for answers and summaries (3.5 Flash-Lite as the backup)
- **Frontend:** React 19, Vite, Tailwind CSS 4, TanStack Query, PDF.js, Radix UI, Recharts, GSAP, Motion, Lenis
- **Tests:** Vitest, pytest, Playwright

## Run it locally

You need Node.js 24, Python 3.12 or newer, and PostgreSQL with [pgvector](https://github.com/pgvector/pgvector) (`docker compose up -d` starts one; a free [Neon](https://neon.com) database also works, use its direct address, not the pooled one).

```bash
# 1. Reader
cd reader
python -m venv .venv
.venv/bin/pip install -r requirements-dev.txt    # Windows: .venv\Scripts\pip
cp .env.example .env                             # set READER_SECRET

# 2. Backend
cd ../backend
cp .env.example .env                             # set JWT_SECRET and the same READER_SECRET
npm install
npx prisma migrate deploy
npx tsx prisma/seed.ts                           # demo workspace

# 3. Frontend
cd ../frontend
npm install

# 4. Start all three
cd ..
node dev.mjs                                     # http://localhost:5177
```

Demo accounts (password `demo1234`): `maya@harbor.test` (Owner), `dewi@harbor.test` (Admin), `raka@harbor.test` and `noah@harbor.test` (Member).

The demo PDFs are fictional. `reader/scripts/build_demo.py` creates them from the text files next to it.

## Tests

```bash
cd backend && npm test
cd frontend && npm test
cd reader && .venv/bin/pytest                    # Windows: .venv\Scripts\pytest
cd e2e && npm install && npx playwright test     # starts its own servers, database, and a fake Gemini
cd e2e && npm run test:demo                      # the online demo, served the way Vercel does it
```

Current suite: 161 backend, 59 frontend, and 23 reader unit tests, plus 18 end-to-end tests that click through the real app (4 of them on the online demo).

## The online demo

`DEMO_MODE=true` turns DocuMind into a public demo that needs no file storage and no Python service. The repository root is one Vercel project: static frontend, and the NestJS app as one function under `/api`.

- **Uploads are off,** so visitors cannot send private files to Google. The sample PDFs are part of the code.
- **Nothing shared can be changed.** Accounts, documents, folders, and settings are locked on the server.
- **Questions are answered by the real AI,** 10 a day for each visitor and 100 for everyone. Visitors share the demo accounts but see only their own questions, which are deleted after a day.
- **Sample questions have saved answers,** so the demo still works when the free AI limit is used up.
- **Europe:** Google requires a paid key for visitors from the EEA, Switzerland, and the UK. Without one, they get the sample answers only.

| Variable           | Value                                                                |
| ------------------ | -------------------------------------------------------------------- |
| `DATABASE_URL`     | A database of its own, never one with real documents. Pooled address |
| `JWT_SECRET`       | At least 32 random characters                                        |
| `ENCRYPTION_KEY`   | 64 hexadecimal characters                                            |
| `NODE_ENV`         | `production`                                                         |
| `DEMO_MODE`        | `true`                                                               |
| `DEMO_GEMINI_KEY`  | The Gemini key that visitors use                                     |
| `DEMO_GEMINI_PAID` | `true` only for a paid key                                           |

## License

[MIT](LICENSE)

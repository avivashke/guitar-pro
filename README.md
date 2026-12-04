# Guitar Pro

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Cloudflare%20Workers-F38020?style=flat-square&logo=cloudflare&logoColor=white)](https://guitar-pro.avivashke95.workers.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![Hono](https://img.shields.io/badge/Hono-Edge%20API-E36002?style=flat-square&logo=hono&logoColor=white)](https://hono.dev/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green?style=flat-square)](./LICENSE)

An interactive full-stack guitar learning web app deployed on **Cloudflare Workers + D1**. Import songs from PDF, DOCX, TXT, Markdown, ChordPro, or photos/screenshots via in-browser OCR; inspect interactive chord voicings and music theory; transpose or apply capo settings; and practice with a synchronized play-along chord timeline.

**Live App:** [guitar-pro.avivashke95.workers.dev](https://guitar-pro.avivashke95.workers.dev)

---

## Key Features

- **Resilient Chord-Sheet Importer (`src/client/import.ts`)**
  - **PDF geometry reconstruction:** Groups `pdf.js` text items by baseline, restores original horizontal column spacing, and reads two-column layouts column-by-column.
  - **Multi-page cleanup:** Automatically removes repeating running headers/footers and page numbers while preserving repeated song sections such as choruses.
  - **Chord-row folding & normalization:** Converts chord-over-lyric rows into inline ChordPro markup, distinguishes chord rows from tablature staves, normalizes enharmonic & jazz symbols (`CΔ7` → `Cmaj7`, `Bø7` → `Bm7b5`, `A7(♭9)` → `A7b9`), and snaps chords to syllable boundaries so chords never split a word.
- **Lazy In-Browser OCR (`src/client/ocr.ts`)**
  - Processes scanned PDFs and chord-sheet images (`PNG`, `JPG`, `WEBP`) client-side: deskews, upscales, greyscales, contrast-stretches, binarizes, and runs `tesseract.js` (loaded lazily on demand) before feeding directly into the same chord normalizer and OCR repair pipeline.
- **Built-In Jazz Repertoire (`src/client/jazz.ts`)**
  - Ships with 43 curated lead-sheet charts (17 Bossa Nova / Samba classics, 17 Great American Songbook standards, and 9 Bebop / Blues heads) ready for transposition, capo calculation, voicing inspection, and play-along practice.
- **OneNote Import Without Microsoft Sign-In (`src/shared/onenote-export.ts`)**
  - Reads OneNote's own **File → Export** output (HTML or PDF) straight from disk: no token, no Azure app, no signed-in browser, so personal Microsoft accounts work.
  - Rebuilds the page structurally — block elements are lines, `br` breaks, leading spaces survive so chords stay above their syllable, tables and links are kept as text — then runs the normal chord pipeline (`F#m7`, `Bb`, `C/G`, `N.C.`). Bunched chord rows typed without padding are spread over the words instead of piling up at the start.
  - One song per page, keyed by notebook + page title: re-importing updates the existing song. A `.one` file is refused with export instructions. See [docs/onenote-export.md](docs/onenote-export.md).
- **Edge Persistence & Guest/Authenticated Libraries**
  - Backed by **Cloudflare D1** (`DB` binding) with parameterized queries and idempotent SQL migrations (`migrations/`).
  - No account is needed: every visitor gets a signed `HttpOnly` cookie (`gp_guest`) and their songs, folders and edits are written to Cloudflare D1 under that identity, so they survive reloads and redeploys. OAuth sign-in stays optional.
  - The cookie's signing key is stable by construction: `GUEST_COOKIE_SECRET` when configured, otherwise a key minted once and stored in the D1 `app_settings` table — a per-isolate key would silently hand the same browser an empty library.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, TypeScript 5.9, Vite 8 |
| Edge API & Hosting | Hono on Cloudflare Workers + Workers Static Assets |
| Database | Cloudflare D1 (SQLite at the edge) |
| Document & OCR Engine | `pdfjs-dist`, `mammoth`, `tesseract.js`, `chordsheetjs` |
| Testing & CI/CD | Bun Test + Miniflare (local D1), GitHub Actions auto-deploy |

---

## Project Structure

```text
├── migrations/                  # Cloudflare D1 SQL schema migrations
├── scripts/                     # Build & pdf.js worker patch scripts, onenote-import.ts CLI
├── src/
│   ├── client/
│   │   ├── main.tsx             # React UI & interactive chord sheet views
│   │   ├── import.ts            # PDF/DOCX/ChordPro geometry & normalization parser
│   │   ├── onenote-import.ts    # OneNote export pages → songs (shared by UI & CLI)
│   │   ├── ocr.ts               # Canvas preprocessing & lazy Tesseract.js OCR
│   │   └── jazz.ts              # 43 built-in jazz & bossa nova lead sheets
│   ├── worker/
│   │   ├── index.ts             # Cloudflare Worker entrypoint
│   │   ├── app.ts               # Hono API routes & authorization
│   │   ├── auth.ts              # Session & guest cookie handling
│   │   └── db.ts                # D1 query layer & row mappers
│   ├── shared/
│   │   ├── onenote-export.ts    # DOM-free OneNote HTML export parser & .one detection
│   │   └── types.ts             # Shared client/worker TypeScript contracts
├── tests/                       # Integration tests against local Miniflare D1
├── docs/deploy.md               # Step-by-step Cloudflare deployment guide
└── wrangler.deploy.jsonc        # Production Cloudflare Workers + D1 config
```

---

## Local Development

```bash
bun install
cp .env.example .env             # optional — runs in guest mode out of the box
bun run dev                      # Vite + local Cloudflare Worker & D1
```

Any machine can run it: the project has no absolute paths and every script is Node/Bun
(`.mjs`/`.ts`), so a Windows laptop works the same way as a Mac. On a fresh computer
install [Git](https://git-scm.com/downloads) and [Bun](https://bun.sh), then:

```bash
git clone https://github.com/avivashke/guitar-pro.git
# or, with an SSH key on that machine: git clone git@github.com:avivashke/guitar-pro.git
cd guitar-pro
bun install
bun run dev
```

In PowerShell/cmd use `copy .env.example .env` instead of `cp`. The local D1 database
lives in `.wrangler/state` (git-ignored), so a new checkout starts with an empty local
library; importing the same files again rebuilds it, and the deployed site is shared.

`bun run dev` binds to `127.0.0.1`, so Windows shows no firewall prompt; pass
`-- --host 0.0.0.0` when you want to open the site from a phone on the same network.
The four commands above run on Ubuntu, macOS and Windows for every push
([`.github/workflows/portability.yml`](.github/workflows/portability.yml)), so a clean
clone is checked by CI instead of assumed.

### Quality Checks & Tests

```bash
bun run typecheck                # Type-check client and worker bundles
bun test                         # Run unit & Miniflare D1 integration tests
bun run build                    # Production build
```

---

## Deployment (Cloudflare Workers + D1)

See [`docs/deploy.md`](docs/deploy.md) for the complete deployment walkthrough. Production deploys automatically on push to `main` via `.github/workflows/deploy-cloudflare.yml` (typecheck → tests → build → D1 migrations → `wrangler deploy` → live health check).

```bash
bun run db:migrate               # Apply remote D1 migrations
bun run deploy:cf                # Build & deploy to Cloudflare Workers
```

Live health verification endpoints:
- `GET /api/health`
- `GET /api/session`
- `GET /api/search?q=let+it+be`

---

## License

This project is licensed under the [MIT License](./LICENSE).

# Guitar Pro

Learn a song from a document or the web: import PDF/DOCX/TXT/MD, search and
import chord sheets, click any chord for fingering/voicings/theory, and practise
with a generated play-along chord timeline.

Uploads are normalised before they become a song (`src/client/import.ts`). The
scanner is built to survive whatever shape a chord sheet arrives in:

- **PDF geometry** — pdf.js items are regrouped into lines by baseline, the
gap between items restores the original columns, and a page laid out in two
columns is read column by column instead of line by line.
- **Multi-page documents** — running headers and footers (title/artist lines,
URLs, `Song:`/`Artist:`) are dropped once they repeat across pages, while a
chorus that repeats in the middle of pages is kept; `Page 3 of 12` and bare page
numbers are removed.
- **Chord rows** — a row of chords above a lyric line is folded into inline
ChordPro chords. Dot leaders (`G . . . D`), repeat slashes (`G///`), bar lines,
`x2`/`(4x)` markers and tablature staves are all understood, so a chord row is
recognised and a tab staff is not.
- **Chord spelling** — `C-7`/`Cmin7` → `Cm7`, `CΔ7` → `Cmaj7`, `Bø7` → `Bm7b5`,
`C°7` → `Cdim7`, `A7(♭9)` → `A7b9`, `C(add9)` → `Cadd9`, and `♯`/`♭` become
`#`/`b` before anything else happens.
- **Inline notations** — `(G)Mama` and a `(G)   (D)` row above the lyric both
become positioned chords; `[ch]`/`[tab]` markup and section labels
(`Verse 1`, `[Chorus]`, `A1`) are converted to styled headings.

Chords are rendered above the exact character they belong to: `ChordSheet` splits
a line into segments and draws each chord over the first character of its lyric
text, so a chord can never land in the middle of a word (a chord column that falls
inside a word is snapped back to the start of that word). The upload preview uses
the same component, so both views render identically.

Documents without a text layer are read with **OCR in the browser**
(`src/client/ocr.ts`). A photo or screenshot of a chord sheet (PNG/JPG/WEBP), and a
PDF whose pages are only images, are rendered to a canvas, straightened (the skew
angle is measured from the ink rows), upscaled, greyscaled, contrast-stretched and
binarised, and then recognised by tesseract.js — loaded lazily, so a normal text
PDF or TXT never downloads the engine. The recognised words are composed into the
same line/column shape pdf.js yields, so chord detection, chord repair (a `7` read
as `y`, `Bbmgj7` for `Bbmaj7`), row recovery and syllable anchoring all run
unchanged. OCR needs a network connection for the recognition engine and English
traineddata (both fetched on first use).

Supported uploads are exactly what the file picker offers: PDF, DOCX, TXT, MD,
HTML, ChordPro, PNG, JPG/JPEG and WEBP (`.chordpro`, `.cho`, `.crd`, `.pro`). Any other file shows a
Hebrew message instead of a broken sheet, and legacy `.doc` asks for a `.docx`
save.

It also ships a built-in jazz repertoire (`src/client/jazz.ts`) — 43 lead-sheet
charts with changes only, no lyrics: 17 bossa nova/samba pieces (Jobim, Marcos
Valle, Bonfá, Menescal, Baden Powell), 17 American songbook standards and 9
bebop/blues heads. Open one from the **jazz** tab, transpose or capo it, tap any
chord for its diagram and theory, and run the play-along.

- React + Vite single-page app served by a Hono Cloudflare Worker.
- D1 database (binding `DB`) for the saved song library.
- Sign in with Freebuff for per-user libraries (optional). Without an auth
  provider the app runs in **guest mode**: each browser gets its own library,
  keyed by an HttpOnly `gp_guest` cookie, so saving/importing still works.

## Live site

| | |
| --- | --- |
| URL | **https://guitar-pro.avivashke95.workers.dev** |
| Worker | `guitar-pro` (account `avivashke95@gmail.com`) |
| Database | D1 `guitar-pro`, region WEUR, binding `DB` |
| Auth | none configured → guest mode (per-browser library) |

This is the deployment in the owner's own Cloudflare account. A Freebuff
`*.freebuff.site` deployment is a separate **preview** of the client and is
**not** the live site; do not treat its URL as production. Both are refreshed
with the latest build, but only the `workers.dev` URL is the product.

Every push to `main` deploys automatically through
`.github/workflows/deploy-cloudflare.yml` (typecheck → tests → build → D1
migrations → `wrangler deploy` → live health check). It needs the repository
secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`; see
[docs/deploy.md](docs/deploy.md#7-automatic-deploy-on-push-github-actions).

Smoke checks against production:

```sh
curl -s https://guitar-pro.avivashke95.workers.dev/api/health         # {"ok":true}
curl -s 'https://guitar-pro.avivashke95.workers.dev/api/search?q=let+it+be'
curl -s https://guitar-pro.avivashke95.workers.dev/api/session       # mode: "guest"
```

## Deploy to your own Cloudflare account

See **[docs/deploy.md](docs/deploy.md)** for the full walkthrough: create the D1
database, apply `migrations/`, set variables/secrets, build, and deploy with
`bun run deploy:cf` or the GitHub Actions workflow
(`.github/workflows/deploy-cloudflare.yml`).

The direct-deploy config is `wrangler.deploy.jsonc`; `wrangler.jsonc` is only for
local dev and the Vite build.

## Start and check

```sh
bun install
bun run dev
bun test
bun run typecheck
bun run build
```

Open the URL printed by Vite. The server binds to `0.0.0.0` for Cloud previews
and runs the Worker with a local D1 database. With no auth configuration on a
loopback origin, one clearly labelled local preview identity is used. This
fallback never applies on a hosted origin or to incomplete sign-in config.

## Make it yours

- `src/client/main.tsx` — the React interface and interactions.
- `src/client/style.css` — colors, typography and spacing.
- `src/worker/app.ts` — the private API and authorization.
- `src/worker/auth.ts` — Sign in with Freebuff and local preview identity.
- `src/worker/db.ts` — the D1 schema and row mapping.
- `src/shared/types.ts` — API types shared by browser and server.

Notes are capped at 1000 characters; the workspace lists the newest 100. All
queries bind parameters and scope ownership by the authenticated user's `sub`.
Build on this example instead of introducing another database or auth service.
Add pagination when your product needs longer lists. Schema initialization is
idempotent; append migrations deliberately as the app grows.

## Publish with Freebuff

When the user requests publishing, use the Publish button, or Sites tools:

1. Create/inspect the site and target preview first.
2. Enable Sign in with Freebuff using `sites_enable_auth`. For local login
   testing, supply the dev server's loopback origin and use only the returned
   development configuration locally. Never invent or reuse a client ID.
3. Provision Sites database storage as `DB` using `sites_add_storage`.
4. Build and deploy with `sites_deploy` and `deploy.json`. Sites injects the
   reserved `FREEBUFF_CLIENT_ID`, `FREEBUFF_ISSUER` and `APP_ORIGIN` bindings.
   No application secret or separate cloud account is needed.

Read `node_modules/@freebuff/auth/AGENTS.md` before changing sign-in. The SDK
wraps requests before API/static fallbacks and forwards refreshed session
cookies. Never derive the canonical origin from a request Host. Private routes
authenticate every request, key records by `sub`, reject foreign-origin
mutations and return private/no-store responses. Missing setup is an error,
never anonymous access to hosted data.

For uploaded files, add Sites' `FILES` storage when needed; this starter has
no file feature and does not provision a bucket. For live collaboration, use
Sites' managed realtime tools instead of adding a separate backend. For SSR
requirements, adapt the same project with Sites' supported Next/OpenNext path
rather than asking the user to select another template.

## Verify before publishing

`bun test` uses a real local D1 database through Miniflare to verify CRUD,
two-user isolation, signed-out refusals, origin checks and validation. Test
identities are injected into the app factory only; the shipped Worker always
uses the SDK. Also test the built Worker in workerd with its assets/bindings.
After provisioning, verify actual Freebuff sign-in, callback, refresh and
sign-out in a browser, plus two real accounts' isolation. Unit identities and
a successful redirect do not prove the hosted login flow works. Publishing
and real-account checks require the owner's authorization and setup.

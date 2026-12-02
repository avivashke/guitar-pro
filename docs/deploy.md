# Deploying Guitar Pro directly to your own Cloudflare account

## Current live deployment

| | |
| --- | --- |
| URL | https://guitar-pro.avivashke95.workers.dev |
| Worker | `guitar-pro` |
| D1 | `guitar-pro`, `9630852d-8f05-4abc-a9ec-8cd4668b89be`, region WEUR, binding `DB` |
| Sign-in | not configured — the app runs in guest mode |

This is the production site, in the owner's Cloudflare account. The Freebuff
Sites deployment (`*.freebuff.site`) is an older preview of the same client and
is **not** the live site.

Without `FREEBUFF_CLIENT_ID`/`APP_ORIGIN` the Worker serves every API route in
**guest mode**: `/api/session` returns `mode: "guest"`, and `/api/songs*` works
against D1 with one owner per browser, identified by an HttpOnly `gp_guest`
cookie. Saving, editing and deleting therefore work with no sign-in; the library
just does not follow you to another browser. Cross-origin writes are still
refused.

This project is a Cloudflare Worker (Hono API) that serves a Vite/React SPA from
Workers Assets, with a D1 database bound as `DB`. You do **not** need Freebuff
Sites to run it — you can deploy it to your own Cloudflare account with Wrangler.

Two configs exist on purpose:

| File | Used by | Purpose |
| --- | --- | --- |
| `wrangler.jsonc` | `@cloudflare/vite-plugin` (dev + `bun run build`) | Builds `src/worker/index.ts` into `dist/web_app/index.js` and renders the SPA into `dist/client`. |
| `wrangler.deploy.jsonc` | `wrangler deploy` (direct deploy) | Consumes the build output (`dist/`), attaches `DB` + `ASSETS`, applies `migrations/`. |

The build is unchanged; the direct-deploy config only points at the already-built
artifacts and is marked `no_bundle: true`.

## Prerequisites

- Node 20+ and Bun, or just Bun.
- A Cloudflare account.
- `wrangler` (installed locally as a dev dependency; run it with `bunx wrangler`
  or `npx wrangler`).

## 1. Log in to Cloudflare

```sh
bunx wrangler login
```

For CI, instead create an API token with **Workers Scripts: Edit** and
**D1: Edit** permissions, and export:

```sh
export CLOUDFLARE_API_TOKEN=...      # never commit this
export CLOUDFLARE_ACCOUNT_ID=...
```

## 2. Create the D1 database

```sh
bunx wrangler d1 create guitar-pro
```

Copy the printed `database_id` (a UUID) into `wrangler.deploy.jsonc`:

```jsonc
"d1_databases": [
  {
    "binding": "DB",
    "database_name": "guitar-pro",
    "database_id": "<paste-the-id-here>",
    "migrations_dir": "./migrations"
  }
]
```

The id is not a secret, but it is account-specific, so it lives only in this file.

## 3. Apply migrations

The schema lives in `migrations/0001_init.sql`. Apply it to the remote database:

```sh
bunx wrangler d1 migrations apply DB --remote --config wrangler.deploy.jsonc
```

`wrangler` records applied migrations in a `d1_migrations` table, so re-running is
safe. The Worker also calls an idempotent `ensureSchema()` on first write, so a
clean deploy still works even if you forget this step — but running the migration
first is the recommended, documented path.

To try the schema against a local SQLite first:

```sh
bunx wrangler d1 migrations apply DB --local --config wrangler.deploy.jsonc
```

## 4. Build and deploy

```sh
bun run build            # produces dist/web_app/index.js and dist/client
bun run deploy:dry-run   # optional: validates the upload without an account
bun run deploy:cf        # build + real deploy
```

`bun run deploy:cf` runs `wrangler deploy --config wrangler.deploy.jsonc`. On
success Wrangler prints the Worker URL, typically
`https://guitar-pro.<your-subdomain>.workers.dev`.

Verify:

```sh
curl -s https://guitar-pro.<your-subdomain>.workers.dev/api/health
# {"ok":true}
```

## 5. Optional: Freebuff sign-in

The library (saving/listing songs) uses Sign in with Freebuff. It needs an OIDC
client whose allowed callback is `<APP_ORIGIN>/auth/freebuff/callback`. Set the
following as Worker **variables/secrets** (names from `.env.example`):

| Name | Kind | Example |
| --- | --- | --- |
| `FREEBUFF_CLIENT_ID` | secret | the OIDC client id |
| `FREEBUFF_ISSUER` | var | `https://freebuff.com/oidc` |
| `APP_ORIGIN` | var | `https://guitar-pro.<subdomain>.workers.dev` |

```sh
bunx wrangler secret put FREEBUFF_CLIENT_ID --config wrangler.deploy.jsonc
bunx wrangler secret put FREEBUFF_ISSUER   --config wrangler.deploy.jsonc
bunx wrangler secret put APP_ORIGIN        --config wrangler.deploy.jsonc
```

If you do **not** set these, the app still runs everything: web search, document
import (PDF/DOCX/TXT/MD), chord sheets, the chord modal, play-along, and the
saved-song library — the library is per browser (guest mode) instead of per
account, and the header shows a "Guest mode" badge.

`APP_ORIGIN` must be the exact canonical origin; it is never derived from the
request `Host` header.

## 6. Custom domain

In the Cloudflare dashboard: **Workers & Pages → guitar-pro → Settings → Domains
& Routes → Add custom domain**, or add to `wrangler.deploy.jsonc`:

```jsonc
"routes": [{ "pattern": "guitar.example.com", "custom_domain": true }]
```

Then set `APP_ORIGIN` to the custom domain and re-deploy.

## 7. Automatic deploy on push (GitHub Actions)

`.github/workflows/deploy-cloudflare.yml` runs on **every push to `main`** (and can
still be started by hand from the Actions tab). It installs dependencies, runs
`typecheck` and the tests, builds, applies D1 migrations, deploys the Worker and
then checks `https://guitar-pro.avivashke95.workers.dev/api/health`. A failing
check stops the run before it reports success.

Add these two repository secrets once (Settings → Secrets and variables →
Actions → New repository secret):

| Secret | Value |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | API token with **Workers Scripts: Edit** and **D1: Edit** |
| `CLOUDFLARE_ACCOUNT_ID` | `336d17d353652ba6ddab4320d52b35dc` |

Create the token at Cloudflare dashboard → My Profile → API Tokens → *Create
Token* → template “Edit Cloudflare Workers”, then add **D1: Edit**. The token is
only ever stored as a GitHub secret; it never belongs in the repository or in
chat.

Until those secrets exist the workflow fails immediately with
`Missing repository secret(s): …` — nothing is deployed, so a push cannot break
the live site silently.

`wrangler.deploy.jsonc` already carries the real `database_id`, so no other setup
is needed.

## Layout reference

```
wrangler.jsonc          # vite plugin / local dev
wrangler.deploy.jsonc   # direct Cloudflare deploy
migrations/0001_init.sql
dist/web_app/index.js   # built Worker (no_bundle entry)
dist/client/            # built SPA assets
```

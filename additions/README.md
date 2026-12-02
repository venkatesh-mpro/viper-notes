# Viper Notes — Sveltia CMS Additions

The login service behind `/admin`: username/password sign-in, roles, entry locks and comments.
It runs as a Cloudflare Worker with a Durable Object (SQLite) holding users and comments.
All code comes from the [`@sveltia/cms-additions`](https://github.com/sveltia/sveltia-cms-additions)
npm package; this folder is configuration only.

- Worker URL: https://sveltia-cms-additions.viper-notes-additions.workers.dev
- Secrets: `ADMIN_SECRET` lives in Cloudflare's secret store, synced from the repo-root `.env`
  (`ADDITIONS_ADMIN_SECRET`). `.env` is gitignored and never reaches Vercel.

## Commands (run inside `additions/`)

| Task | Command |
|------|---------|
| Install | `npm install` |
| Sign in to Cloudflare | `npm run login` |
| Deploy / redeploy | `npm run deploy` |
| Set or rotate the admin secret (from `.env`) | `npm run secret` |
| Update Additions | Bump `@sveltia/cms-additions` in `package.json`, `npm install`, `npm run deploy` |

Don't change `wrangler.jsonc` unless an Additions release note says so.

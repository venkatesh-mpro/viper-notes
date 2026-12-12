# Viper Notes

A public, community-built guide to **system design interviews**: one page per topic, with every
question shown as a card that opens on the short **Interview Reference** answer and switches to a
**Deep Dive**.

**Read it:** https://viper-notes.vercel.app

| | |
|---|---|
| Write or edit notes (Editors) | [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md) |
| Operate the site (Owner) | [docs/RUNBOOK.md](docs/RUNBOOK.md) |
| Product scope and decisions | [SCOPE.md](SCOPE.md) |

## How it's built

- **[Quartz v5](https://quartz.jzhao.xyz)** turns the Markdown in `content/` into the static site
  (wikilinks, backlinks, graph, search, Mermaid).
- **Vercel** builds and hosts it on every push to `main` (see `vercel.json`).
- **[Sveltia CMS](https://sveltiacms.app)** at `/admin` (`static-root/admin/`) is the editor. Every save
  becomes a pull request.
- **Sveltia CMS Additions** on Cloudflare Workers (`additions/`) provides username/password sign-in,
  roles, entry locks and comments.
- **Question cards**, the topic map and the floating **reading bar** (progress, time left and the
  page-wide Interview Reference / Deep Dive switch) come from a local Quartz plugin
  (`plugins/qa-cards/`). The **System Design index** is written at deploy time by
  `scripts/topic-index.mjs`; each question links to its card.
- The **glass theme** (light and dark) is plain CSS in `quartz/styles/custom.scss`.
- The CMS's GitHub calls go through a Vercel function (`api/github.js`).
- Nothing reaches `main` without the Owner's approval (GitHub ruleset + `CODEOWNERS`).

## Local development

```bash
npm ci
npx quartz build --serve              # http://localhost:8080
node scripts/lint-notes.mjs           # advisory content lint
node scripts/topic-index.mjs          # preview the System Design index (dry run)
node --test "scripts/test/*.test.mjs" # unit tests
```

Requires Node.js 22.22 or later. Built on [Quartz](https://github.com/jackyzha0/quartz) (MIT).

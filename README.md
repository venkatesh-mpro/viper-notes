# Viper Notes

A public, community-built **interview preparation and engineering wiki**: an Obsidian-style knowledge
graph of short, interview-focused notes.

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
- Nothing reaches `main` without the Owner's approval (GitHub ruleset + `CODEOWNERS`).

## Local development

```bash
npm ci
npx quartz build --serve              # http://localhost:8080
node scripts/lint-notes.mjs           # advisory content lint
```

Requires Node.js 22.22 or later. Built on [Quartz](https://github.com/jackyzha0/quartz) (MIT).

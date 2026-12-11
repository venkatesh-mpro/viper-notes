# Owner Runbook — Viper Notes

Operational procedures for the Owner (`@venkatesh-mpro`). The *why* behind each rule is in
[SCOPE.md](../SCOPE.md). Editors use [CONTRIBUTING.md](CONTRIBUTING.md).

## Quick reference

| What | Where |
|------|-------|
| Public site | https://viper-notes.vercel.app |
| Editor (CMS) | https://viper-notes.vercel.app/admin |
| Repo | https://github.com/venkatesh-mpro/viper-notes |
| Login service (Additions Worker) | https://sveltia-cms-additions.viper-notes-additions.workers.dev |
| Hosting | Vercel project `viper-notes` |
| Local secrets | `.env` in the repo root (gitignored) plus a copy in your password manager |

## 1. Accounts (Editors)

All in **/admin → Administration → Users** (sign in as admin).

| Task | Steps |
|------|-------|
| Add an Editor | **Add User** → username (lowercase, can't be changed), name, optional email, role **editor**. Copy the temporary password shown once and send it privately. |
| Reset a password | Row menu → **Reset Password**. This signs them out everywhere and shows a new temporary password. |
| Remove access | Row menu → **Disable User** (reversible) or **Delete User** (permanent; their comments stay). Their open PRs remain for you to merge or close. |
| Compromised account | **Disable User** → close their open PRs on GitHub. Nothing reaches `main` without your approval. |

Don't create other admins, and don't use the `viewer` role (the site is public).

## 2. Reviewing and publishing

1. GitHub notifies you when the CMS opens a PR (branch `cms/<collection>/<slug>`).
   Notes marked **In Review** carry the label `sveltia-cms/pending_review`.
2. On the PR:
   - **Files changed**: read the diff.
   - **Vercel check → Details**: open the preview. It's protected, so only you can see it.
   - **Checks → Content lint**: advisory warnings about template, front matter or media.
3. Decide:
   - **Changes needed**: comment in the CMS (Editors can't see GitHub) and move the entry back to Draft.
   - **Approve**: **Review changes → Approve** → **Squash and merge**. It's live in about a minute.
   - **Reject**: **Close pull request**. The branch is deleted.

Publishing in the CMS is turned off on purpose (`publish: false`). Always merge on GitHub.

## 3. Content changes only the Owner makes

Push directly to `main` (you're on the ruleset bypass list), or use a branch and PR if you want a preview first.

| Task | How |
|------|-----|
| Delete a note | GitHub: open the file → **⋯ → Delete file** → commit. Or locally: `git rm content/<folder>/<note>.md`, then commit and push. Search for `[[note-name` and fix any links to it. |
| Rename or move a note | `git mv old.md new.md`, then add the old name under `aliases:` in the note's front matter so old links and URLs redirect. |
| Edit a hub or the home page | Edit `content/<folder>/index.md` or `content/index.md`. These are hidden from the CMS. |
| Add a domain | 1) Create `content/NN-Domain-Name/index.md` (hub). 2) Copy a collection block in `static-root/admin/config.yml`, then change `name`, `label`, `folder` and `preview_path`. 3) Link the hub from `content/index.md`. |

## 3a. Credits

The Vercel build runs `scripts/credits.mjs` first. It reads Git history and appends a **Credits** callout
to every note: "Created by" the author of the commit that added the note, and "Edited by" everyone
else who authored or co-authored a change. Bots and AI assistants are excluded. Nothing is committed back.

| Task | How |
|------|-----|
| Preview credits locally | `node scripts/credits.mjs` (dry run, changes nothing) |
| Credit someone else, e.g. the original author of an imported note | Add `credits: [Original Author, Another Person]` to the note's front matter. The first name is "Created by". |
| An Editor's name is wrong | They fix their display name in **/admin → Settings → Account**. It applies to future changes. |
| Merging a PR | Keep the `Co-authored-by:` lines GitHub adds to the squash commit message. They're how Editors get credited. |

## 4. Bulk import (Gemini or other AI)

1. Ask the AI for notes that follow the template exactly. You can use this prompt:

   > Write an interview-prep note on **<topic>** as a Markdown file. Start with YAML front matter:
   > `title`, `tags` (first tag `<domain-slug>`), `aliases: []`, `date: YYYY-MM-DD`. Then exactly these
   > sections as `##` headings, in order: TL;DR (2–4 lines), Trade-offs (table: Option | Pros | Cons |
   > When to use), Diagram (one ```mermaid flowchart), Bottlenecks (bullets), Curveball Q&A (bold
   > **Q:**/**A:** pairs), Related (wikilinks like `[[consistent-hashing|Consistent Hashing]]`).
   > Filename: kebab-case of the title. Be accurate and concise.

2. Save the files into the right `content/NN-.../` folders, then:

   ```bash
   git checkout -b bulk/<yyyy-mm-dd>-<topic>
   node scripts/lint-notes.mjs          # fix any warnings
   npx quartz build --serve             # optional local preview at http://localhost:8080
   git add content
   git commit -m "content: add <n> notes on <topic>"
   git push -u origin HEAD
   ```

3. Open the PR from the link `git push` prints. Wait for the Vercel check to pass, check the preview,
   then merge. GitHub doesn't let you approve your own PR, so use the admin bypass option
   ("Merge without waiting for requirements").

Batch many notes into one PR to keep Vercel builds low.

## 5. Login service (Sveltia CMS Additions)

Lives in `additions/`. Run commands inside that folder.

| Task | Command |
|------|---------|
| First time on a new machine | `npm install` then `npm run login` |
| Redeploy | `npm run deploy` |
| Update Additions | Bump `@sveltia/cms-additions` in `package.json` → `npm install` → `npm run deploy`. Check its release notes first. |
| Sync the admin secret from `.env` | `npm run secret` |

**Don't change `ADDITIONS_ADMIN_SECRET` after setup.** It protects the stored GitHub App key, so changing it means
running the setup again ("Start Over") and re-uploading the key. Change it only if it leaks.

**Admin locked out:** open `/admin` → **Use Admin Secret** → **Reset Admin Password**.

**GitHub App key leaked:** GitHub → Settings → Developer settings → GitHub Apps → the app → generate a new
private key → upload it in **/admin → Administration → GitHub → Upload Private Key** → delete the old key on GitHub.

## 6. Site maintenance

| Task | How |
|------|-----|
| Upgrade Quartz | `npx quartz upgrade` locally → `npx quartz build --serve` to check → commit → push. If `README.md`, `.github/` or `docs/` conflict, keep **our** version. |
| Local preview | `npx quartz build --serve`. On this Windows PC two plugins (dates, LaTeX) are blocked by Smart App Control. Vercel isn't affected, or use WSL. |
| Bad change went live | Revert the merge commit on GitHub (**Revert** button on the merged PR), or use Vercel → Deployments → previous deployment → **Instant Rollback**. |
| Build failed | Vercel keeps the last good deployment live. Open the failed deployment's log in Vercel. |
| CMS can't load or save (GitHub proxy) | Vercel → the production deployment → **Logs**, filter on `/api/github`. A `403` means the CMS called a GitHub path the proxy doesn't allow: add it to `ALLOWED_PATHS` in `api/github.js`. To bypass the proxy at once, delete the `api_root` line from `static-root/admin/config.yml` and merge (SCOPE.md AD-19). |

## 7. Monthly checklist

- [ ] Close stale draft PRs (no activity for 30+ days).
- [ ] Glance at usage: Vercel (bandwidth, builds), Cloudflare Workers (requests, Durable Objects).
- [ ] `git pull` your local clone (it's your second backup).
- [ ] Disable accounts of Editors who no longer contribute.

## 8. GitHub settings reference

**Ruleset `protect-main`** (Settings → Rules → Rulesets): Active. Targets the default branch. Bypass: Repository
admin. Rules: restrict deletions, block force pushes, require a pull request (1 approval, dismiss stale
approvals, require Code Owner review, squash only), require the status check **Vercel**.

**Pull Requests** (Settings → General): squash merging only, automatically delete head branches.

**Vercel**: Settings → Deployment Protection → Vercel Authentication on (previews are Owner-only).

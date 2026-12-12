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
| Edit the home page or the System Design hub's intro | Edit `content/index.md` or `content/01-System-Design/index.md`. These are hidden from the CMS. In the hub, keep the `<!-- topic-index:start -->` / `<!-- topic-index:end -->` markers: the build writes the index between them. |
| Add a System Design page | Add `content/01-System-Design/<kebab-case>.md` (or let an Editor create it in the CMS). Nothing else to update: the index is rebuilt from the pages on every deploy. Set `order:` in its front matter to fix its position in the index. |
| Add another section besides System Design | Out of scope today (SCOPE.md AD-09). If needed: create the folder and hub, copy the collection block in `static-root/admin/config.yml`, and link the hub from `content/index.md`. The cards work in any folder; the index script only reads `01-System-Design`. |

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
   > `title`, `tags` (first tag `system-design`), `aliases: []`, `date: YYYY-MM-DD`, optional `order: <n>`.
   > Then the body exactly as described in docs/GEMINI-PROMPT.md (Summary, Trade-offs, Questions with
   > **Interview Reference:** / **Deep Dive:** sub-bullets, Diagram, Bottlenecks, Curveball Q&A, Related).
   > Filename: kebab-case of the title. Be accurate and concise.

   Or use [GEMINI-PROMPT.md](GEMINI-PROMPT.md) and add the front matter yourself.

2. Save the files into `content/01-System-Design/`, then:

   ```bash
   git checkout -b bulk/<yyyy-mm-dd>-<topic>
   node scripts/lint-notes.mjs          # fix any warnings
   node scripts/topic-index.mjs         # dry run: the index the deploy will build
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
| Local preview | `npx quartz build --serve`. On this Windows PC two plugins (dates, LaTeX) are blocked by Smart App Control. Vercel isn't affected, or use WSL. The question cards (local plugin `plugins/qa-cards`) need a link in `.quartz/plugins/`, and Windows only allows symlinks with **Settings → System → For developers → Developer Mode** on; otherwise the build skips the cards (`EPERM ... symlink`). Without Developer Mode, make a junction once from PowerShell in the repo folder: `cmd /c mklink /J .quartz\plugins\qa-cards D:\VS\notes\plugins\qa-cards` (write the drive letter exactly as PowerShell shows it in the prompt), and build from PowerShell or cmd: Quartz deletes a link whose two paths don't match exactly, drive-letter case included, which happens when building from Git Bash. To see the topic map locally, run `node scripts/topic-index.mjs --write` first, then `git checkout -- content/01-System-Design/index.md` afterwards (only if you have no edits of your own in it). Vercel builds on Linux and isn't affected. |
| Bad change went live | Revert the merge commit on GitHub (**Revert** button on the merged PR), or use Vercel → Deployments → previous deployment → **Instant Rollback**. |
| Build failed | Vercel keeps the last good deployment live. Open the failed deployment's log in Vercel. |
| Question shows as a plain bullet, not a card | It needs a bold title line with **both** `**Interview Reference:**` and `**Deep Dive:**` sub-bullets, indented with ordinary spaces. `node scripts/lint-notes.mjs` names the question. The card logic is in `plugins/qa-cards/dist/index.js` (local Quartz plugin, plain JS, no build step; tests in `scripts/test/qa-cards.test.mjs`). |
| Cards don't appear at all after a deploy | `qa-cards` must **not** be in `quartz.lock.json`: the lock stores the plugin's absolute path from the machine that added it (e.g. `D:\VS\...`), which breaks `quartz plugin install` on Vercel. `quartz build` installs it from `quartz.config.yaml` instead. If `npx quartz plugin add/install --from-config` puts it back in the lock, delete that entry before committing. Then check the Vercel build log for `qa-cards`. If the local plugin didn't install, switch its `source` in `quartz.config.yaml` to `{ repo: https://github.com/venkatesh-mpro/viper-notes.git, subdir: plugins/qa-cards }` (SCOPE.md AD-20). |
| An index question opens its page but not at the card | The card's anchor is built from the question's title (`#q-<slug>`), by the same function in the index script and the plugin, so both change together on the next deploy. An old bookmark to a renamed question opens the top of the page. |
| No reading bar on a topic page | The bar appears only on pages with cards and needs JavaScript. Check the browser console for errors; the script is `qaClient` in `plugins/qa-cards/dist/index.js`. |
| A link shows as dotted plain text ("Not written yet") | The page it names doesn't exist. Write the page, or fix the name in the link: it becomes a link again on the next deploy. Under **Related**, links to missing pages are hidden, and the section is hidden when none is left. |
| Change colours, fonts or the glass look | Colours and effects are the tokens at the top of `quartz/styles/custom.scss` (`:root` for light, `:root[saved-theme="dark"]` for dark); the Quartz palette and fonts are under `theme` in `quartz.config.yaml`. Check both themes in the preview. |
| System Design index is empty or stale | The build step `node scripts/topic-index.mjs` writes it; check its line in the Vercel build log. Locally, `node scripts/topic-index.mjs` prints what it would write. |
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

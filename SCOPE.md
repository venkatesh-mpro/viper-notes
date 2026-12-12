# Product Scope: Interview Prep & Engineering Wiki

| | |
|---|---|
| **Status** | 🔒 **FROZEN — v1.6** (changes only via §15 Change Control) |
| **Frozen on** | 2026-12-01 |
| **Owner / sole approver** | GitHub `@venkatesh-mpro` ("Owner") |
| **Public URL** | `https://viper-notes.vercel.app` |
| **Source of truth** | Public GitHub repository, `content/` directory (plain Markdown) |

---

## 1. Summary

A public **Interview Preparation & Engineering Wiki** that works like an Obsidian vault on the web. It has an interactive knowledge graph, `[[Wikilinks]]`, backlinks, a cheat-sheet hub for each domain, and full-text search.

- **Everyone** can read everything, with no login.
- **Editors** are given accounts by the Owner and sign in at `/admin` with a **username and password**. They don't need GitHub accounts.
- **Every change** an Editor makes goes through **Draft → In Review → Publish**. Nothing goes live until **the Owner approves and merges it**.
- **Content** is plain Markdown in Git, so AI tools can read and write it. Git history is the backup.

---

## 2. Goals

| ID | Goal |
|----|------|
| G1 | Anyone can read the whole wiki publicly from a CDN, with no login. |
| G2 | The site feels like Obsidian: wikilinks, backlinks, hover previews, local and global graph, search, Mermaid. |
| G3 | Editors work in the browser with a username and password only. GitHub stays invisible to them. |
| G4 | **No change reaches the live site without the Owner's explicit approval and merge.** |
| G5 | Content is plain `.md` that Gemini or another AI can generate in bulk. |
| G6 | Knowledge is organized into domain hubs ("Cheat-Code" taxonomy), and every note follows one interview template. |
| G7 | Running cost is $0 on free tiers (Vercel Hobby, Cloudflare Workers Free, GitHub Free). |

---

## 3. Scope

### 3.1 In Scope (v1)

1. Quartz v5 public site on Vercel, on the default `*.vercel.app` domain.
2. Four domain hubs with sample notes: `00-Interview-Cheat-Sheets`, `01-System-Design`, `02-Cloud-and-DevOps`, `03-Databases-and-Storage`.
3. Sveltia CMS at `/admin` with the **editorial workflow** enabled.
4. Sveltia CMS Additions on Cloudflare (Worker + Durable Object). It provides username/password sign-in, roles, real-time entry locks, and review comments.
5. Owner-only approval enforced at the GitHub level by a branch ruleset and CODEOWNERS.
6. A Vercel preview deployment for every draft branch, which the Owner uses to review.
7. A uniform note template and a media policy (Mermaid first, `.webp` for any images).
8. A documented workflow for bulk-importing AI-generated notes.
9. A short contributor guide for Editors and an operations runbook for the Owner.

### 3.2 Out of Scope (v1)

| Item | Reason |
|------|--------|
| Custom domain | Decided: the default `viper-notes.vercel.app` is used. |
| Separate backup system or scheduled snapshot Action | Decided: Git history on GitHub plus the Owner's local clone are enough (AD-13). |
| Public self-signup or invite links | Decided: the Owner creates every account. |
| CMS **Viewer** role | The site is already fully public, so a read-only login has no purpose. |
| Multiple approvers or reviewer delegation | The Owner is the single approver. |
| Real-time co-editing of the same note | Entry locks prevent conflicts instead. |
| Public comments, likes, or user profiles | This is not a social platform. |
| Analytics, ads, or monetization | Monetizing would also break Vercel Hobby's terms. |
| Custom theme work beyond the Quartz default, app name, and basic colours | Polish is deferred. |
| Native mobile app, offline mode, i18n | Not needed for v1. A responsive web layout is enough. |
| Editors deleting, renaming, or moving notes | These are Owner-only (AD-09). |

---

## 4. Users & Roles

| Persona | How they access | Can do | Cannot do |
|---------|-----------------|---------|-----------|
| **Public Reader** | `https://viper-notes.vercel.app` | Read, search, explore the graph | Edit anything |
| **Editor** (Additions role `editor`) | `/admin` with a username and password created by the Owner | Create notes, edit existing notes, upload images, submit for review, reply to review comments | Publish or merge, delete, rename or move notes, edit hub `index.md` files, manage users |
| **Owner** (Additions role `admin`, plus GitHub repo admin) | `/admin` (username/password or GitHub sign-in), GitHub, CLI | Everything: approve and merge, manage accounts, edit hubs, delete or rename, push in bulk, revert | — |
| **External GitHub user** (optional side channel) | Fork the public repo and open a PR | Propose changes | Merge. The same Owner gate applies. |

---

## 5. Architecture

### 5.1 Components

| Layer | Technology (verified 2026-12-01) | Responsibility |
|-------|----------------------------------|----------------|
| Static site engine | **Quartz v5** (current v5.4.2), `quartz.config.yaml`, Node ≥ 22.22 / npm ≥ 10.9.2 | SPA routing, wikilinks, backlinks, hover previews, search, Mermaid, local and global graph, automatic folder listings, sitemap/RSS |
| Hosting | **Vercel Hobby** with Git integration | Production builds come from `main` only. Every other branch gets a preview deployment. |
| Editor UI | **Sveltia CMS** (≥ v0.271.0), static app at `/admin`, `publish_mode: editorial_workflow` | Markdown editing, media upload, Draft/In Review/Ready board, creating branches and PRs |
| Identity & collaboration | **Sveltia CMS Additions** (repo `sveltia/sveltia-cms-additions`), a Cloudflare Worker + Durable Object, with its own GitHub App created by the setup wizard | Username/password sign-in, roles, real-time WebSocket entry locks, comments, commits on behalf of users who have no GitHub account |
| Storage | **GitHub repo** (public) | `content/` holds the `.md` notes and `.webp` media. Git is the audit log and the backup. |
| GitHub proxy | **Vercel Function** `api/github.js`, reached at `/gh/api/*` | Forwards every GitHub call the CMS makes to `api.github.com`, so the browser never calls GitHub directly (AD-19) |
| Approval gate | **GitHub ruleset on `main` + CODEOWNERS** | Hard enforcement that only the Owner can approve and merge |

### 5.2 Architecture Diagram

```mermaid
flowchart LR
    R[Public Readers] -- "HTTPS, no login" --> VP[Vercel Production<br/>Quartz v5 SPA<br/>built from main]
    E[Editors] -- "username + password at /admin" --> W[Cloudflare Worker<br/>Sveltia CMS Additions<br/>roles · locks · comments]
    W -- "GitHub App, repo-scoped" --> G[(GitHub Repo<br/>content/ .md + .webp)]
    E -. "edits in Sveltia CMS" .-> W
    G -- "push to cms/* branch" --> VPrev[Vercel Preview<br/>per draft branch<br/>Owner-only]
    O[Owner] -- "review preview + diff,<br/>approve & merge PR" --> G
    O -- "bulk .md via branch/PR<br/>or direct push" --> G
    G -- "merge to main → build ~30–45s" --> VP
```

### 5.3 Draft → Review → Publish Flow

```mermaid
sequenceDiagram
    actor Ed as Editor
    participant CMS as Sveltia CMS (/admin)
    participant Add as Additions Worker
    participant GH as GitHub
    participant V as Vercel
    actor Ow as Owner

    Ed->>CMS: Sign in (username + password)
    CMS->>Add: Authenticate, get role (editor)
    Ed->>CMS: Create or edit note → Save
    CMS->>GH: Branch cms/<collection>/<slug> + PR (label: Draft)
    GH->>V: Build preview deployment
    Ed->>CMS: Move to "In Review"
    CMS->>GH: Label → pending_review
    GH-->>Ow: PR notification (email/app)
    Ow->>V: Open preview URL, check rendering
    Ow->>GH: Review diff
    alt Changes needed
        Ow->>CMS: Comment + move back to Draft
        Ed->>CMS: Fix → Save → In Review again
    else Approved
        Ow->>GH: Approve (CODEOWNERS) + squash-merge
        GH->>V: Production build from main
        V-->>Ed: Live on viper-notes.vercel.app (~1 min)
    else Rejected
        Ow->>GH: Close PR (branch deleted)
    end
```

---

## 6. Architectural Decisions (Frozen)

| ID | Decision | Rationale / Consequence |
|----|----------|-------------------------|
| **AD-01** | **Quartz v5** is the static engine, configured in `quartz.config.yaml`. The Quartz version is pinned in `package.json`. | It ships Obsidian-style features out of the box. Pinning avoids breakage from upstream changes in v5. |
| **AD-02** | **Vercel Hobby** hosts the site. Production comes from `main` only, and every other branch gets a preview deployment. Build command: `node scripts/credits.mjs && npx quartz plugin install && npx quartz build && cp -r static-root/. public/`. Output directory: `public`. `vercel.json`: `{"cleanUrls": true}`. Node ≥ 22.22 is pinned through `engines`. | Free hosting and CDN. A failed production build leaves the last good deployment live. |
| **AD-03** | The domain is the default **`viper-notes.vercel.app`**. There is no custom domain. | It costs nothing and needs no DNS. The Vercel project name sets the subdomain. |
| **AD-04** | One **public** GitHub repo is the only source of truth. All content is plain Markdown under `content/`. | Content is public anyway. A public repo is transparent, lets anyone clone it (which adds resilience), and still opens in Obsidian locally. Pending drafts are visible as PRs on GitHub, which is acceptable. |
| **AD-05** | **Sveltia CMS** runs at `/admin` with `publish_mode: editorial_workflow`. Every save creates or updates a branch `cms/<collection>/<slug>` and a PR, and status is tracked through labels (Draft / In Review / Ready). | This meets the draft → review → publish requirement natively, without custom code. |
| **AD-06** | **Sveltia CMS Additions** handles identity. The Owner creates Editor accounts (username + password) under **Administration → Users**. There is no self-signup. Only the roles `admin` (Owner) and `editor` are used. Additions' `editor` role can publish and delete by design, so those actions are blocked per collection instead (`publish: false`, `delete: false`), on top of the GitHub gate (AD-07). | Editors need no GitHub account. Roles, locks, and comments come built in. |
| **AD-07** | **The approval gate is enforced at GitHub, not only in the CMS.** A ruleset on `main` requires a PR, requires a CODEOWNERS approval (CODEOWNERS: `* @venkatesh-mpro`), requires the Vercel preview check to pass, and blocks force-push and branch deletion. Only the Owner is on the bypass list. The Additions GitHub App is **not** on it. | Defense in depth: a misconfigured CMS role, a compromised Editor account, or an external PR still can't change the live site without the Owner's approval. |
| **AD-08** | **The Owner merges only on GitHub, with squash merge.** CMS Publish is turned off for everyone (`publish: false` on every collection). Editors can still move drafts through Draft → In Review → Ready. `squash_merges: true` is also set. | One place to publish, with the diff and preview in front of you. Each note change becomes one clean commit, which is easy to revert. |
| **AD-09** | **The Owner owns the structure.** Since v1.5 there is one domain, **System Design** (`content/01-System-Design/`, one CMS collection); the other three domains and their notes were removed (Git history keeps them). Editors create and edit notes only inside existing domain collections. Hub `index.md` files don't appear in the CMS: collections filter on the `date` field, which notes have and hubs don't. New domains, deletions, renames, and moves are Owner-only, done through Git and backed by the review gate. Quartz's automatic folder listings show new notes without editing the hubs. | This prevents merge conflicts on shared hub files and stops wikilinks breaking through renames. |
| **AD-10** | **A note's slug (filename) is fixed when it's created.** Titles can be edited. Old names are kept with the `aliases` front matter. | Wikilinks and URLs stay stable. |
| **AD-11** | **Media policy:** Mermaid comes first for diagrams. Unavoidable images go in `content/assets/` as `.webp`, using Sveltia's upload transformation where available, with a cap of about 500 KB per file. External or Google Drive hotlinks are not allowed. | Keeps the repo small and fast, and avoids hotlink and embed failures. |
| **AD-12** | **AI bulk import:** the recommended path is a branch, then a PR, then the Vercel preview check, then a merge. The Owner may still push directly to `main` (bypass) for trivial fixes. | Bulk notes get a build check before they go live. |
| **AD-13** | **There's no separate backup system.** GitHub keeps the full history and offers a 1-click `.zip` download, and the Owner keeps a local clone that is pulled from time to time. | Git is the backup. Accepted risk: data held only by Additions (user accounts, comments) isn't in Git. If it's lost, the Owner recreates the accounts; no content is lost. |
| **AD-14** | **Non-content static files** (`admin/index.html`, `admin/config.yml`, `robots.txt`) live in `static-root/` and are copied into `public/` after the Quartz build. | Keeps the CMS out of `content/`, so it never shows up in the graph or search. `robots.txt` blocks `/admin`. |
| **AD-15** | **Who sees what preview.** Vercel previews stay behind Vercel's default Deployment Protection, so only the Owner can open them. Editors use the CMS's built-in preview pane. | Unreviewed content never gets a public URL. |
| **AD-16** | **Review feedback** goes through Additions comments inside the CMS. Owner notifications come through GitHub notifications on new PRs. | Editors have no GitHub access, so the CMS is where they see feedback. |
| **AD-17** | **Admin-only build lint.** A lightweight CI check (front matter present, template headings present) runs on PRs. It is advisory in v1. | Catches malformed AI or bulk notes early, without blocking v1. |
| **AD-18** | **Contributor credits are generated from Git history at build time** (`scripts/credits.mjs`, first step of the Vercel build). Every note ends with a Credits callout: "Created by" the author of the commit that added the file (renames followed) and "Edited by" everyone else who authored or co-authored a change. Bots and AI assistants are excluded, only display names are shown (never emails), and names are sanitized. A `credits:` list in front matter overrides the result (for example, for imported notes). If no author is found, it says "Written by the Viper Notes community". | Credit happens automatically, with nothing for Editors to remember and nothing to fake by hand. Git already records who made each change, because CMS saves are committed under the Editor's display name. |
| **AD-19** | **The CMS calls GitHub through our own Vercel Function.** `config.yml` sets `api_root: https://viper-notes.vercel.app/gh/api/v3`; `vercel.json` rewrites `/gh/api/*` to `api/github.js`, which forwards to `api.github.com` and streams the reply back. It holds no secret: it forwards the Editor's short-lived Additions token, so GitHub still enforces the GitHub App's permissions and AD-07. It forwards only this repo's REST endpoints, `/graphql`, `/user` and repository invitations. Other `/gh/*` paths redirect to `github.com`, so the CMS's "view on GitHub" links work. Limits: a single save, including any upload, can't exceed Vercel's 4.5 MB request body; the browser still loads every note, so its memory use is about the same. Rollback: delete the `api_root` line. | The Owner wants the browser to talk only to our own site, with GitHub calls made from Vercel. |
| **AD-20** | **Question cards and an auto-built System Design index.** A local Quartz transformer plugin, `plugins/qa-cards/` (plain ES-module JS, committed, no build step, no dependencies), turns every list item written as `- **Question**` with `**Interview Reference:**` and `**Deep Dive:**` (or `**Beginner Deep Dive:**`) sub-items into a card with two tabs, at build time. Each card is numbered and has a stable anchor, `#q-<slug of the question>` (repeats get `-2`, `-3`). The page-wide switch is in the reading bar (AD-21): it sets every card once, after which each card's tabs are independent; nothing is stored. Without JavaScript both answers show. Items that don't match are left as written. The plugin also turns leading non-breaking spaces into spaces before parsing (pasted indentation otherwise breaks nested lists). `scripts/topic-index.mjs`, the first Vercel build step, writes the System Design index between markers in `content/01-System-Design/index.md`: each page (ordered by optional front matter `order:`, then title), its `###` categories and its questions, each a link to its card's anchor. The plugin draws that block as a topic map. Its output is never committed. | The Owner wants every question scannable as a card with a short and a long answer, and one page mapping all topics and questions, maintained without hand edits. Build-time cards avoid a flash of unstyled content and keep popovers and reader mode consistent. |
| **AD-21** | **Glass theme, reading bar, honest reading time and quiet links to missing pages.** The site's look is our own theme in `quartz/styles/custom.scss` (the one file under `quartz/` we edit), on Quartz's base styles; the Obsidian theme plugin is off. Frosted panels over a slow aurora background, light and dark from one set of tokens; fonts Plus Jakarta Sans (headings, questions), Inter (text) and JetBrains Mono (code), from Quartz's font loader. Behaviour stays in `plugins/qa-cards/`: a floating **reading bar** at the bottom of a topic page shows how far you have read, which question is in view, the time left, and the page-wide **Interview Reference / Deep Dive** switch (keys **I** and **D**). The plugin counts the words of each answer and of the rest of the page at build time (200 words a minute, as Quartz does), so the reading time at the top and in the bar follows the answers being shown. A link to a page that doesn't exist yet becomes plain text (dotted underline, "Not written yet"), drops out of the page's links (graph, backlinks, search index), and a **Related** section left with no live link is removed. The note-properties box starts collapsed. The script is about 6 KB (2.5 KB gzipped), one cached file, and does nothing on pages without cards. | The Owner asked for an all-out glass redesign, a progress bar with the page-wide switch, index questions that open their card, reading time per view, a collapsed properties box, and no links to removed pages. Doing it in our CSS and plugin keeps Quartz itself unmodified and upgradeable. |

---

## 7. Scenario Catalogue

How the system behaves in each situation. *Verify* marks behaviour to confirm during build (§14).

### 7.1 Reading

| # | Scenario | Behaviour |
|---|----------|-----------|
| S01 | A visitor opens the home page, a deep link, or a hub | Served from Vercel's CDN with no login. Clean URLs. |
| S02 | A visitor follows a link to a note that doesn't exist | Quartz 404 page. |
| S03 | A search engine crawls the site | It gets the sitemap and RSS from Quartz. `/admin` is disallowed in `robots.txt`. |
| S04 | A visitor on a phone | Quartz's responsive layout. The graph still works with touch. |
| S05 | The CMS, Worker, or GitHub is down | **Reading is unaffected.** Vercel keeps serving the last build. |

### 7.2 Editing (Editors)

| # | Scenario | Behaviour |
|---|----------|-----------|
| S06 | An Editor creates a new note | It is pre-filled from the template. Saving creates a `cms/...` branch and a PR (Draft) and triggers a preview build. |
| S07 | An Editor saves the same draft several times | More commits on the same branch and PR. |
| S08 | An Editor submits for review | The status moves to In Review and the Owner is notified. |
| S09 | An Editor edits an existing published note | Same as S06, so the live version stays unchanged until it's merged. |
| S10 | Two Editors open the same entry | Additions locks it in real time, so the second Editor sees it as locked. |
| S11 | An Editor opens an entry that already has a pending draft from someone else | Locked, with one unpublished draft per entry. *Verify.* |
| S12 | Two drafts conflict (they touch the same file) | The second PR shows a conflict. The Owner resolves it on GitHub, or sends it back to Draft. AD-09 keeps this rare. |
| S13 | An Editor uploads an image | Saved in `content/assets/` on the draft branch as `.webp`. Oversized files are rejected. |
| S14 | An Editor changes a note's title | Allowed. The slug and URL stay the same (AD-10). |
| S15 | An Editor tries to delete, rename, or move a note, or edit a hub | Not available to the Editor role. Even if attempted, GitHub rejects a direct change to `main` (AD-07). The Editor asks the Owner instead. |
| S16 | An Editor writes `[[Some Note]]` for a note that doesn't exist | Allowed. Quartz shows it as an unresolved link, and it is visible in review. |
| S17 | An Editor writes invalid Mermaid | The build still succeeds. The diagram fails to render in the preview and is caught in review. |
| S18 | An Editor pastes a Google Drive or external image link | Breaks the media policy. The Owner sends it back to Draft. |
| S19 | An Editor's session expires mid-edit | The Editor signs in again. Sveltia keeps an unsaved backup in the browser. *Verify.* |
| S20 | An Editor abandons a draft | The PR stays open. The Owner closes stale drafts (for example, more than 30 days idle) during a monthly sweep. |
| S21 | An Editor forgets their password | The Owner resets it in Additions. |

### 7.3 Reviewing & Publishing (Owner)

| # | Scenario | Behaviour |
|---|----------|-----------|
| S22 | The Owner reviews a draft | Opens the PR, checks the diff, opens the Vercel preview, reads the CMS comments. |
| S23 | The Owner wants changes | Comments in the CMS and moves the draft back to Draft. |
| S24 | The Owner approves | Approves the PR as code owner, then squash-merges it. Production rebuilds and it is live in about a minute. |
| S25 | The Owner rejects outright | Closes the PR and the branch is deleted. |
| S26 | A preview build fails | The required check fails and merging is blocked until it's fixed. |
| S27 | A bad change is merged anyway | The Owner reverts the commit on GitHub, or uses Vercel Instant Rollback. |
| S28 | The Owner edits content themselves | Either through the CMS (same workflow, self-merge), or by a direct push to `main` (bypass). |
| S29 | A bulk Gemini import | Branch, then PR, then preview check, then merge (AD-12). |

### 7.4 Accounts & Security

| # | Scenario | Behaviour |
|---|----------|-----------|
| S30 | A new Editor joins | The Owner creates a username and temporary password in Additions and sends them over a private channel. |
| S31 | An Editor leaves, or their account is compromised | The Owner disables the account immediately. Their pending PRs stay for the Owner to merge or close. Nothing reaches `main` without approval. |
| S32 | The Owner loses their Additions login | They sign in with GitHub (Additions supports it), or re-run the setup. |
| S33 | A GitHub App key or Worker secret leaks | Rotate the key in the GitHub App settings and update the Worker secret. The App is scoped to this one repo. |
| S34 | An external GitHub user opens a PR on the public repo | The same gate applies. Vercel's fork protection requires Owner authorization before a preview is built. |
| S35 | Spam or vandalism from an Editor account | It is confined to unmerged PRs. The Owner disables the account and closes the PRs. |

### 7.5 Platform & Limits

| # | Scenario | Behaviour |
|---|----------|-----------|
| S36 | The Cloudflare Worker or Durable Object is down | Editing is unavailable. The public site is unaffected. |
| S37 | Durable Object data is lost | Accounts and comments are lost. The Owner recreates the accounts. No content is lost (AD-13). |
| S38 | GitHub is down | Editing and builds stop. The public site keeps serving the last build. |
| S39 | Vercel is down | The site is down. Content is safe. The site is static, so it could be redeployed to any static host. |
| S40 | A free-tier limit is reached | Bandwidth, builds, Worker requests, or DO usage. The Owner checks the dashboards monthly. Bulk imports are batched into one PR to save builds. |
| S41 | The repo grows to more than 2,000 notes | Build time grows. Quartz is still expected to fit within Vercel limits. Re-evaluate if builds take longer than about 3 minutes. |

---

## 8. Functional Requirements

### 8.1 Public Site

| ID | Requirement |
|----|-------------|
| F-01 | All published pages are readable without authentication. |
| F-02 | `[[Wikilinks]]` (including `[[note\|label]]` and `[[note#heading]]`) resolve across domains. |
| F-03 | Every note shows backlinks. |
| F-04 | Hovering an internal link shows a preview. |
| F-05 | Full-text search covers all published notes. |
| F-06 | Mermaid code blocks render. |
| F-07 | A local graph (per note) and a global graph are available. |
| F-08 | Clean URLs with no `.html` extension. |
| F-09 | The home page links to every domain hub. Hubs list their notes automatically. |
| F-10 | The layout is responsive. A sitemap and RSS are generated. `/admin` is excluded in `robots.txt`. |

### 8.2 Editorial Workflow (CMS)

| ID | Requirement |
|----|-------------|
| F-11 | `/admin` serves Sveltia CMS from `static-root/admin/`. |
| F-12 | The backend is GitHub with `auth_type: additions` and `base_url` set to the Additions Worker URL. |
| F-13 | `publish_mode: editorial_workflow` is enabled for every collection. |
| F-14 | Each domain folder is one collection (one today: System Design). New entries come pre-filled with the §9.3 template, and have an optional `order` field. |
| F-15 | The Editor role cannot publish, delete, rename, or move entries, edit hub `index.md` files, or manage users. |
| F-16 | Entry locks show in real time when another user has an entry open. |
| F-17 | The Owner and Editors can comment on entries inside the CMS. |
| F-18 | Images upload to `content/assets/` as `.webp`, with a size cap. |
| F-19 | Each commit identifies the CMS user who made it. *Verify.* |

### 8.3 Accounts & Gate

| ID | Requirement |
|----|-------------|
| F-20 | Only the Owner can create, disable, and reset Editor accounts. |
| F-21 | No GitHub credentials are ever exposed to Editors. |
| F-22 | The `main` ruleset requires a PR, a CODEOWNERS (Owner) approval, and a passing Vercel check. It blocks force-push and deletion. Only the Owner can bypass it. |
| F-23 | Merges to `main` are squash merges, done by the Owner. |

### 8.4 Content Operations

| ID | Requirement |
|----|-------------|
| F-24 | The Owner or Gemini can bulk-add `.md` files through a branch and PR (recommended) or a direct push. |
| F-25 | Any change can be recovered from Git history. The repo can be downloaded as a `.zip`. |
| F-26 | An advisory CI lint checks front matter and template headings on PRs. |
| F-27 | Every note page ends with credits: who created it and who edited it, generated from Git history, with a front matter override (AD-18). |
| F-28 | Every question written in the §9.3 Questions shape shows as a card with **Interview Reference** (selected on load) and **Deep Dive** tabs; the reading bar's switch sets every card at once, and each card's tabs stay independent (AD-20, AD-21). |
| F-29 | The System Design index page lists every System Design page with its `###` categories and questions, rebuilt on every deploy; clicking a question opens its page at that card, which lights up briefly (AD-20). |
| F-30 | A topic page has a floating reading bar: progress, the question in view, the time left, and the page-wide switch. The reading time at the top of the page and in the bar follows the answers being shown (AD-21). |
| F-31 | A link to a page that doesn't exist yet shows as plain text and leaves the graph and backlinks; a Related section with no live link left is removed (AD-21). |

---

## 9. Content Model

### 9.1 Repository Layout

```
/
├── content/
│   ├── index.md                         # Home (Owner-only)
│   ├── 01-System-Design/
│   │   ├── index.md                     # Hub; the topic index is written into it at build (AD-20)
│   │   └── <topic>.md                   # One page per System Design topic
│   ├── assets/                          # .webp media only
│   └── templates/interview-note.md      # Obsidian template (not published)
├── static-root/                         # Copied into public/ after the build
│   ├── admin/
│   │   ├── index.html                   # Sveltia CMS loader
│   │   └── config.yml                   # Backend, editorial workflow, collections, media
│   └── robots.txt                       # Disallow: /admin
├── additions/                           # Sveltia CMS Additions Worker config (Wrangler)
├── api/github.js                        # CMS GitHub proxy (Vercel Function, AD-19)
├── plugins/qa-cards/                    # Question cards, topic map, reading bar (local Quartz plugin, AD-20, AD-21)
├── scripts/
│   ├── lint-notes.mjs                   # Advisory content lint (local + CI)
│   ├── credits.mjs                      # Credits at build (AD-18)
│   ├── topic-index.mjs                  # System Design index at build (AD-20)
│   └── test/                            # node --test "scripts/test/*.test.mjs"
├── .github/
│   ├── CODEOWNERS                       # * @venkatesh-mpro
│   └── workflows/lint.yml               # Runs the lint on PRs that touch content/
├── docs/                                # Quartz's own docs (upstream) plus:
│   ├── CONTRIBUTING.md                  # Editor guide (non-technical)
│   └── RUNBOOK.md                       # Owner operations
├── .env.example                         # Keys for the local, gitignored .env
├── quartz/styles/custom.scss            # The glass theme (AD-21); the only file edited under quartz/
├── quartz.config.yaml
├── vercel.json                          # Build command, output dir, cleanUrls
├── package.json                         # Quartz 5.4.2, engines.node >= 22.22
├── README.md
└── SCOPE.md
```

### 9.2 Taxonomy ("Cheat-Code")

- Top-level folders use a numeric prefix to fix their order (`NN-Domain-Name/`).
- Each folder has a hub `index.md` (intro plus curated links). Quartz automatically lists every note in the folder.
- Notes should cross-link across domains with `[[Wikilinks]]`.
- Only the Owner adds a new domain: a new folder, an `index.md`, and a CMS collection entry.
- Filenames are `kebab-case.md` and fixed once created.

### 9.3 Uniform Note Template

````markdown
---
title: <Topic>
tags: [system-design, <subtopic>]
aliases: []
date: YYYY-MM-DD
order: <optional number: position in the System Design index>
---

## Summary
<2–4 lines an interviewee can recite>

## Trade-offs
| Option | Pros | Cons | When to use |
|--------|------|------|-------------|

## Questions
### <Category>
- **<The question or concept>**
  - **Interview Reference:** <the short answer to say in the interview>
  - **Deep Dive:** <the longer explanation, with examples>

## Diagram
```mermaid
flowchart LR
  A --> B
```

## Bottlenecks
- <scaling limits, failure modes>

## Curveball Q&A
**Q:** <tricky follow-up>
**A:** <answer>

## Related
- [[Other Note]]
````

### 9.4 Media Policy

- Use Mermaid for architecture and flow diagrams.
- Images that can't be avoided go in `content/assets/` as `.webp`, about 500 KB at most, uploaded through the CMS.
- No Google Drive or externally hotlinked media.

---

## 10. Deployment Configuration

| Item | Value |
|------|-------|
| Vercel project name | `viper-notes` (sets `viper-notes.vercel.app`) |
| Framework preset | Other |
| Build command | `node scripts/credits.mjs && npx quartz plugin install && npx quartz build && cp -r static-root/. public/` |
| Output directory | `public` |
| Node.js | ≥ 22.22 (`engines` in `package.json`, and the Vercel Node setting to match) |
| Production branch | `main` |
| Preview deployments | All other branches. Deployment Protection is on (Owner-only). |
| Additions | Deployed from this repo's `additions/` folder with Wrangler (`npm run deploy`) to the Worker `https://sveltia-cms-additions.viper-notes-additions.workers.dev`, with a Durable Object (SQLite). `ADMIN_SECRET` is synced from the gitignored local `.env` with `npm run secret`, never through Vercel. The `/admin` setup wizard creates the first admin (credentials kept in `.env`) and a GitHub App installed on this repo only. Updates: bump `@sveltia/cms-additions` and redeploy. |
| Sveltia CMS version | Loaded unpinned from unpkg (latest; v5.1.0 on 2026-12-02), as the Sveltia docs recommend. Additions needs ≥ v0.271.0. |
| GitHub ruleset (`main`) | Require PR, require CODEOWNERS review, require the Vercel status check, block force-push and deletion. Bypass: Owner only. |
| GitHub proxy | `api/github.js` (Vercel Function, Node runtime, no dependencies), deployed with the site. `/gh/api/*` → function, other `/gh/*` → `github.com` (`vercel.json`). Tests: `node --test "scripts/test/*.test.mjs"`. |
| Merge settings | Squash merge used by the Owner. Delete the branch after merging. |

---

## 11. Non-Functional Requirements

| ID | Category | Requirement |
|----|----------|-------------|
| N-01 | Cost | $0 per month on free tiers. |
| N-02 | Performance | Pages come from the CDN. First contentful paint is under 1.5 s on broadband. The question-card script (AD-20, AD-21) is about 6 KB (2.5 KB gzipped), one cached file, and does nothing on pages without cards. The theme is plain CSS (no theme plugin); blur effects are on a few large panels only. |
| N-03 | Publish latency | A change is live within about 2 minutes of the Owner merging it. |
| N-04 | Security | Owner-only merge gate enforced at GitHub. No long-lived tokens for Editors. Passwords handled by Additions. Secrets never committed. |
| N-05 | Integrity | Nothing on `main` is unreviewed, except the Owner's own bypass pushes. |
| N-06 | Availability | The public site's uptime doesn't depend on the CMS, Worker, or GitHub. |
| N-07 | Portability | Plain Markdown and front matter, usable as an Obsidian vault and deployable to any static host. |
| N-08 | AI-friendliness | The template and structure are consistent, so LLM-generated notes build without manual fixes. |
| N-09 | Recoverability | Any change can be reverted through Git. Vercel Instant Rollback is available. |
| N-10 | Scale | At least 2,000 notes, with builds under about 3 minutes. |

---

## 12. Acceptance Criteria (v1 Done)

- [x] `https://viper-notes.vercel.app` is live and readable without login.
- [x] The four domain hubs exist, each with at least one sample note that follows the template.
- [x] Wikilinks, backlinks, hover previews, search, Mermaid, local and global graph, and clean URLs all work on the live site.
- [x] `robots.txt` disallows `/admin`. The sitemap is generated.
- [x] The Owner creates a test Editor account. That Editor signs in at `/admin` with no GitHub account.
- [ ] The Editor creates a note → a `cms/...` branch and PR appear, labelled Draft, and a preview build runs.
- [ ] The Editor moves the note to In Review → the Owner gets a GitHub notification.
- [ ] The Owner comments in the CMS → the Editor sees the comment, fixes the note, and resubmits.
- [ ] The Owner approves and squash-merges → the change is live within about 2 minutes.
- [ ] Before approval, the change is **not** visible on production.
- [ ] Editor attempts to publish, delete, rename, or edit a hub all fail.
- [ ] A direct push to `main` using the Additions App identity is rejected by the ruleset.
- [ ] Two Editors open the same entry → the second sees it as locked.
- [ ] An uploaded image lands in `content/assets/` as `.webp` and renders after the merge.
- [ ] A bulk `.md` import through a PR passes the preview check and publishes after the merge.
- [x] `docs/CONTRIBUTING.md` and `docs/RUNBOOK.md` are written.
- [ ] A note created by an Editor shows "Created by <Editor name>" after merging. Later edits by others appear under "Edited by".

---

## 13. Milestones

| # | Milestone | Output |
|---|-----------|--------|
| M1 | Repo + Quartz scaffold | Public repo, pinned Quartz v5, `quartz.config.yaml`, taxonomy, sample notes, `static-root/`, local build passing |
| M2 | Vercel deploy | `viper-notes.vercel.app` live, clean URLs, production from `main`, protected previews |
| M3 | CMS + editorial workflow | Sveltia CMS at `/admin`, collections, template, media rules, `editorial_workflow` on |
| M4 | Additions + gate | Additions deployed, Owner and Editor accounts, roles, locks, comments, `main` ruleset and CODEOWNERS, full Editor → Owner → live test |
| M5 | Hardening + docs | Advisory lint CI, CONTRIBUTING.md, RUNBOOK.md, all acceptance criteria ticked |

---

## 14. Items to Verify During Build

These don't change the scope. They are configuration details to confirm against current docs when building the milestone shown.

| Item | Milestone |
|------|-----------|
| ✅ `auth_type: additions` + `base_url` (Worker URL) in `backend` | M4 |
| ✅ The Additions `editor` role can't be restricted by role. Resolved by per-collection `publish: false` / `delete: false` (AD-06, AD-08). | M4 |
| ✅ CMS Publish is turned off, so merges happen only on GitHub (AD-08) | M3 |
| Whether the CMS shows a draft as published after it's merged on GitHub | M4 |
| One unpublished draft per entry, and unsaved backups kept in the browser (S11, S19) | M4 |
| ✅ WebP conversion: `media_libraries.all.transformations.raster_image.format: webp` | M3 |
| ✅ Commit author: Additions' default is "the person who made the change" (their Name and email) (F-19) | M4 |
| Hub-hiding filter (`date` pattern) behaves as intended in the live CMS | M4 |
| After a squash merge, the Editor is still credited (as commit author or `Co-authored-by`). If not, switch the allowed merge method to rebase. | M4 |
| ✅ The Vercel build works (dates and other plugins load fine on Linux) | M2 |

---

## 15. Change Control

- This document is **frozen at v1.0**. Any addition, removal, or change to scope, decisions (AD-xx), or acceptance criteria requires:
  1. A new entry in the changelog below.
  2. A version bump: minor (v1.1) for an additive change, major (v2.0) for a change to a decision.
  3. Owner approval, recorded as a merged PR that edits this file.
- Filling in identifiers (app name `viper-notes`, Owner GitHub username `venkatesh-mpro`) is not a scope change.

### Changelog

| Version | Date | Change |
|---------|------|--------|
| v0.1 | 2026-12-01 | Initial draft from requirement screenshots |
| **v1.0** | 2026-12-01 | **Frozen.** Owner-provisioned accounts. Editorial workflow with Owner-only approval enforced through the GitHub ruleset and CODEOWNERS. Viewer role dropped. Default `vercel.app` domain. Separate backups dropped (Git is the backup). Owner-only structural changes. Static-root copy step. Scenario catalogue added. Component facts verified against current docs (Quartz v5.4.2; Sveltia CMS editorial workflow; Sveltia CMS Additions). |
| v1.0.1 | 2026-12-02 | Identifiers filled in: app `viper-notes`, Owner `@venkatesh-mpro` (no scope change). |
| v1.1 | 2026-12-02 | Refinements from the current Sveltia docs (M3/M4). AD-06: Additions roles can't block publish or delete, so it's done per collection. AD-08: CMS Publish turned off; Owner merges only on GitHub. AD-09: hubs hidden from the CMS. §10: Additions deployed with the Deploy button; Sveltia CMS loaded unpinned (v5.1.0). §14 updated. The intent of the scope is unchanged. |
| v1.2 | 2026-12-02 | §10: Additions deployed with Wrangler from `additions/` instead of the Deploy button. Admin secret and admin login kept in the local gitignored `.env` (Owner's request); the secret is synced to Cloudflare, never to Vercel or the public build. |
| v1.2.1 | 2026-12-02 | M5 delivered: content lint (`scripts/lint-notes.mjs` + workflow), Editor guide, Owner runbook, README. §9.1 layout matches the repo. Verified acceptance criteria ticked. No scope change. |
| v1.3 | 2026-12-02 | Contributor credits at the end of every note (Owner's request): AD-18, F-27, a new acceptance criterion, and `node scripts/credits.mjs` added to the build command (AD-02, §10). |
| v1.4 | 2026-12-12 | The CMS's GitHub calls go through a Vercel Function instead of straight from the browser (Owner's request): AD-19, §5.1 row, §10 row. |
| v1.5 | 2026-12-12 | System Design only, question cards and an auto-built index (Owner's request): the other three domains and their notes removed (AD-09), AD-20, F-14, F-28, F-29, N-02, §9.1 layout and §9.3 template (TL;DR → Summary, new Questions section, optional `order`). |
| v1.6 | 2026-12-12 | Glass redesign and reading bar (Owner's request): AD-21; AD-20, F-28 and F-29 updated (the bar replaces the inline switch, index questions link to their cards); F-30, F-31; N-02. |

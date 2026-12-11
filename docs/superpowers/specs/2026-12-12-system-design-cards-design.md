# Design: System Design only, question cards and an auto-built index

**Date:** 2026-12-12 · **Size:** project · **Status:** awaiting Owner approval

## Intent

The site should focus on one domain, System Design. The current note shows each question as a
long run of paragraphs that is hard to scan. The Owner wants each question as a separate card,
with a short **Interview Reference** answer shown by default and a longer **Deep Dive** one tab
away. One switch at the top of the page flips every card at once. An index page should map every
category and question across all System Design pages. There will be about 28 pages; for now
there is the one that exists, and the Owner adds the other 27 later.

## Goals

1. **Content reset.** Only System Design remains:
   - The Explorer shows a single **System Design** folder, holding the index and the topic pages.
   - Every other domain, hub and note is removed. Git history keeps them.
2. **Question cards, built during the Vercel build.** Each question in a topic page becomes a
   card with two tabs: **Interview Reference** (selected on load) and **Deep Dive**.
3. **Page-level switch.** One switch per page, above the first card, labelled _Show all:
   Interview Reference | Deep Dive_. Clicking it sets every card on the page to that tab, as a
   one-time action. After that, each card's own tabs change only that card.
4. **Index.** The index page lists every System Design page and, under each, its `###`
   categories and the question titles in each category, and nothing else. It is built from the
   pages during each Vercel build, so it never needs editing by hand.
5. **`TL;DR` becomes `Summary`** in the template, the lint check, the CMS and the Gemini prompt.

## Non-goals

- Cleaning up the existing note's content. The Owner does that later. The note only moves, and
  its `## TL;DR` heading is renamed.
- Writing the other 27 pages.
- Remembering a reader's tab choice between pages or visits. Every page opens on Interview
  Reference.
- Changing the Trade-offs table, Diagram, Bottlenecks, Curveball Q&A or Related sections. They
  stay and render as they do today.

## Anti-goals

- **HTML in notes.** Notes stay plain Markdown that Gemini, the CMS and Obsidian can write and
  read (AD-04). Cards come only from the Markdown's list structure.
- **Anything the reader has to install,** or any third-party request. Plugin code lives in this
  repo and runs during the Vercel build.
- **A page that doesn't work without JavaScript.** Without the script, both answers must stay
  readable: the Deep Dive panel shows below the Interview Reference one.
- **Losing content.** A question that doesn't match the pattern is left exactly as written,
  never dropped or half-converted.

## Constraints

- **Don't edit Quartz core.** Everything goes in a local Quartz plugin folder, `config`, the
  scripts, `static-root/admin/config.yml`, `content/` and the docs.
- **No new npm dependencies.** The plugin is plain ES-module JavaScript with no build step,
  committed as it is.
- **Small client script** (about 3 KB, inline). It does no work until a page actually has cards.
- **Vercel builds the site.** The deploy follows the normal PR → preview → Owner merge flow
  (AD-07).

## Approaches

|                | Approach                                                                                                                          | Trade-off                                                                                                                                                                     |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A (picked)** | A Quartz transformer plugin rewrites each question into card HTML during the build; a small inline script only handles tab clicks | Pages arrive already laid out, with no flash of paragraphs; search, link previews and reader mode see the cards; it degrades to stacked answers without JS. More code than B. |
| B              | Ship the page as today and turn the lists into cards in the browser after load                                                    | Less code, but readers briefly see paragraphs before the cards appear on every page change, and link previews stay as paragraphs                                              |
| C              | Authors write the card HTML in each note                                                                                          | Rejected: Gemini, the CMS and Editors would have to write HTML                                                                                                                |

The Owner first picked B, then switched to A once it was clear that "plugin" means code in our
repo that runs during the Vercel build, with nothing installed by readers.

## Design

### 1. Content reset

| Action              | Files                                                                                                                                                                                                                                        |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Delete**          | `content/00-Interview-Cheat-Sheets/` (`index.md`, `system-design-interview-framework.md`, `test-1.md`), `content/02-Cloud-and-DevOps/`, `content/03-Databases-and-Storage/`, `content/01-System-Design/consistent-hashing.md`                |
| **Move**            | `content/00-Interview-Cheat-Sheets/system-design.md` → `content/01-System-Design/system-design.md`. Its URL becomes `/01-system-design/system-design`. The content stays as it is, apart from `## TL;DR` → `## Summary`.                     |
| **Keep the folder** | `content/01-System-Design/`. The Explorer already shows it as **System Design** (from its `index.md` title), and keeping the name means the CMS paths and preview paths don't change. _(Builder's call; renaming the folder is easy later.)_ |
| **Rewrite**         | `content/01-System-Design/index.md` (see §3)                                                                                                                                                                                                 |
| **Rewrite**         | `content/index.md` (home page): one domain row, System Design; the structure line says **Summary → Trade-offs → Questions → Diagram → Bottlenecks → Curveball Q&A → Related**.                                                               |
| **Update**          | `content/templates/interview-note.md` to the new template (§5)                                                                                                                                                                               |

The link checker in Quartz will flag wikilinks in the remaining note that pointed at deleted
notes (`consistent-hashing`, `database-sharding`, `system-design-interview-framework`). They
render as plain unresolved links. That's acceptable until the cleanup.

### 2. Card plugin: `plugins/qa-cards/`

A local Quartz plugin, added with `npx quartz plugin add ./plugins/qa-cards`, which records it in
`quartz.config.yaml` and `quartz.lock.json`. It contains:

- `package.json`: `"type": "module"`, `exports: { ".": "./dist/index.js" }`, and a `quartz`
  manifest with `category: "transformer"`, `defaultOrder: 95` (after the Obsidian/GFM/LaTeX/
  syntax transformers, so it sees the final HTML tree) and `defaultEnabled: true`.
- `dist/index.js`, plain JS and committed, no build step. It exports
  `QaCards = () => ({ name: "QaCards", htmlPlugins, externalResources })`.

**Matching a question (rehype, on each page's HTML tree):** a list item `li` is a **question**
when all of these hold:

1. Its first content is a `<strong>`, the question title. Allow for a wrapping `<p>` in loose
   lists.
2. It has a nested `<ul>` whose items include one starting with a `<strong>` that reads
   `Interview Reference:`, and one starting with `Deep Dive:` or `Beginner Deep Dive:`. Case
   doesn't matter, and the colon may sit inside or outside the `<strong>`.

Matching is purely structural, so it works in any section of the page. Today the questions sit
under `## Trade-offs` → `###` categories.

**Rewriting a question:** the question's `li` becomes:

```html
<li class="qa-card" data-qa-active="ref">
  <div class="qa-q">…question title (the original <strong> contents)…</div>
  <div class="qa-tabs" role="tablist">
    <button role="tab" aria-selected="true"  data-qa-tab="ref">Interview Reference</button>
    <button role="tab" aria-selected="false" data-qa-tab="deep">Deep Dive</button>
  </div>
  <div class="qa-panel" role="tabpanel" data-qa-panel="ref">…</div>
  <div class="qa-panel" role="tabpanel" data-qa-panel="deep">…</div>
</li>
```

- **Panels:** each panel holds the original contents of its item, minus the leading label, with
  everything nested inside it: sub-bullets, maths, code, links.
- **Extra nested items:** any other items under the question, other than the two answers, are
  appended to the Deep Dive panel, so nothing is lost.
- **The list itself:** a `ul` that contains any question gets the class `qa-list`, which removes
  bullets and spaces the cards apart. Non-question items in the same list render as before.
- **Unique IDs:** IDs for `aria-controls` and `aria-labelledby` are derived per page (`qa-<n>-ref`
  and `qa-<n>-deep`).
- **The page switch:** if a page has at least one card, the plugin inserts one before the first
  `qa-list`: `<div class="qa-switch" role="group" aria-label="Show all">`, with two buttons,
  `data-qa-all="ref"` and `data-qa-all="deep"`. The `ref` button is marked pressed.

**CSS (inline via `externalResources`):** it uses Quartz's theme variables (`--lightgray`,
`--secondary`, `--highlight` and others), so light and dark mode both work.

- **Card:** a bordered, rounded box.
- **Title:** shown bold and larger.
- **Tabs:** a segmented control.
- **Panels:**
  - **Without JavaScript:** both panels show, the Deep Dive one under a small "Deep Dive"
    caption.
  - **With the script running:** `html.qa-js .qa-card[data-qa-active=ref] [data-qa-panel=deep]
{ display:none }`, and the reverse.

**Script (inline, `afterDOMReady`, module):**

- **When it runs:** on `nav` and `render`, it adds the class `qa-js` to `<html>` and attaches one
  delegated click handler to the article. It registers cleanup with `window.addCleanup`.
- **Card tab click:** sets that card's `data-qa-active` and the two `aria-selected` values.
- **Switch click:** sets every card on the page to that tab, and updates the switch's
  `aria-pressed`. Card tabs stay independent afterwards.
- **Keyboard:** Left and Right arrows move between a card's two tabs.
- **Restrictions:** it never uses `innerHTML`, never stores anything, and makes no network
  calls.

**Where the cards also appear:** popovers and reader mode render the same HTML, so cards show
there too. The table of contents is unchanged, because it's built from the headings.

### 3. Index: `scripts/topic-index.mjs`

The index uses the same pattern as `scripts/credits.mjs`. It runs during the Vercel build, before
the credits script, and writes into the build workspace only; the output is never committed.

- **Command:** `node scripts/topic-index.mjs` is a dry run that prints the index.
  `--write`, or `VERCEL=1`, writes it.
- **Input:** every `*.md` in `content/01-System-Design/` except `index.md`.
- **Order:** front matter `order:` (a number) if present, otherwise by title. That lets the Owner
  fix the order of the 28 pages later.
- **Output:** it replaces the block between `<!-- topic-index:start -->` and
  `<!-- topic-index:end -->` in `content/01-System-Design/index.md` with:

  ```markdown
  ## [[system-design|System Design Fundamentals]]

  - **Design Scope and Paradigms**
    - System Analysis vs. System Design
    - High-Level Design (HLD) vs. Low-Level Design (LLD) …
  - **Core Performance and Scaling Trade-Offs**
    - …
  ```

  - **Page entries:** one `##` per page, linking to it with its title.
  - **Categories:** a bold item for each `###` heading.
  - **Questions:** under each category, the question titles that match the card rule. Each
    title is the text of the question's leading `**…**`, with Markdown stripped.
  - **Exclusions:** headings and questions inside code fences are ignored. Pages with no
    questions are listed by title only.
  - **Pages without categories:** if a page has questions but no `###` categories, they're
    listed directly under the page.

- **Committed `index.md`:** title **System Design**, a one-line intro, then the two markers with a
  placeholder line between them. The placeholder is what a local build shows unless you run
  `--write`.
- **Build command** (`vercel.json`): `node scripts/topic-index.mjs && node scripts/credits.mjs &&
npx quartz plugin install && npx quartz build && cp -r static-root/. public/`
- **Testing:** the parsing (`parseTopics(markdown)` and `renderIndex(pages)`) is exported and
  tested with `node --test "scripts/test/*.test.mjs"`, using inline fixtures. The tests cover:
  - a regular question
  - a loose list
  - `Beginner Deep Dive` and `Deep Dive` labels
  - a question inside a code fence (ignored)
  - a question that's missing its Interview Reference (not a question)
  - CRLF line endings
  - ordering by `order:` and by title

### 4. CMS (`static-root/admin/config.yml`)

- **Collections:** keep only one, renamed to `system-design` (label **System Design**, folder
  `content/01-System-Design`). Remove the other three. The existing anchors (`&notes_only`,
  `&fixed_slug`, `&note_fields`) move onto this collection.
- **Body template:** updated to §5.
- **`order` field:** a new optional `order` number field (hint: "Position in the System Design
  index; lower comes first").
- **Description:** mentions the Interview Reference / Deep Dive pattern.

### 5. New note template

Used in the CMS default body, `content/templates/interview-note.md` and `docs/GEMINI-PROMPT.md`.

```markdown
## Summary

2–4 lines an interviewee can recite.

## Trade-offs

| Option | Pros | Cons | When to use |
| ------ | ---- | ---- | ----------- |
|        |      |      |             |

## Questions

### Category name

- **The question or concept**
  - **Interview Reference:** The short answer to say in the interview.
  - **Deep Dive:** The longer explanation, with examples.

## Diagram

…mermaid…

## Bottlenecks

- Scaling limits and failure modes.

## Curveball Q&A

**Q:** A tricky follow-up question.
**A:** The answer.

## Related

- [[Other Note]]
```

### 6. Lint (`scripts/lint-notes.mjs`, advisory)

- **Required headings:** `Summary`, `Trade-offs`, `Diagram`, `Bottlenecks`, `Curveball Q&A`,
  `Related`. `Questions` is recommended but not required, because the existing note has its
  questions under Trade-offs.
- **`TL;DR`:** a note that still has `## TL;DR` gets the message "rename to `## Summary`".
- **Placeholders:** new placeholders added, matching the template.
- **Whole-note code fence:** a new warning if the body's first non-blank line opens a code fence
  that closes on its last non-blank line. That catches the paste mistake from PR #7.
- **Collection list:** wherever the script lists the domain folders, it now names only
  `01-System-Design`.

### 7. Docs

- **SCOPE.md v1.5** (scope change, Owner approval = merging the PR):
  - §5.1 and AD-09: one domain.
  - New **AD-20** for the cards plugin and the index script.
  - F-rows: the template now has Summary and Questions.
  - N-02: note the ~3 KB inline script.
  - A changelog row.
- **docs/CONTRIBUTING.md:** how to write questions, and the template.
- **docs/GEMINI-PROMPT.md:**
  - The template and labels, including `Deep Dive:`.
  - Gemini must not wrap the output in a fence, or the fence instruction is made clearer.
- **docs/RUNBOOK.md:**
  - Adding a page: just add it; the index builds itself. Use `order:` for position.
  - Where the plugin lives.
  - What to do if cards don't render.

## Rollout

1. **One branch,** `feat/system-design-cards`, with one commit per part: reset, plugin, index,
   CMS/template/lint, docs.
2. **Local checks:**
   - `node --test "scripts/test/*.test.mjs"` shows `fail 0`.
   - `node scripts/topic-index.mjs` prints the expected index.
   - `npx quartz build` passes, apart from the two known native-binding errors.
   - The built HTML of `/01-system-design/system-design` contains `qa-card` and exactly one
     `qa-switch`.
   - `public/01-system-design/index.html` lists the categories and questions after a local
     `--write` run, followed by `git checkout -- content`.
3. **Push and open the PR.** The Owner opens the protected Vercel preview and checks the items
   below, then merges.
   - The Explorer shows only System Design.
   - The cards and both kinds of toggle work.
   - The index is correct.
   - Dark mode works.
4. **Main risk:** the local plugin may not install on Vercel, because `quartz plugin install`
   symlinks local plugins. **Fallback:** reference the same folder as a Git subdir source of
   this repo (`source: { repo: https://github.com/venkatesh-mpro/viper-notes.git, subdir:
plugins/qa-cards }`). That installs through Quartz's normal Git path. The builder checks the
   preview build log for `QaCards` either way.

## Left to the builder

- Exact styling within the theme variables: spacing, radius, tab look.
- The plugin's `order` number, if 95 sits wrong relative to LaTeX or syntax highlighting.
- Whether the build needs `dist/` committed or can use a plain `index.js` entry.

# Viper Glass UI: design

| | |
|---|---|
| **Status** | Owner said "go with the most glass look … DO THE BEST" (2026-12-12): every call below is the builder's, made on that instruction. |
| **Builds on** | [System Design cards](2026-12-12-system-design-cards-design.md) (AD-20) |
| **Scope change** | SCOPE.md v1.6: AD-21, F-28/F-29 updated, F-30, F-31, N-02 |

## 1. What the Owner asked for

1. Questions on the System Design index link to their card.
2. A floating progress bar that moves as you scroll, and that also holds the page-wide **Interview Reference / Deep Dive** switch.
3. A full UI revamp: glassmorphism; separate font family, size and colour for headings, questions, answers and toggles, in light and dark; question boxes, diagrams and tables (and table headings) restyled; smooth transitions and animations wherever possible; phones supported; the graph revisited.
4. The properties box (tags, aliases) closed by default.
5. Reading time that reflects the chosen view instead of one 23-minute figure for both.
6. No links to removed notes (Related listed Blue-Green Deployment and other deleted pages).

The Owner mostly reads on a PC, rarely on a phone, and wants the strongest glass look. Performance on phones is explicitly not a constraint.

## 2. Goals, non-goals, anti-goals

- **Goals:** a striking, consistent glass look in both themes; long answers stay comfortable to read; everything the cards could do still works (keyboard, no-JS fallback, popovers, reader mode, SPA navigation).
- **Non-goals:** new content features (study mode, search filters); changing note content; a different CMS template.
- **Anti-goals:** text that is hard to read on glass; a theme that breaks Quartz's search, graph or mobile explorer overlays; anything that needs a build step, an npm package, a service or reader storage.

## 3. Approaches considered

| Approach | Trade-off | Verdict |
|---|---|---|
| A. Keep the Obsidian default theme (`@quartz-themes/core`) and override it | 330 KB of theme CSS on every page, in a layer whose rules leak into ours | Rejected |
| B. Swap in a community glass theme through `@quartz-themes/core` | Downloaded at build time, written for Obsidian's markup, little control over cards | Rejected |
| **C. Own theme in `quartz/styles/custom.scss` on Quartz's base styles; card, bar, index and link behaviour in `plugins/qa-cards`** | Most code to write; full control, lighter pages, no new dependency | **Chosen** |

`custom.scss` is Quartz's supported place for site CSS (the one file under `quartz/` the repo may edit). It is emitted unlayered, after `@layer quartz-base`, so it wins without `!important`.

## 4. Design system

### 4.1 Glass recipe

- **Background:** a fixed aurora (four soft radial blobs) on a deep navy (dark) or pale periwinkle (light) base, drifting slowly (45 s loop), plus a faint SVG grain.
- **Frosted panels:** translucent fill, `backdrop-filter: blur() saturate()`, a 1 px gradient rim that catches light, a soft drop shadow and an inner top highlight.
- **Containing blocks:** a backdrop filter on an element traps `position: fixed` children. Quartz keeps fixed overlays inside the sidebars: search, the global graph and the mobile explorer. So the sidebars and the centre sheet get their frost from a `::before` layer, never from the element itself. The floating bar is moved to `<body>` by its script.
- **Layering:** the aurora sits behind everything. Above it are the frosted panels: the left sidebar, the centre sheet, the right sidebar's widgets, the floating bar, popovers, search and the graph overlay. On the sheet sit glass tiles (cards, tables, diagram, callouts, code) with tint, rim and shadow.

### 4.2 Colour tokens

| Token | Dark | Light |
|---|---|---|
| Base background | `#060918` | `#eef1fb` |
| Text, strong (headings, questions) | `#f4f6ff` | `#0e1430` |
| Text (answers, body) | `#c8cee6` | `#333a5c` |
| Text, muted (meta, captions) | `#8f97b9` | `#5f6789` |
| Interview Reference accent | `#22d3ee` | `#0e7490` (text) / `#0891b2` (fills) |
| Deep Dive accent | `#a78bfa` | `#7c3aed` |
| Links | `#8ab4ff` | `#2557d6` |

Quartz's own colour variables (`light`, `dark`, `secondary`, …) are set to match in `quartz.config.yaml`, so built-in components follow the theme. Contrast for body text is about 10:1 in both modes, and for muted text at least 4.5:1.

The **graph** uses three identity colours, validated with the dataviz palette checker (all pairs, CVD and normal-vision floors):

| Role | Dark | Light |
|---|---|---|
| Pages (and visited pages) | `#8f7cf0` | `#7c3aed` |
| The current page | `#0d9fc0` | `#0891b2` |
| Tags (drawn as rings: shape is a second cue) | `#e2588f` | `#e11d74` |

Labels and lines use text tokens.

### 4.3 Typography (one family per role)

| Role | Family | Size | Weight | Colour |
|---|---|---|---|---|
| Page title | Plus Jakarta Sans | `clamp(2rem, 1.3rem + 2.2vw, 2.9rem)` | 800 | accent gradient |
| Section heading (h2) | Plus Jakarta Sans | 1.6rem | 700 | text strong |
| Category heading (h3) | Plus Jakarta Sans | 1.2rem | 700 | text strong, gradient marker |
| Question (card title) | Plus Jakarta Sans | 1.075rem | 600 | text strong |
| Answer and body text | Inter | 0.98rem (answers) / 1.02rem (body), line height 1.72 | 400 | text |
| Toggles and the bar | Inter | 0.8rem, letter spacing 0.01em | 600 | muted, white or ink when active |
| Code | JetBrains Mono | 0.88em | 400 / 600 | text |

All three load from Google Fonts through Quartz's `typography` config, with explicit weights.

### 4.4 Components

- **Question card:** a glass tile with the question number in a badge (`01`, `02`, …), the question, a link-icon anchor shown on hover, and a segmented control whose highlight slides between the two tabs. The panel fades in on change. The card's rim and badge take the accent colour of the active view (cyan or violet). Hovering lifts the card. On a phone the two tabs split the width.
- **Tables:** a glass container that scrolls sideways on small screens. Column headings get a tinted gradient band with small uppercase letter-spaced labels. Rows show on hover, and the first column is emphasised.
- **Diagram (Mermaid):** a glass panel with themed node, edge and label colours from the same tokens.
- **Properties box:** collapsed by default (`note-properties` option `collapsed: true`), styled as a small glass disclosure.
- **Related:** live links become glass chips. Links to pages that don't exist are dropped (see §5.5).
- **Graph:** a glass tile, 240 px tall, with the palette above. Local graph depth 2 with hover focus; the global graph uses the radial layout on a frosted overlay.

### 4.5 Motion

| Where | What |
|---|---|
| Background | the aurora drifts slowly |
| Page load and SPA navigation | the content fades and rises (Web Animations API, 420 ms) |
| Cards | rise into view as you scroll (CSS scroll-driven animation where supported, nothing elsewhere) |
| Tabs and the bar's switch | the highlight slides, the panel fades in |
| Cards, links, explorer items | hover lift and glow, animated link underline |
| Theme switch | colours cross-fade |
| Arriving at a card from the index | the card pulses a ring |

Everything is off under `prefers-reduced-motion: reduce`.

### 4.6 Responsive

Quartz's breakpoints stay as they are: phone below 800 px, tablet 800–1200 px, desktop above.

- **Phone:** the header row becomes a glass bar, and the sheet goes edge to edge with smaller padding. The floating bar spans the width with short labels ("Interview", "Deep Dive").
- **Tablet:** the right sidebar's widgets wrap below the sheet as tiles.

## 5. Behaviour

### 5.1 Card anchors and index links

- Every card gets `id="q-<slug>"`. The slug is the question's text, lower-cased, with everything that isn't a–z or 0–9 turned into hyphens, capped at 80 characters. Accents are stripped first.
- A repeated question on the same page gets `-2`, `-3`, …, in document order.
- `cardSlug()` is exported by the plugin, and `scripts/topic-index.mjs` imports it, so the index and the cards can't disagree. Markdown is cleaned to text first (links, wikilinks, emphasis, code ticks, entities), and smart quotes and dashes vanish in the slug on both sides.
- The index writes each question as `[[01-System-Design/<page>#q-<slug>|Question]]`. In the label, `|` becomes `/`, `[ ]` become `( )`, and `#` becomes `＃`, because Quartz's wikilink syntax forbids them.
- The generated block is wrapped in raw `<div class="topic-index">` … `</div>` lines. The plugin replaces that block with a "topic map": per page, a glass section with its link, its counts and a grid of category tiles listing the question links.
- Cards have `scroll-margin-top`. Arriving with `#q-…` (from the index, a pasted link or a card's own anchor) pulses the card.

### 5.2 Floating bar (replaces the inline "Show all" switch)

- Built at build time as `div.qa-dock` at the end of the article, only on pages with cards. Its script moves it to `<body>`.
- **Contents:** a progress track with a fill, "Q 7/18" (the question in view), the percent read, the segmented page-wide switch, and "≈ N min left".
- **Progress** is the share of the article scrolled past, updated on scroll through `requestAnimationFrame`.
- **The switch** sets every card once (as before). It then reflects reality: Interview Reference when every card shows it, Deep Dive when every card does, neither pressed ("mixed") otherwise.
- **Keyboard:** `I` and `D` set every card, except while typing in a field or with a modifier held. Arrow keys still move between a card's tabs.
- **Hidden** without JavaScript, inside popovers and when printing.

### 5.3 Reading time per view

- At build time the plugin counts words: each card's question plus its Interview Reference, its question plus its Deep Dive, and the rest of the page. Mermaid source is left out of the count.
- These go into `data-qa-words-*` attributes. The script works out minutes at 200 words a minute, the rate Quartz's own reading time uses. This page comes to about 10 minutes for Interview Reference and 19 for Deep Dive.
- The header's "N min read" follows the cards' current state: all Interview Reference, all Deep Dive, or any mix. Its tooltip shows both totals.
- The bar shows the minutes left: the current view's minutes times the share still unread.
- Without JavaScript the header keeps Quartz's figure, which is right because both answers show.

### 5.4 Properties box

`collapsed: true` on `@quartz-community/note-properties`. A note can still override it with `quartz-properties-collapse`.

### 5.5 Links to pages that don't exist

- Quartz's Links step (order 60) marks them `a.internal.broken`. The plugin runs later (order 95) and:
  - in prose, replaces each with its text, plus a dotted underline and a "Not written yet" tooltip, so sentences still read;
  - under **Related**, drops them. If only links and separators were there, the live links become chips. If nothing is left, the Related heading and its table-of-contents entry are removed.
- Nothing is deleted from the notes. When one of the 27 upcoming pages matches a link, the link comes back on the next deploy.

## 6. No JavaScript, print, accessibility

- **No JavaScript:** both answers show with captions; no switch and no bar.
- **Print:** both answers show, and the sidebars and the bar are hidden.
- **ARIA:** tabs keep their tab/tabpanel roles. The bar's buttons use `aria-pressed`, and the progress track is a `progressbar` with `aria-valuenow`.
- **Focus:** focus rings use the accent colours. Contrast is checked in both themes.

## 7. Files

| File | Change |
|---|---|
| `quartz.config.yaml` | Fonts with weights; colour variables; `@quartz-themes/core` disabled; `note-properties` collapsed; graph options; folder pages keep the right sidebar |
| `quartz/styles/custom.scss` | The site-wide glass theme (§4) |
| `plugins/qa-cards/dist/index.js` | Card anchors and numbers, word counts, floating bar, topic map, links to missing pages, new CSS and script |
| `scripts/topic-index.mjs` | Question links; wrapper div; imports `anchorIds` and `markdownToText` from the plugin |
| `scripts/test/*.test.mjs` | Tests for the above |
| `SCOPE.md`, `docs/RUNBOOK.md`, `docs/CONTRIBUTING.md`, `README.md` | v1.6, troubleshooting, editor notes |

## 8. Verification

- Unit tests (`node --test "scripts/test/*.test.mjs"`).
- A local build, then headless Edge at 1440×900, 1024×768 and 390×844 in both themes: the System Design page, the index, the home page and a 404.
- **Interactions to check:**
  - the bar's switch, then a single card, then the mixed state
  - the `I` and `D` keys and the arrow keys
  - the progress and minutes changing on scroll
  - the reading time changing with the switch
  - index link → card with the pulse
  - search overlay, global graph overlay and popovers
  - reader mode, SPA navigation away and back
  - no console errors
- The Vercel preview build must pass. With `CI=1`, a plugin that fails to load fails the build.

## 9. Decisions made while building

Found during the local build and screenshot checks; each is the builder's call.

- **Question weight 600, normal tracking.** Plus Jakarta Sans 650 fell back to 700 and looked cramped at card size; 600 is a loaded weight and reads better in long questions.
- **Graph without tag nodes** (`showTags: false`). No note has tags, and the generated tags page showed as a stray dot in the global graph. The tag colour stays in the tokens for when tags are used.
- **Folder pages keep the right sidebar** (the `folder` layout no longer empties it), so the index has the graph and backlinks instead of an empty column.
- **The index block arrives parsed.** Quartz turns the `<div class="topic-index">` block into a real element, so the plugin reads that form (and still accepts the raw form).
- **Links to missing pages leave the page's links too** (`file.data.links`), so the graph, backlinks and search index don't keep them. Links that opt out of the router, such as `/admin/`, stay normal links (not dimmed).
- **Curveball labels need the colon** (`**Q:**`, `**A:**`, or the colon right after the bold), so a bold "A" inside a question is not taken for an answer.
- **Bar counter** starts at `0/N` and counts a card once its top passes a line at 30% of the window (at most 240 px), so a card opened from the index is the current one.
- **Card highlight** waits for the scroll to the card to finish, then lights the card for about 2 seconds.
- **Phones:** short tab labels ("Interview") under 560 px, an icon-only search button under 480 px, the site name on one line, and the open explorer as a frosted sheet above the bar.
- **Overlays:** the global graph lifts its column above the page and the bar while open; link previews use an opaque surface, because Quartz's fade-in animation stops their blur from working.
- **Diagram controls:** the expand button and the zoom buttons sit together as one glass pill in the corner.
- **404:** a centred sheet, since that page has no sidebars.

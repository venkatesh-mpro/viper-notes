// Tests for the System Design topic index (scripts/topic-index.mjs, AD-20).
import { test } from "node:test"
import assert from "node:assert/strict"
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import {
  parseTopics,
  renderIndex,
  insertIndex,
  buildIndex,
  linkLabel,
  START,
  END,
} from "../topic-index.mjs"
import { transformTree } from "../../plugins/qa-cards/dist/index.js"

const page = (body, fm = "title: Caching") => `---\n${fm}\ndate: 2026-12-12\n---\n\n${body}\n`

const Q = (title, indent = "") =>
  [
    `${indent}- **${title}**`,
    `${indent}  - **Interview Reference:** Short.`,
    `${indent}  - **Deep Dive:** Long.`,
  ].join("\n")

test("finds categories and questions", () => {
  const r = parseTopics(
    page(
      `## Questions\n### Basics\n${Q("What is a cache?")}\n${Q("Why TTL?")}\n### Eviction\n${Q("LRU vs LFU")}`,
    ),
  )
  assert.equal(r.title, "Caching")
  assert.deepEqual(r.categories, [
    { name: "Basics", questions: ["What is a cache?", "Why TTL?"] },
    { name: "Eviction", questions: ["LRU vs LFU"] },
  ])
})

test("accepts Beginner Deep Dive, colon outside the bold, and loose lists", () => {
  const md = page(
    [
      "### A",
      "- **One**",
      "",
      "  - **Interview Reference**: short",
      "",
      "  - **Beginner Deep Dive:** long",
    ].join("\n"),
  )
  assert.deepEqual(parseTopics(md).categories, [{ name: "A", questions: ["One"] }])
})

test("ignores an item without both answers", () => {
  const md = page(
    ["### A", "- **Only reference**", "  - **Interview Reference:** x", "- **Plain bullet**"].join(
      "\n",
    ),
  )
  assert.deepEqual(parseTopics(md).categories, [])
})

test("ignores questions inside code fences", () => {
  const md = page(["### A", "````markdown", Q("Inside a fence"), "````", Q("Outside")].join("\n"))
  assert.deepEqual(parseTopics(md).categories, [{ name: "A", questions: ["Outside"] }])
})

test("handles CRLF and non-breaking-space indentation", () => {
  const md = page(
    ["### A", "- **Q1**", "  - **Interview Reference:** x", "  - **Deep Dive:** y"].join("\r\n"),
  )
  assert.deepEqual(parseTopics(md).categories, [{ name: "A", questions: ["Q1"] }])
})

test("questions before any ### heading have no category; ## ends a category", () => {
  const md = page([Q("Top"), "### Cat", Q("In cat"), "## Bottlenecks", Q("After")].join("\n"))
  assert.deepEqual(parseTopics(md).categories, [
    { name: null, questions: ["Top"] },
    { name: "Cat", questions: ["In cat"] },
    { name: null, questions: ["After"] },
  ])
})

test("reads a numeric order", () => {
  assert.equal(parseTopics(page("", "title: X\norder: 3")).order, 3)
  assert.equal(parseTopics(page("", "title: X\norder: soon")).order, undefined)
})

test("renders pages sorted by order, then title, with questions linked to their cards", () => {
  const md = renderIndex([
    { slug: "b", title: "Beta", categories: [] },
    { slug: "a", title: "alpha", categories: [{ name: "C", questions: ["Q one?", "Q *two*"] }] },
    { slug: "z", title: "Zed", order: 1, categories: [{ name: null, questions: ["Top"] }] },
  ])
  assert.equal(
    md,
    [
      '<div class="topic-index">',
      "",
      "## [[01-System-Design/z|Zed]]",
      "",
      "- [[01-System-Design/z#q-top|Top]]",
      "",
      "## [[01-System-Design/a|alpha]]",
      "",
      "- **C**",
      "  - [[01-System-Design/a#q-q-one|Q one?]]",
      "  - [[01-System-Design/a#q-q-two|Q two]]",
      "",
      "## [[01-System-Design/b|Beta]]",
      "",
      "</div>",
      "",
    ].join("\n"),
  )
})

test("anchors restart per page and number repeats like the cards do", () => {
  const md = renderIndex([
    {
      slug: "p",
      title: "P",
      categories: [
        { name: "A", questions: ["Same?"] },
        { name: "B", questions: ["Same?", "Other"] },
      ],
    },
    { slug: "r", title: "R", categories: [{ name: null, questions: ["Same?"] }] },
  ])
  assert.match(md, /\[\[01-System-Design\/p#q-same\|Same\?\]\]/)
  assert.match(md, /\[\[01-System-Design\/p#q-same-2\|Same\?\]\]/)
  assert.match(md, /\[\[01-System-Design\/r#q-same\|Same\?\]\]/)
})

test("labels drop the characters a wikilink can't hold", () => {
  assert.match(
    renderIndex([{ slug: "s", title: "A | B", categories: [] }]),
    /\[\[01-System-Design\/s\|A \/ B\]\]/,
  )
  assert.equal(linkLabel("C# [beta] a|b `code`"), "C＃ (beta) a/b code")
  const md = renderIndex([{ slug: "s", title: "S", categories: [{ name: null, questions: ["Why C#?"] }] }])
  assert.match(md, /\[\[01-System-Design\/s#q-why-c\|Why C＃\?\]\]/)
})

test("the empty index still has the wrapper", () => {
  assert.equal(
    renderIndex([]),
    ['<div class="topic-index">', "", "_No System Design pages yet._", "", "</div>", ""].join("\n"),
  )
})

test("inserts between the markers, or appends them", () => {
  const hub = `---\ntitle: S\n---\nIntro\n\n${START}\nold\n${END}\n\nOutro\n`
  assert.equal(
    insertIndex(hub, "NEW"),
    `---\ntitle: S\n---\nIntro\n\n${START}\nNEW\n${END}\n\nOutro\n`,
  )
  assert.equal(insertIndex("Intro\n", "NEW"), `Intro\n\n${START}\nNEW\n${END}\n`)
})

test("buildIndex reads the folder and skips index.md", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "topic-index-"))
  mkdirSync(path.join(dir, "01-System-Design"))
  writeFileSync(path.join(dir, "01-System-Design", "index.md"), page(Q("Hub question")))
  writeFileSync(
    path.join(dir, "01-System-Design", "caching.md"),
    page(`### Basics\n${Q("What is a cache?")}`),
  )
  writeFileSync(path.join(dir, "01-System-Design", "untitled.md"), "# no front matter\n")
  assert.equal(
    buildIndex(dir),
    [
      '<div class="topic-index">',
      "",
      "## [[01-System-Design/caching|Caching]]",
      "",
      "- **Basics**",
      "  - [[01-System-Design/caching#q-what-is-a-cache|What is a cache?]]",
      "",
      "## [[01-System-Design/untitled|untitled]]",
      "",
      "</div>",
      "",
    ].join("\n"),
  )
})

test("an index link and its card get the same anchor", () => {
  // The card side, as the plugin builds it from the rendered title (smart quotes, no markup).
  const el = (tagName, properties = {}, children = []) => ({ type: "element", tagName, properties, children })
  const t = (value) => ({ type: "text", value })
  const titleMd = 'Architectural `-ilities` and *real* "Tail at Scale" with max_conn'
  const rendered = "Architectural -ilities and real “Tail at Scale” with max_conn"
  const tree = el("root", {}, [
    el("ul", {}, [
      el("li", {}, [
        el("strong", {}, [t(rendered)]),
        el("ul", {}, [
          el("li", {}, [el("strong", {}, [t("Interview Reference:")]), t(" a")]),
          el("li", {}, [el("strong", {}, [t("Deep Dive:")]), t(" b")]),
        ]),
      ]),
    ]),
  ])
  transformTree(tree)
  const cardId = tree.children[0].children[0].properties.id
  const md = renderIndex([{ slug: "s", title: "S", categories: [{ name: null, questions: [titleMd] }] }])
  assert.match(md, new RegExp(`#${cardId}\\|`))
})

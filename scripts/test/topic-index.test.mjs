// Tests for the System Design topic index (scripts/topic-index.mjs, AD-20).
import { test } from "node:test"
import assert from "node:assert/strict"
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { parseTopics, renderIndex, insertIndex, buildIndex, START, END } from "../topic-index.mjs"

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

test("renders pages sorted by order, then title", () => {
  const md = renderIndex([
    { slug: "b", title: "Beta", categories: [] },
    { slug: "a", title: "alpha", categories: [{ name: "C", questions: ["Q"] }] },
    { slug: "z", title: "Zed", order: 1, categories: [{ name: null, questions: ["Top"] }] },
  ])
  assert.equal(
    md,
    [
      "## [[01-System-Design/z|Zed]]",
      "",
      "- Top",
      "",
      "## [[01-System-Design/a|alpha]]",
      "",
      "- **C**",
      "  - Q",
      "",
      "## [[01-System-Design/b|Beta]]",
    ].join("\n"),
  )
})

test("a | in a title does not break the wikilink", () => {
  assert.match(
    renderIndex([{ slug: "s", title: "A | B", categories: [] }]),
    /\[\[01-System-Design\/s\|A \/ B\]\]/,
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
      "## [[01-System-Design/caching|Caching]]",
      "",
      "- **Basics**",
      "  - What is a cache?",
      "",
      "## [[01-System-Design/untitled|untitled]]",
    ].join("\n"),
  )
})

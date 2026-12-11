// Tests for the question-card plugin (plugins/qa-cards, AD-20), on hand-built HTML trees that
// mirror what Quartz produces (bullet and fold-arrow spans included).
import { test } from "node:test"
import assert from "node:assert/strict"
import QaCardsDefault, {
  QaCards,
  normalizeIndent,
  matchQuestion,
  transformTree,
  toText,
} from "../../plugins/qa-cards/dist/index.js"

const el = (tagName, properties = {}, children = []) => ({
  type: "element",
  tagName,
  properties,
  children,
})
const t = (value) => ({ type: "text", value })
const bullet = () => el("span", { className: ["list-bullet"] })
const fold = () =>
  el("span", { className: ["list-collapse-indicator", "collapse-indicator"] }, [el("svg")])
const strong = (s) => el("strong", {}, [t(s)])
const li = (...kids) => el("li", {}, [bullet(), ...kids])
const ul = (...items) => el("ul", { className: ["has-list-bullet"] }, items)

const question = (
  title = "What is a cache?",
  refLabel = "Interview Reference:",
  deepLabel = "Beginner Deep Dive:",
) =>
  li(
    fold(),
    strong(title),
    t("\n"),
    ul(
      li(strong(refLabel), t(" Short answer.")),
      li(fold(), strong(deepLabel), t(" Long answer:"), ul(li(t("detail")))),
    ),
  )

const find = (node, pred, out = []) => {
  if (pred(node)) out.push(node)
  for (const c of node.children ?? []) find(c, pred, out)
  return out
}
const byClass = (tree, c) =>
  find(tree, (n) => n.type === "element" && (n.properties?.className ?? []).includes(c))

test("the plugin is the default export and has the expected hooks", () => {
  assert.equal(QaCardsDefault, QaCards)
  const p = QaCards()
  assert.equal(p.name, "QaCards")
  assert.equal(typeof p.textTransform, "function")
  assert.equal(p.htmlPlugins().length, 1)
  const res = p.externalResources()
  assert.equal(res.css.length, 1)
  assert.equal(res.js[0].loadTime, "afterDOMReady")
  assert.doesNotMatch(res.js[0].script, /innerHTML|localStorage|fetch\(/)
})

test("normalizeIndent turns leading non-breaking spaces into spaces only", () => {
  assert.equal(normalizeIndent("- a\n  - b\nx y"), "- a\n  - b\nx y")
})

test("matches a question and strips the answer labels", () => {
  const parts = matchQuestion(question())
  assert.ok(parts)
  assert.equal(toText({ children: parts.title }).trim(), "What is a cache?")
  assert.equal(toText({ children: parts.ref }), "Short answer.")
  assert.match(toText({ children: parts.deep }), /^Long answer:detail$/)
})

test("accepts Deep Dive, any case, and the colon outside the bold", () => {
  const q = li(
    strong("Q"),
    ul(li(strong("interview reference"), t(": short")), li(strong("DEEP DIVE"), t(":long"))),
  )
  const parts = matchQuestion(q)
  assert.ok(parts)
  assert.equal(toText({ children: parts.ref }), "short")
  assert.equal(toText({ children: parts.deep }), "long")
})

test("accepts loose lists where content is wrapped in <p>", () => {
  const q = li(
    el("p", {}, [strong("Q")]),
    ul(
      li(el("p", {}, [strong("Interview Reference:"), t(" a")])),
      li(el("p", {}, [strong("Deep Dive:"), t(" b")])),
    ),
  )
  assert.ok(matchQuestion(q))
})

test("does not match items missing an answer, or without a bold title", () => {
  assert.equal(
    matchQuestion(li(strong("Q"), ul(li(strong("Interview Reference:"), t(" a"))))),
    null,
  )
  assert.equal(
    matchQuestion(li(t("Q"), ul(li(strong("Interview Reference:")), li(strong("Deep Dive:"))))),
    null,
  )
  assert.equal(matchQuestion(li(strong("Just bold"))), null)
})

test("transformTree makes cards, one switch, and keeps other items", () => {
  const plain = li(t("plain bullet"))
  const tree = el("root", {}, [
    el("h3", {}, [t("Cat")]),
    ul(question("Q1"), plain, question("Q2")),
    el("h3", {}, [t("Cat 2")]),
    ul(question("Q3")),
  ])
  assert.equal(transformTree(tree), 3)

  const cards = byClass(tree, "qa-card")
  assert.equal(cards.length, 3)
  assert.equal(byClass(tree, "qa-switch").length, 1)
  assert.equal(
    tree.children[1].properties.className.includes("qa-switch"),
    true,
    "switch sits before the first card list",
  )
  assert.ok(tree.children[0].tagName === "h3")

  const list = tree.children[2]
  assert.ok(list.properties.className.includes("qa-list"))
  assert.equal(list.children[1], plain, "non-question items are untouched")

  const card = cards[0]
  assert.equal(card.properties.dataQaActive, "ref")
  const tabs = find(card, (n) => n.properties?.role === "tab")
  assert.deepEqual(
    tabs.map((b) => [toText(b), b.properties.ariaSelected]),
    [
      ["Interview Reference", "true"],
      ["Deep Dive", "false"],
    ],
  )
  const panels = find(card, (n) => n.properties?.role === "tabpanel")
  assert.deepEqual(
    panels.map((p) => p.properties.dataQaPanel),
    ["ref", "deep"],
  )
  assert.equal(panels[0].properties.ariaLabelledBy, "qa-1-ref-tab")
  assert.ok(
    card.children.every((c) => !(c.properties?.className ?? []).includes("list-bullet")),
    "no bullet on the card itself",
  )
})

test("extra nested items go to the Deep Dive panel", () => {
  const q = li(
    strong("Q"),
    ul(
      li(strong("Interview Reference:"), t(" a")),
      li(strong("Deep Dive:"), t(" b")),
      li(t("extra note")),
    ),
  )
  const tree = el("root", {}, [ul(q)])
  transformTree(tree)
  const deep = find(tree, (n) => n.properties?.dataQaPanel === "deep")[0]
  assert.match(toText(deep), /extra note/)
})

test("a page without questions is left alone and gets no switch", () => {
  const tree = el("root", {}, [ul(li(strong("Category")), li(t("x")))])
  const before = JSON.stringify(tree)
  assert.equal(transformTree(tree), 0)
  assert.equal(JSON.stringify(tree), before)
})

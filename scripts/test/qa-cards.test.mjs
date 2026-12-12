// Tests for the question-card plugin (plugins/qa-cards, AD-20, AD-21), on hand-built HTML trees
// that mirror what Quartz produces (bullet and fold-arrow spans included).
import { test } from "node:test"
import assert from "node:assert/strict"
import QaCardsDefault, {
  QaCards,
  normalizeIndent,
  matchQuestion,
  transformTree,
  transformQaPairs,
  transformTopicIndex,
  transformMissingLinks,
  toText,
  cardSlug,
  anchorIds,
  markdownToText,
  countWords,
  minutesFor,
} from "../../plugins/qa-cards/dist/index.js"

const el = (tagName, properties = {}, children = []) => ({
  type: "element",
  tagName,
  properties,
  children,
})
const t = (value) => ({ type: "text", value })
const raw = (value) => ({ type: "raw", value })
const bullet = () => el("span", { className: ["list-bullet"] })
const fold = () =>
  el("span", { className: ["list-collapse-indicator", "collapse-indicator"] }, [el("svg")])
const strong = (s) => el("strong", {}, [t(s)])
const li = (...kids) => el("li", {}, [bullet(), ...kids])
const ul = (...items) => el("ul", { className: ["has-list-bullet"] }, items)
const link = (slug, label, broken = false) =>
  el(
    "a",
    {
      href: `../${slug}`,
      className: ["internal", "alias", ...(broken ? ["broken"] : [])],
      dataSlug: slug,
    },
    [t(label)],
  )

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
const hasClass = (n, c) => n.type === "element" && (n.properties?.className ?? []).includes(c)
const byClass = (tree, c) => find(tree, (n) => hasClass(n, c))

test("the plugin is the default export and has the expected hooks", () => {
  assert.equal(QaCardsDefault, QaCards)
  const p = QaCards()
  assert.equal(p.name, "QaCards")
  assert.equal(typeof p.textTransform, "function")
  assert.equal(p.htmlPlugins().length, 1)
  const res = p.externalResources()
  assert.equal(res.css.length, 1)
  assert.equal(res.js[0].loadTime, "afterDOMReady")
  const script = res.js[0].script
  assert.doesNotMatch(script, /innerHTML|localStorage|sessionStorage|fetch\(|XMLHttpRequest/)
  assert.doesNotThrow(() => new Function(script), "the client script parses")
  assert.match(script, /\{"wpm":200\}/)
  assert.match(QaCards({ wordsPerMinute: 250 }).externalResources().js[0].script, /\{"wpm":250\}/)
})

test("normalizeIndent turns leading non-breaking spaces into spaces only", () => {
  assert.equal(normalizeIndent("- a\n  - b\nx y"), "- a\n  - b\nx y")
})

test("matches a question and strips the answer labels", () => {
  const parts = matchQuestion(question())
  assert.ok(parts)
  assert.equal(toText({ children: parts.title }).trim(), "What is a cache?")
  assert.equal(parts.titleText, "What is a cache?")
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

test("cards are numbered, anchored and wired to their tabs, with one bar at the end", () => {
  const plain = li(t("plain bullet"))
  const tree = el("root", {}, [
    el("h3", {}, [t("Cat")]),
    ul(question("Q1"), plain, question("Q2")),
    el("h3", {}, [t("Cat 2")]),
    ul(question("Q3")),
  ])
  assert.equal(transformTree(tree), 3)

  const cards = byClass(tree, "qa-card")
  assert.deepEqual(
    cards.map((c) => [c.properties.id, c.properties.dataQaN]),
    [
      ["q-q1", "1"],
      ["q-q2", "2"],
      ["q-q3", "3"],
    ],
  )
  assert.deepEqual(
    byClass(tree, "qa-num").map((n) => toText(n)),
    ["01", "02", "03"],
  )
  assert.equal(byClass(cards[1], "qa-anchor")[0].properties.href, "#q-q2")
  assert.equal(byClass(tree, "qa-switch").length, 0, "the inline switch is gone")

  const docks = byClass(tree, "qa-dock")
  assert.equal(docks.length, 1)
  assert.equal(tree.children.at(-1), docks[0], "the bar is the page's last block")
  assert.equal(toText(byClass(docks[0], "qa-dock-pos-n")[0]), "0/3", "no card reached yet")
  assert.deepEqual(
    find(docks[0], (n) => n.properties?.dataQaAll).map((b) => [
      b.properties.dataQaAll,
      b.properties.ariaPressed,
    ]),
    [
      ["ref", "true"],
      ["deep", "false"],
    ],
  )

  const list = tree.children[1]
  assert.ok(list.properties.className.includes("qa-list"))
  assert.equal(list.children[1], plain, "non-question items are untouched")

  const card = cards[0]
  assert.equal(card.properties.dataQaActive, "ref")
  const tabs = find(card, (n) => n.properties?.role === "tab")
  assert.deepEqual(
    tabs.map((b) => [
      toText(byClass(b, "qa-l-long")[0]),
      b.properties.ariaSelected,
      b.properties.id,
      b.properties.ariaControls,
    ]),
    [
      ["Interview Reference", "true", "q-q1--ref-tab", "q-q1--ref"],
      ["Deep Dive", "false", "q-q1--deep-tab", "q-q1--deep"],
    ],
  )
  const panels = find(card, (n) => n.properties?.role === "tabpanel")
  assert.deepEqual(
    panels.map((p) => [p.properties.dataQaPanel, p.properties.id, p.properties.ariaLabelledBy]),
    [
      ["ref", "q-q1--ref", "q-q1--ref-tab"],
      ["deep", "q-q1--deep", "q-q1--deep-tab"],
    ],
  )
  assert.ok(
    card.children.every((c) => !(c.properties?.className ?? []).includes("list-bullet")),
    "no bullet on the card itself",
  )
})

test("repeated questions get numbered anchors", () => {
  const tree = el("root", {}, [ul(question("Same?"), question("Same?"), question("Same?"))])
  transformTree(tree)
  assert.deepEqual(
    byClass(tree, "qa-card").map((c) => c.properties.id),
    ["q-same", "q-same-2", "q-same-3"],
  )
})

test("word counts: question plus each answer, and the rest of the page without diagram source", () => {
  const tree = el("root", {}, [
    el("p", {}, [t("Four words of intro.")]),
    el("pre", {}, [el("code", { className: ["mermaid"] }, [t("flowchart LR A --> B and many more words")])]),
    ul(question("What is a cache?")),
  ])
  transformTree(tree)
  const card = byClass(tree, "qa-card")[0]
  // title 4 + "Short answer." 2
  assert.equal(card.properties.dataQaWordsRef, "6")
  // title 4 + "Long answer:" 2 + "detail" 1
  assert.equal(card.properties.dataQaWordsDeep, "7")
  assert.equal(byClass(tree, "qa-dock")[0].properties.dataQaWordsBase, "4")
})

test("countWords and minutesFor follow Quartz's reading time", () => {
  assert.equal(countWords("10k to 30k QPS — on (tuned) PostgreSQL, p99."), 8)
  assert.equal(countWords("  \n "), 0)
  assert.equal(minutesFor(0), 1)
  assert.equal(minutesFor(2001), 11)
  assert.equal(minutesFor(2001, 250), 9)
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

test("a page without questions is left alone and gets no bar", () => {
  const tree = el("root", {}, [ul(li(strong("Category")), li(t("x")))])
  const before = JSON.stringify(tree)
  assert.equal(transformTree(tree), 0)
  assert.equal(JSON.stringify(tree), before)
})

test("anchors: slugs ignore markup, quotes, accents and punctuation", () => {
  assert.equal(cardSlug("System Analysis vs. System Design"), "system-analysis-vs-system-design")
  assert.equal(cardSlug("Architectural Characteristics (“-ilities”)"), "architectural-characteristics-ilities")
  assert.equal(cardSlug("Café — p99.9 & “tail”"), "cafe-p99-9-tail")
  assert.equal(cardSlug("¿?"), "question")
  assert.equal(cardSlug("x".repeat(120)).length, 80)
  assert.deepEqual(anchorIds(["A", "B", "A"]), ["q-a", "q-b", "q-a-2"])
  assert.equal(
    markdownToText('The *real* `SELECT` [[db|Database]] [docs](https://x.y) &amp; "-ilities"'),
    'The real SELECT Database docs "-ilities"',
  )
  // Markdown title and the rendered card title give the same anchor.
  assert.equal(
    cardSlug(markdownToText('Architectural Characteristics ("-ilities")')),
    cardSlug("Architectural Characteristics (“-ilities”)"),
  )
})

// ---- topic map ----------------------------------------------------------------------------

const qlink = (anchor, label) =>
  el("a", { href: `./system-design#${anchor}`, className: ["internal", "alias"], dataSlug: "01-system-design/system-design" }, [t(label)])

test("the topic index block becomes a topic map with numbered question links", () => {
  const tree = el("root", {}, [
    el("p", {}, [t("Intro")]),
    raw('<div class="topic-index">'),
    t("\n"),
    el("div", { className: ["el-h2"] }, [el("h2", { id: "system-design" }, [link("01-system-design/system-design", "System Design")])]),
    el("div", { className: ["el-ul"] }, [
      ul(
        li(strong("Basics"), ul(li(qlink("q-a", "A?")), li(qlink("q-b", "B?")))),
        li(strong("More"), ul(li(qlink("q-c", "C?")))),
      ),
    ]),
    raw("</div>"),
    el("p", {}, [t("After")]),
  ])
  assert.equal(transformTopicIndex(tree), true)
  assert.equal(tree.children.length, 3)
  const nav = tree.children[1]
  assert.equal(nav.tagName, "nav")
  assert.ok(hasClass(nav, "ti"))
  const section = byClass(nav, "ti-page")[0]
  assert.equal(find(section, (n) => n.tagName === "h2")[0].properties.id, "system-design")
  assert.deepEqual(byClass(section, "ti-meta")[0].children.map(toText), ["3 questions", "2 categories"])
  assert.deepEqual(byClass(section, "ti-cat-name").map(toText), ["Basics", "More"])
  assert.deepEqual(byClass(section, "ti-cat-count").map(toText), ["2", "1"])
  const links = byClass(section, "ti-link")
  assert.deepEqual(
    links.map((a) => [a.properties.href, toText(byClass(a, "ti-n")[0]), toText(byClass(a, "ti-q")[0])]),
    [
      ["./system-design#q-a", "01", "A?"],
      ["./system-design#q-b", "02", "B?"],
      ["./system-design#q-c", "03", "C?"],
    ],
  )
  assert.ok(links[0].properties.className.includes("internal"), "Quartz link classes are kept")
})

test("without the wrapper the hub is left alone", () => {
  const tree = el("root", {}, [el("p", {}, [t("placeholder")])])
  assert.equal(transformTopicIndex(tree), false)
  assert.equal(tree.children.length, 1)
})

test("the empty index keeps its message inside the map", () => {
  const tree = el("root", {}, [raw('<div class="topic-index">'), el("p", {}, [t("No pages yet.")]), raw("</div>")])
  assert.equal(transformTopicIndex(tree), true)
  assert.equal(toText(tree.children[0]), "No pages yet.")
})

test("the topic index also works as Quartz really hands it over: a parsed div.topic-index", () => {
  // Quartz parses the raw `<div class="topic-index">` block into an element (inside an el-div).
  const tree = el("root", {}, [
    el("p", {}, [t("Intro")]),
    el("div", { className: ["el-div"] }, [
      el("div", { className: ["topic-index"] }, [
        t("\n"),
        el("h2", { id: "system-design" }, [link("01-system-design/system-design", "System Design")]),
        t("\n"),
        ul(li(strong("Basics"), ul(li(qlink("q-a", "A?")), li(qlink("q-b", "B?"))))),
      ]),
    ]),
  ])
  assert.equal(transformTopicIndex(tree), true)
  assert.equal(byClass(tree, "topic-index").length, 0, "the wrapper is replaced")
  const nav = byClass(tree, "ti")[0]
  assert.equal(nav.tagName, "nav")
  assert.deepEqual(byClass(nav, "ti-cat-name").map(toText), ["Basics"])
  assert.deepEqual(
    byClass(nav, "ti-link").map((a) => a.properties.href),
    ["./system-design#q-a", "./system-design#q-b"],
  )
})

// ---- links to missing pages ---------------------------------------------------------------

const relatedSection = (...links) => [
  el("div", { className: ["el-h2"] }, [el("h2", { id: "related" }, [t("Related")])]),
  el("div", { className: ["el-ul"] }, [
    ul(li(...links.flatMap((l, i) => (i ? [t(" · "), l] : [l])))),
  ]),
]

test("in prose, a link to a missing page becomes text; live links stay", () => {
  const tree = el("root", {}, [
    el("p", {}, [t("Use "), link("database-sharding", "Database Sharding", true), t(" or "), link("caching", "Caching")]),
  ])
  const r = transformMissingLinks(tree)
  assert.equal(r.unlinked, 1)
  const pending = byClass(tree, "link-pending")
  assert.equal(pending.length, 1)
  assert.equal(toText(pending[0]), "Database Sharding")
  assert.equal(find(tree, (n) => n.tagName === "a").length, 1)
  assert.equal(toText(tree), "Use Database Sharding or Caching")
})

test("Related keeps live links as chips and drops missing ones", () => {
  const tree = el("root", {}, [
    el("p", {}, [t("Body")]),
    ...relatedSection(link("a", "Alpha", true), link("b", "Beta"), link("c", "Gamma", true), link("d", "Delta")),
  ])
  const r = transformMissingLinks(tree)
  assert.equal(r.related, "chips")
  const chips = byClass(tree, "related-chips")
  assert.equal(chips.length, 1)
  assert.deepEqual(find(chips[0], (n) => n.tagName === "a").map(toText), ["Beta", "Delta"])
  assert.equal(byClass(tree, "link-pending").length, 0, "nothing pending is left under Related")
  assert.doesNotMatch(toText(tree), /Alpha|Gamma|·/)
})

test("Related with only missing links is removed, with its contents entry", () => {
  const file = { data: { toc: [{ depth: 0, text: "Summary", slug: "summary" }, { depth: 0, text: "Related", slug: "related" }] } }
  const tree = el("root", {}, [
    el("p", {}, [t("Body")]),
    ...relatedSection(link("a", "Alpha", true), link("b", "Beta", true)),
  ])
  const r = transformMissingLinks(tree, file)
  assert.equal(r.related, "removed")
  assert.equal(tree.children.length, 1)
  assert.deepEqual(file.data.toc.map((e) => e.slug), ["summary"])
})

test("Related stops at the Credits callout the deploy build appends", () => {
  const callout = el("div", { className: ["el-blockquote"] }, [
    el("blockquote", { className: ["callout", "quote"] }, [el("p", {}, [t("Created by "), strong("Someone")])]),
  ])
  const tree = el("root", {}, [...relatedSection(link("a", "Alpha", true), link("b", "Beta")), callout])
  const r = transformMissingLinks(tree)
  assert.equal(r.related, "chips")
  assert.equal(tree.children.at(-1), callout, "the credits stay")
  assert.match(toText(tree), /Created by Someone/)
})

test("a Related section with prose is not rebuilt; its missing links become text", () => {
  const tree = el("root", {}, [
    ...relatedSection(link("a", "Alpha", true)),
    el("p", {}, [t("See also the "), link("b", "Beta"), t(" chapter for context.")]),
  ])
  const r = transformMissingLinks(tree)
  assert.equal(r.related, "none")
  assert.equal(byClass(tree, "related-chips").length, 0)
  assert.equal(byClass(tree, "link-pending").length, 1)
})

test("missing targets leave the page's outgoing links (graph, backlinks, search index)", () => {
  const file = { data: { links: ["database-sharding", "caching", "blue-green-deployment"] } }
  const tree = el("root", {}, [
    el("p", {}, [t("Use "), link("database-sharding", "Database Sharding", true), t(" or "), link("caching", "Caching")]),
    ...relatedSection(link("blue-green-deployment", "Blue-Green", true), link("caching", "Caching")),
  ])
  const r = transformMissingLinks(tree, file)
  assert.deepEqual(file.data.links, ["caching"])
  assert.deepEqual(r.dropped.sort(), ["blue-green-deployment", "database-sharding"])
})

test("a link to a fixed route (data-router-ignore, like /admin/) stays a normal link", () => {
  const admin = el(
    "a",
    {
      href: "./admin/",
      dataRouterIgnore: "",
      dataNoPopover: "",
      className: ["internal", "internal-link", "alias", "broken"],
      "data-slug": "admin/index",
    },
    [t("/admin")],
  )
  const file = { data: { links: ["01-system-design/", "admin/"] } }
  const tree = el("root", {}, [el("p", {}, [t("Editors sign in at "), admin, t(".")])])
  const r = transformMissingLinks(tree, file)
  assert.equal(r.unlinked, 0)
  const a = find(tree, (n) => n.tagName === "a")[0]
  assert.equal(a, admin, "still the same link")
  assert.deepEqual(a.properties.className, ["internal", "internal-link", "alias"], "not dimmed")
  assert.equal(a.properties["data-slug"], undefined, "Quartz's later missing-page check skips it")
  assert.deepEqual(file.data.links, ["01-system-design/"])
})

test("a broken link with an absolute path is not treated as a missing note", () => {
  const api = el("a", { href: "/api/github", className: ["internal", "broken"], dataSlug: "api/github" }, [t("API")])
  const tree = el("root", {}, [el("p", {}, [api])])
  assert.equal(transformMissingLinks(tree).unlinked, 0)
  assert.equal(find(tree, (n) => n.tagName === "a").length, 1)
})

// ---- Curveball pairs ------------------------------------------------------------------------

test("a **Q:** … **A:** paragraph becomes one Q/A tile", () => {
  const tree = el("root", {}, [
    el("div", { className: ["el-p"] }, [
      el("p", {}, [strong("Q:"), t(" Why is p99 high?"), el("br"), t("\n"), strong("A:"), t(" Queueing delay.")]),
    ]),
  ])
  assert.equal(transformQaPairs(tree), 1)
  const pair = byClass(tree, "qa-pair")[0]
  assert.ok(pair, "tile made")
  assert.equal(toText(byClass(pair, "qa-pair-q")[0]), "QWhy is p99 high?")
  assert.equal(toText(byClass(pair, "qa-pair-a")[0]), "AQueueing delay.")
})

test("a Q paragraph followed by an A paragraph (colon after the bold) becomes one tile", () => {
  const tree = el("root", {}, [
    el("div", { className: ["el-p"] }, [el("p", {}, [strong("Q"), t(": When to shard?")])]),
    t("\n"),
    el("div", { className: ["el-p"] }, [el("p", {}, [strong("A"), t(": Past one node's limits.")])]),
    el("p", {}, [t("After")]),
  ])
  assert.equal(transformQaPairs(tree), 1)
  assert.equal(byClass(tree, "qa-pair").length, 1)
  assert.equal(toText(byClass(tree, "qa-pair-q")[0]), "QWhen to shard?")
  assert.equal(toText(byClass(tree, "qa-pair-a")[0]), "APast one node's limits.")
  assert.equal(toText(tree.children.at(-1)), "After", "the next paragraph stays")
})

test("a question without an answer, or a bold 'A' with no colon, is left alone", () => {
  const lone = el("root", {}, [el("p", {}, [strong("Q:"), t(" Unanswered?")]), el("p", {}, [t("Plain text.")])])
  assert.equal(transformQaPairs(lone), 0)
  const inline = el("root", {}, [
    el("p", {}, [strong("Q:"), t(" Compare "), strong("A"), t(" and "), strong("B"), t("? "), strong("A:"), t(" B is faster.")]),
  ])
  assert.equal(transformQaPairs(inline), 1)
  assert.equal(toText(byClass(inline, "qa-pair-q")[0]), "QCompare A and B?")
  assert.equal(toText(byClass(inline, "qa-pair-a")[0]), "AB is faster.")
})

test("card tabs carry a short label for narrow screens", () => {
  const tree = el("root", {}, [ul(question("Q1"))])
  transformTree(tree)
  const tabs = find(tree, (n) => n.properties?.dataQaTab)
  assert.deepEqual(
    tabs.map((b) => [toText(byClass(b, "qa-l-long")[0]), toText(byClass(b, "qa-l-short")[0])]),
    [
      ["Interview Reference", "Interview"],
      ["Deep Dive", "Deep Dive"],
    ],
  )
})

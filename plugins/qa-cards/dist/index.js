// Question cards for Viper Notes (SCOPE.md AD-20, AD-21). A local Quartz transformer plugin,
// plain ES module JavaScript with no build step and no dependencies.
//
// At build time it turns every question written as
//
//   - **The question**
//     - **Interview Reference:** short answer
//     - **Deep Dive:** long answer            (or **Beginner Deep Dive:**)
//
// into a numbered card with two tabs and a stable anchor (`#q-<slug>`), counts the words of each
// answer, and adds one floating bar per page (reading progress, the question in view, minutes
// left, and a switch that sets every card at once). It also turns the System Design topic index
// into a "topic map", and handles links to pages that don't exist (yet): plain text in prose,
// dropped under "Related".
//
// A small inline script handles clicks, keys and scrolling. Without JavaScript both answers stay
// visible and the bar is hidden. Items that don't match the pattern are left as they are.

const REF_LABEL = /^interview reference\s*:?\s*$/i
const DEEP_LABEL = /^(?:beginner\s+)?deep dive\s*:?\s*$/i
const IGNORED_SPAN = /(^|\s)(list-bullet|list-collapse-indicator|heading-collapse-indicator)(\s|$)/
const TOPIC_INDEX_OPEN = /^(?:<!--[\s\S]*?-->\s*)*<div class="topic-index">\s*$/
const TOPIC_INDEX_CLOSE = /^<\/div>\s*(?:<!--[\s\S]*?-->\s*)*$/
const SEPARATORS = /^[\s·•,;|/\-–—]*$/

export const DEFAULT_WPM = 200

// ---------------------------------------------------------------------------------------------
// Text step: CMS and copy-paste sometimes indent nested bullets with non-breaking spaces
// (U+00A0), which Markdown doesn't count as indentation, so the nested list collapses into one
// paragraph. Turn leading non-breaking spaces into ordinary spaces before Markdown is parsed.

export function normalizeIndent(src) {
  return src.replace(/^[ \t ]+/gm, (ws) => ws.replace(/ /g, " "))
}

// ---------------------------------------------------------------------------------------------
// Anchors. The topic index (scripts/topic-index.mjs) imports these, so a question's link and its
// card always agree.

/**
 * Markdown inline text to the text a reader sees: code spans and escaped characters kept as
 * written; links and wikilinks reduced to their labels; tags dropped; entities blanked; and
 * emphasis markers (`*`, `_`, `~~`, `==`) removed where they open or close a run, while a marker
 * inside a word (`snake_case`) stays, as Markdown leaves it.
 */
export function markdownToText(md) {
  const kept = []
  const keep = (s) => `\u0000${kept.push(s) - 1}\u0000`
  return String(md)
    .replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, (_, _ticks, code) => keep(code.trim()))
    .replace(/\\([\\`*_{}[\]()#+\-.!|~=<>])/g, (_, ch) => keep(ch))
    .replace(/!?\[\[([^\]|#]*)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]/g, (_, target, label) =>
      (label ?? target ?? "").trim(),
    )
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/&(?:amp|lt|gt|quot|apos|nbsp|#\d+|#x[\da-f]+);/gi, " ")
    .replace(/(^|[^\p{L}\p{N}])(?:\*+|_+|~~|==)+|(?:\*+|_+|~~|==)+(?=$|[^\p{L}\p{N}])/gu, "$1")
    .replace(/\u0000(\d+)\u0000/g, (_, i) => kept[Number(i)])
    .replace(/\s+/g, " ")
    .trim()
}

/** The id part of a card's anchor: lower-case a–z/0–9 words joined by hyphens, max 80 chars. */
export function cardSlug(title) {
  const slug = String(title)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "")
  return slug || "question"
}

/** Give each title its anchor id (`q-<slug>`), numbering repeats `-2`, `-3`, … in order. */
export function anchorIds(titles) {
  const seen = new Map()
  return titles.map((t) => {
    const base = `q-${cardSlug(t)}`
    const n = (seen.get(base) ?? 0) + 1
    seen.set(base, n)
    return n === 1 ? base : `${base}-${n}`
  })
}

// ---------------------------------------------------------------------------------------------
// Words, for reading time. Like Quartz's reading time (the reading-time package): whitespace-
// separated tokens that contain a letter or a digit.

export function countWords(str) {
  let n = 0
  for (const token of String(str).split(/\s+/)) if (/[\p{L}\p{N}]/u.test(token)) n++
  return n
}

export const minutesFor = (words, wpm = DEFAULT_WPM) => Math.max(1, Math.ceil(words / wpm))

// ---------------------------------------------------------------------------------------------
// HTML step (hast) helpers.

const el = (tagName, properties = {}, children = []) => ({
  type: "element",
  tagName,
  properties,
  children,
})
const text = (value) => ({ type: "text", value })

const classList = (node) => {
  const c = node?.properties?.className
  return Array.isArray(c) ? c.map(String) : typeof c === "string" ? c.split(/\s+/) : []
}
const hasClass = (node, name) => classList(node).includes(name)
const isElement = (node, tag) => node?.type === "element" && (!tag || node.tagName === tag)
const isHeading = (node, max = 6) => isElement(node) && /^h[1-6]$/.test(node.tagName) && +node.tagName[1] <= max
const isBlank = (node) => node.type === "text" && !node.value.trim()
const isDecoration = (node) =>
  (isElement(node, "span") && IGNORED_SPAN.test(classList(node).join(" "))) ||
  (node.type === "raw" && IGNORED_SPAN.test(node.value))

/** Text content of a hast node. */
export function toText(node) {
  if (node.type === "text") return node.value
  return (node.children ?? []).map(toText).join("")
}

const UNREAD = ["mermaid", "katex-mathml", "qa-caption", "qa-dock", "qa-pair-tag"]

/** Text that a reader reads: no diagram source, no MathML duplicate, no captions or scripts. */
function readableText(node, skip = () => false) {
  if (skip(node)) return ""
  if (node.type === "text") return node.value
  if (node.type !== "element" && node.type !== "root") return ""
  if (isElement(node) && ["script", "style", "svg", "template"].includes(node.tagName)) return ""
  if (classList(node).some((c) => UNREAD.includes(c))) return ""
  return (node.children ?? []).map((c) => readableText(c, skip)).join(" ")
}
const wordsOf = (nodes) => countWords(nodes.map((n) => readableText(n)).join(" "))

function walk(node, fn, parent = null) {
  if (fn(node, parent) === false) return
  for (const child of node.children ?? []) walk(child, fn, node)
}

function findAll(node, test) {
  const out = []
  walk(node, (n) => {
    if (test(n)) out.push(n)
  })
  return out
}

// A 24×24 stroke icon (Lucide-style paths). Inline SVG keeps the plugin dependency-free.
const ICONS = {
  link: ["M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71", "M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"],
  bolt: ["M13 2 3 14h9l-1 8 10-12h-9l1-8z"],
  layers: ["m12 2 10 5-10 5L2 7l10-5z", "m2 17 10 5 10-5", "m2 12 10 5 10-5"],
  clock: ["M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z", "M12 6v6l4 2"],
  list: ["M8 6h13", "M8 12h13", "M8 18h13", "M3 6h.01", "M3 12h.01", "M3 18h.01"],
}
const icon = (name, size = 16) =>
  el(
    "svg",
    {
      className: ["qa-ico"],
      viewBox: "0 0 24 24",
      width: String(size),
      height: String(size),
      fill: "none",
      stroke: "currentColor",
      strokeWidth: "2",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      ariaHidden: "true",
      focusable: "false",
    },
    ICONS[name].map((d) => el("path", { d })),
  )

// ---------------------------------------------------------------------------------------------
// Cards.

/** The children that carry content: no whitespace, bullets or fold arrows; `<p>` unwrapped. */
function contentChildren(li) {
  const kids = li.children.filter((n) => !isBlank(n) && !isDecoration(n))
  if (kids.length && isElement(kids[0], "p")) {
    return [...kids[0].children.filter((n) => !isDecoration(n)), ...kids.slice(1)]
  }
  return kids
}

/**
 * If `li` starts with a `<strong>` label matching `re`, return its content without the label.
 * The colon may be inside the label or at the start of the following text.
 */
function answerBody(li, re) {
  const kids = contentChildren(li)
  const [first, ...rest] = kids
  if (!isElement(first, "strong")) return null
  const label = toText(first).trim()
  const next = rest[0]
  const colonOutside = next?.type === "text" && /^\s*:/.test(next.value)
  if (!re.test(colonOutside ? `${label}:` : label)) return null
  if (next?.type === "text") {
    const value = next.value.replace(colonOutside ? /^\s*:\s*/ : /^\s+/, "")
    rest[0] = text(value)
    if (!value) rest.shift()
  }
  return rest
}

/** Recognise a question `li`. Returns its parts, or null if it doesn't follow the pattern. */
export function matchQuestion(li) {
  if (!isElement(li, "li")) return null
  const kids = contentChildren(li)
  if (!isElement(kids[0], "strong")) return null
  const sub = kids.find((n) => isElement(n, "ul") || isElement(n, "ol"))
  if (!sub) return null

  let ref = null
  let deep = null
  const extra = []
  for (const item of sub.children.filter((n) => isElement(n, "li"))) {
    const r = ref === null ? answerBody(item, REF_LABEL) : null
    if (r) {
      ref = r
      continue
    }
    const d = deep === null ? answerBody(item, DEEP_LABEL) : null
    if (d) {
      deep = d
      continue
    }
    extra.push(item)
  }
  if (!ref || !deep) return null

  // Anything between the title and the answers list stays with the title.
  const titleExtra = kids.slice(1).filter((n) => n !== sub)
  return {
    title: [...kids[0].children, ...titleExtra],
    titleText: toText(kids[0]).replace(/\s+/g, " ").trim(),
    ref,
    deep,
    extra,
  }
}

function buildCard(parts) {
  const tab = (k, label, short, ico, selected) =>
    el(
      "button",
      {
        type: "button",
        role: "tab",
        ariaSelected: selected ? "true" : "false",
        dataQaTab: k,
        tabIndex: selected ? 0 : -1,
      },
      [
        icon(ico, 14),
        el("span", { className: ["qa-l-long"] }, [text(label)]),
        el("span", { className: ["qa-l-short"] }, [text(short)]),
      ],
    )
  const panel = (k, label, children) =>
    el("div", { className: ["qa-panel"], role: "tabpanel", dataQaPanel: k }, [
      el("p", { className: ["qa-caption"] }, [text(label)]),
      ...children,
    ])
  const deepChildren = parts.extra.length ? [...parts.deep, el("ul", {}, parts.extra)] : parts.deep
  const titleWords = countWords(parts.titleText)

  return el(
    "li",
    {
      className: ["qa-card"],
      dataQaActive: "ref",
      dataQaTitle: parts.titleText,
      dataQaWordsRef: String(titleWords + wordsOf(parts.ref)),
      dataQaWordsDeep: String(titleWords + wordsOf(deepChildren)),
    },
    [
      el("div", { className: ["qa-head"] }, [
        el("span", { className: ["qa-num"], ariaHidden: "true" }, [text("")]),
        el("div", { className: ["qa-q"] }, parts.title),
        el("a", { className: ["qa-anchor"], href: "#", ariaLabel: "Link to this question" }, [
          icon("link", 15),
        ]),
      ]),
      el("div", { className: ["qa-tabs"], role: "tablist", ariaLabel: "Answer" }, [
        el("span", { className: ["qa-thumb"], ariaHidden: "true" }),
        tab("ref", "Interview Reference", "Interview", "bolt", true),
        tab("deep", "Deep Dive", "Deep Dive", "layers", false),
      ]),
      panel("ref", "Interview Reference", parts.ref),
      panel("deep", "Deep Dive", deepChildren),
    ],
  )
}

/** Number the cards in document order and give each its anchor and ARIA ids. */
function numberCards(tree) {
  const cards = findAll(tree, (n) => isElement(n, "li") && hasClass(n, "qa-card"))
  const ids = anchorIds(cards.map((c) => c.properties.dataQaTitle ?? ""))
  cards.forEach((card, i) => {
    const id = ids[i]
    card.properties.id = id
    card.properties.dataQaN = String(i + 1)
    delete card.properties.dataQaTitle
    walk(card, (n) => {
      if (n !== card && isElement(n, "li") && hasClass(n, "qa-card")) return false
      if (hasClass(n, "qa-num")) n.children = [text(String(i + 1).padStart(2, "0"))]
      if (hasClass(n, "qa-anchor")) n.properties.href = `#${id}`
      const k = n.properties?.dataQaTab
      if (k) {
        n.properties.id = `${id}--${k}-tab`
        n.properties.ariaControls = `${id}--${k}`
      }
      const p = n.properties?.dataQaPanel
      if (p) {
        n.properties.id = `${id}--${p}`
        n.properties.ariaLabelledBy = `${id}--${p}-tab`
      }
    })
  })
  return cards
}

function buildDock(cards, baseWords, wpm) {
  const refWords = cards.reduce((s, c) => s + Number(c.properties.dataQaWordsRef), baseWords)
  const all = (k, label, short, ico, pressed, key) =>
    el(
      "button",
      {
        type: "button",
        dataQaAll: k,
        ariaPressed: pressed ? "true" : "false",
        title: `Show every card's ${label} (${key})`,
      },
      [
        icon(ico, 15),
        el("span", { className: ["qa-l-long"] }, [text(label)]),
        el("span", { className: ["qa-l-short"] }, [text(short)]),
      ],
    )
  return el(
    "div",
    {
      className: ["qa-dock"],
      role: "region",
      ariaLabel: "Reading progress and answer view",
      dataQaWordsBase: String(baseWords),
    },
    [
      el(
        "div",
        {
          className: ["qa-dock-bar"],
          role: "progressbar",
          ariaLabel: "Read",
          ariaValuemin: "0",
          ariaValuemax: "100",
          ariaValuenow: "0",
        },
        [el("span", { className: ["qa-dock-fill"] })],
      ),
      el("div", { className: ["qa-dock-row"] }, [
        el("span", { className: ["qa-dock-pos"], title: "Question in view" }, [
          icon("list", 15),
          el("span", { className: ["qa-dock-pos-n"] }, [text(`0/${cards.length}`)]),
          el("span", { className: ["qa-dock-pct"] }, [text("0%")]),
        ]),
        el(
          "div",
          { className: ["qa-seg"], role: "group", ariaLabel: "Show every answer as", dataState: "ref" },
          [
            el("span", { className: ["qa-seg-thumb"], ariaHidden: "true" }),
            all("ref", "Interview Reference", "Interview", "bolt", true, "I"),
            all("deep", "Deep Dive", "Deep Dive", "layers", false, "D"),
          ],
        ),
        el("span", { className: ["qa-dock-time"], title: "Reading time left in this view" }, [
          icon("clock", 15),
          el("span", { className: ["qa-dock-time-t"] }, [text(`≈ ${minutesFor(refWords, wpm)} min left`)]),
        ]),
      ]),
    ],
  )
}

/** Turn questions into cards in a hast tree. Returns the number of cards made. */
export function transformTree(tree, { wpm = DEFAULT_WPM } = {}) {
  let made = 0
  const visit = (node) => {
    if (!node.children) return
    for (const child of node.children) visit(child)
    if (!isElement(node, "ul") && !isElement(node, "ol")) return
    let changed = false
    node.children = node.children.map((child) => {
      const parts = matchQuestion(child)
      if (!parts) return child
      changed = true
      made++
      return buildCard(parts)
    })
    if (changed) node.properties = { ...node.properties, className: [...classList(node), "qa-list"] }
  }
  visit(tree)
  if (made === 0) return 0

  const cards = numberCards(tree)
  // Words outside the cards: everything a reader reads, minus the cards themselves.
  const baseWords = countWords(readableText(tree, (n) => isElement(n, "li") && hasClass(n, "qa-card")))
  tree.children.push(buildDock(cards, baseWords, wpm))
  return cards.length
}

// ---------------------------------------------------------------------------------------------
// Curveball pairs: a paragraph `**Q:** … **A:** …` (or a Q paragraph followed by an A paragraph)
// becomes one tile with the question on top and the answer below.

// The colon is required (inside or right after the bold), so a bold "A" in a question is not a label.
const QA_Q = /^Q\s*:\s*$/i
const QA_A = /^A\s*:\s*$/i

/** If `nodes[i]` is a `<strong>` label matching `re`, the index after it and the colon. */
function labelEnd(nodes, i, re) {
  const node = nodes[i]
  if (!isElement(node, "strong")) return -1
  const label = toText(node).trim()
  const next = nodes[i + 1]
  const colonOutside = next?.type === "text" && /^\s*:/.test(next.value)
  if (!re.test(colonOutside ? `${label}:` : label)) return -1
  if (colonOutside) nodes[i + 1] = text(next.value.replace(/^\s*:/, ""))
  return i + 1
}

const trimNodes = (nodes) => {
  const out = [...nodes]
  while (out.length && isBlank(out[0])) out.shift()
  while (out.length && (isBlank(out.at(-1)) || isElement(out.at(-1), "br"))) out.pop()
  if (out[0]?.type === "text") out[0] = text(out[0].value.replace(/^\s+/, ""))
  if (out.at(-1)?.type === "text") out[out.length - 1] = text(out.at(-1).value.replace(/\s+$/, ""))
  return out
}

function paragraphOf(node) {
  if (isElement(node, "p")) return node
  if (isElement(node, "div") && classList(node).some((c) => c.startsWith("el-"))) {
    const inner = node.children.filter((n) => !isBlank(n))
    if (inner.length === 1 && isElement(inner[0], "p")) return inner[0]
  }
  return null
}

function splitPair(children) {
  const nodes = [...children]
  const first = nodes.findIndex((n) => !isBlank(n))
  if (first === -1) return null
  const qStart = labelEnd(nodes, first, QA_Q)
  if (qStart === -1) return null
  for (let k = qStart; k < nodes.length; k++) {
    const aStart = labelEnd(nodes, k, QA_A)
    if (aStart !== -1) return { q: trimNodes(nodes.slice(qStart, k)), a: trimNodes(nodes.slice(aStart)) }
  }
  return { q: trimNodes(nodes.slice(qStart)), a: null }
}

function answerOnly(children) {
  const nodes = [...children]
  const first = nodes.findIndex((n) => !isBlank(n))
  if (first === -1) return null
  const aStart = labelEnd(nodes, first, QA_A)
  return aStart === -1 ? null : trimNodes(nodes.slice(aStart))
}

const pairTile = (q, a) =>
  el("div", { className: ["qa-pair"] }, [
    el("div", { className: ["qa-pair-q"] }, [
      el("span", { className: ["qa-pair-tag"], ariaHidden: "true" }, [text("Q")]),
      el("div", { className: ["qa-pair-text"] }, q),
    ]),
    el("div", { className: ["qa-pair-a"] }, [
      el("span", { className: ["qa-pair-tag"], ariaHidden: "true" }, [text("A")]),
      el("div", { className: ["qa-pair-text"] }, a),
    ]),
  ])

/** Turn Q/A paragraphs into tiles. Returns the number of tiles made. */
export function transformQaPairs(tree) {
  let made = 0
  walk(tree, (node) => {
    if (!node.children || isElement(node, "li") || isElement(node, "p")) return
    for (let i = 0; i < node.children.length; i++) {
      const p = paragraphOf(node.children[i])
      if (!p) continue
      const parts = splitPair(p.children)
      if (!parts || !parts.q.length) continue
      let a = parts.a
      if (!a) {
        let j = i + 1
        while (j < node.children.length && isBlank(node.children[j])) j++
        const p2 = j < node.children.length ? paragraphOf(node.children[j]) : null
        a = p2 ? answerOnly(p2.children) : null
        if (!a) continue
        node.children.splice(j, 1)
      }
      const tile = pairTile(parts.q, a)
      if (node.children[i] === p) node.children[i] = tile
      else node.children[i].children = node.children[i].children.map((c) => (c === p ? tile : c))
      made++
    }
  })
  return made
}

// ---------------------------------------------------------------------------------------------
// Topic map: the block scripts/topic-index.mjs writes between raw `<div class="topic-index">`
// and `</div>` lines becomes one glass section per page with a grid of category tiles.

function unwrapBlocks(nodes) {
  // OFM wraps blocks in `div.el-*`; look through those wrappers.
  const out = []
  for (const n of nodes) {
    if (isElement(n, "div") && classList(n).some((c) => c.startsWith("el-"))) out.push(...unwrapBlocks(n.children))
    else if (!isBlank(n)) out.push(n)
  }
  return out
}

function firstLink(node) {
  let found = null
  walk(node, (n) => {
    if (found) return false
    if (isElement(n, "a")) found = n
  })
  return found
}

function buildTopicMap(nodes) {
  const pages = []
  const loose = []
  let page = null
  for (const block of unwrapBlocks(nodes)) {
    if (isElement(block, "h2")) {
      page = { heading: block, cats: [], extra: [] }
      pages.push(page)
      continue
    }
    if (page && (isElement(block, "ul") || isElement(block, "ol"))) {
      for (const li of block.children.filter((n) => isElement(n, "li"))) {
        const kids = contentChildren(li)
        if (isElement(kids[0], "strong")) {
          const sub = kids.find((n) => isElement(n, "ul") || isElement(n, "ol"))
          const links = sub ? sub.children.filter((n) => isElement(n, "li")).map(firstLink).filter(Boolean) : []
          page.cats.push({ name: toText(kids[0]).trim(), links })
        } else {
          const link = firstLink(li)
          if (!link) continue
          const last = page.cats[page.cats.length - 1]
          if (last && last.name === null) last.links.push(link)
          else page.cats.push({ name: null, links: [link] })
        }
      }
      continue
    }
    if (page) page.extra.push(block)
    else loose.push(block)
  }

  const sections = pages.map((p) => {
    let n = 0
    const total = p.cats.reduce((s, c) => s + c.links.length, 0)
    const named = p.cats.filter((c) => c.name !== null).length
    const tiles = p.cats.map((c) =>
      el("div", { className: ["ti-cat"] }, [
        el("div", { className: ["ti-cat-head"] }, [
          el("span", { className: ["ti-cat-name"] }, [text(c.name ?? "Questions")]),
          el("span", { className: ["ti-cat-count"], title: "Questions" }, [text(String(c.links.length))]),
        ]),
        el(
          "ol",
          { className: ["ti-qs"] },
          c.links.map((a) => {
            n++
            a.children = [
              el("span", { className: ["ti-n"], ariaHidden: "true" }, [text(String(n).padStart(2, "0"))]),
              el("span", { className: ["ti-q"] }, a.children),
            ]
            a.properties = { ...a.properties, className: [...classList(a), "ti-link"] }
            return el("li", {}, [a])
          }),
        ),
      ]),
    )
    const meta = [`${total} question${total === 1 ? "" : "s"}`]
    if (named) meta.push(`${named} categor${named === 1 ? "y" : "ies"}`)
    return el("section", { className: ["ti-page"] }, [
      el("header", { className: ["ti-head"] }, [
        p.heading,
        el(
          "p",
          { className: ["ti-meta"] },
          meta.map((m) => el("span", {}, [text(m)])),
        ),
      ]),
      ...(tiles.length ? [el("div", { className: ["ti-grid"] }, tiles)] : []),
      ...p.extra,
    ])
  })
  return el("nav", { className: ["ti"], ariaLabel: "Topics" }, [...loose, ...sections])
}

/**
 * Replace the topic index block with the topic map. Returns true if found. Quartz parses the
 * block's `<div class="topic-index">` into a real element holding the headings and lists; the
 * raw form (separate `<div …>` and `</div>` nodes around them) is handled too.
 */
export function transformTopicIndex(tree) {
  let done = false
  walk(tree, (node) => {
    if (done || !node.children) return
    const kids = node.children
    const at = kids.findIndex((n) => isElement(n, "div") && hasClass(n, "topic-index"))
    if (at !== -1) {
      kids[at] = buildTopicMap(kids[at].children)
      done = true
      return false
    }
    const start = kids.findIndex((n) => n.type === "raw" && TOPIC_INDEX_OPEN.test(n.value.trim()))
    if (start === -1) return
    const end = kids.findIndex((n, i) => i > start && n.type === "raw" && TOPIC_INDEX_CLOSE.test(n.value.trim()))
    if (end === -1) return
    kids.splice(start, end - start + 1, buildTopicMap(kids.slice(start + 1, end)))
    done = true
    return false
  })
  return done
}

// ---------------------------------------------------------------------------------------------
// Links to pages that don't exist. Quartz's Links step (order 60) marks them `a.broken`.

// Only links to notes: a relative href. A link the author wrote to a fixed path such as
// `/admin/` (or one that opts out of the router) is not a note and stays a link.
const isMissingLink = (n) => {
  if (!isElement(n, "a") || !hasClass(n, "broken")) return false
  const href = String(n.properties?.href ?? "")
  return n.properties?.dataRouterIgnore == null && !/^(?:[a-z][a-z0-9+.-]*:|\/|#)/i.test(href)
}
const pending = (a) =>
  el("span", { className: ["link-pending"], title: "Not written yet" }, a.children)

/** The link's target as Quartz lists it in file.data.links (a simplified slug). */
function linkSlug(a) {
  const slug = String(a.properties?.["data-slug"] ?? a.properties?.dataSlug ?? "")
  if (!slug) return ""
  return slug.replace(/(^|\/)index$/, "$1").replace(/^\//, "") || "/"
}

/** Top-level index of the block that holds `target` (a direct child of `tree`). */
function topIndex(tree, target) {
  return tree.children.findIndex((child) => {
    let hit = false
    walk(child, (n) => {
      if (hit) return false
      if (n === target) hit = true
    })
    return hit
  })
}

/**
 * Under a "Related" heading: drop links to missing pages; if the section held only links and
 * separators, show the live ones as chips, or remove the section (and its contents entry) when
 * none are left. Elsewhere: a missing page's link becomes plain text. The targets dropped this
 * way leave the page's outgoing links too (file.data.links: graph, backlinks, contentIndex).
 * Returns what was done.
 */
export function transformMissingLinks(tree, file) {
  const result = { related: "none", unlinked: 0, dropped: [] }
  const gone = new Set()
  const drop = (a) => {
    const slug = linkSlug(a)
    if (slug) gone.add(slug)
  }
  const heading = findAll(tree, (n) => isHeading(n, 3) && (n.properties?.id === "related" || /^related$/i.test(toText(n).trim())))[0]
  if (heading) {
    // The section: the lists and paragraphs right after the heading. It stops at anything else,
    // such as the next heading or the Credits callout the deploy build appends (AD-18).
    const h = topIndex(tree, heading)
    let end = h + 1
    while (end < tree.children.length) {
      const block = tree.children[end]
      if (!isBlank(block)) {
        const inner = unwrapBlocks([block])
        if (!inner.length || !inner.every((n) => isElement(n, "ul") || isElement(n, "ol") || isElement(n, "p"))) break
      }
      end++
    }
    const blocks = tree.children.slice(h + 1, end)
    const links = blocks.flatMap((b) => findAll(b, (n) => isElement(n, "a")))
    const live = links.filter((a) => !isMissingLink(a))
    const leftover = blocks
      .map((b) => {
        const strip = (n) => (isElement(n, "a") ? "" : n.type === "text" ? n.value : (n.children ?? []).map(strip).join(""))
        return strip(b)
      })
      .join("")
    if (links.length && SEPARATORS.test(leftover)) {
      links.filter(isMissingLink).forEach(drop)
      if (live.length === 0) {
        tree.children.splice(h, end - h)
        const id = heading.properties?.id
        if (file?.data?.toc && id) file.data.toc = file.data.toc.filter((e) => e.slug !== id)
        result.related = "removed"
      } else {
        const chips = el(
          "ul",
          { className: ["related-chips"] },
          live.map((a) => el("li", {}, [a])),
        )
        tree.children.splice(h + 1, end - h - 1, chips)
        result.related = "chips"
      }
    }
  }
  walk(tree, (node) => {
    if (!node.children) return
    node.children = node.children.map((c) => {
      if (isElement(c, "a") && hasClass(c, "broken") && c.properties?.dataRouterIgnore != null) {
        // A fixed route like /admin/ is not a note: show it as a normal link, not a dim one.
        // Without data-slug, Quartz's later check for missing folder pages leaves it alone too.
        c.properties.className = classList(c).filter((k) => k !== "broken")
        drop(c)
        delete c.properties["data-slug"]
        delete c.properties.dataSlug
        delete c.properties.dataMissing
        return c
      }
      if (!isMissingLink(c)) return c
      result.unlinked++
      drop(c)
      return pending(c)
    })
  })
  if (gone.size && Array.isArray(file?.data?.links)) file.data.links = file.data.links.filter((l) => !gone.has(l))
  result.dropped = [...gone]
  return result
}

// ---------------------------------------------------------------------------------------------
// Client side: styles and the script (inline, no storage, no network).

const css = String.raw`
/* ---- cards ------------------------------------------------------------------------------ */
ul.qa-list,ol.qa-list{list-style:none;padding-left:0;margin:.9rem 0 1.6rem}
li.qa-card{--qa-accent:var(--vg-ir,#22d3ee);--qa-accent-text:var(--vg-ir-text,#22d3ee);--qa-accent-fill:var(--vg-ir-fill,#22d3ee);--qa-accent-soft:var(--vg-ir-soft,rgba(34,211,238,.14));position:relative;list-style:none;margin:0 0 1.05rem;padding:1.15rem 1.3rem 1.25rem 1.45rem;border-radius:var(--vg-r-md,18px);background:var(--vg-tile,rgba(255,255,255,.05));box-shadow:var(--vg-shadow-tile,0 10px 30px -12px rgba(0,0,0,.45));scroll-margin-top:1.5rem;transition:transform .45s var(--vg-ease,ease),box-shadow .45s var(--vg-ease,ease),background-color .45s ease}
li.qa-card[data-qa-active=deep]{--qa-accent:var(--vg-deep,#a78bfa);--qa-accent-text:var(--vg-deep-text,#a78bfa);--qa-accent-fill:var(--vg-deep-fill,#a78bfa);--qa-accent-soft:var(--vg-deep-soft,rgba(167,139,250,.16))}
li.qa-card::marker{content:none}
li.qa-card>.list-bullet,li.qa-card>.list-collapse-indicator{display:none}
li.qa-card::before{content:"";position:absolute;inset:0;border-radius:inherit;padding:1px;pointer-events:none;background:linear-gradient(140deg,color-mix(in srgb,var(--qa-accent) 60%,transparent),var(--vg-rim-1,rgba(255,255,255,.16)) 28%,var(--vg-rim-2,rgba(255,255,255,.05)) 68%,color-mix(in srgb,var(--qa-accent) 30%,transparent));-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0);transition:opacity .45s ease}
li.qa-card::after{content:"";position:absolute;left:0;top:18px;bottom:18px;width:3px;border-radius:0 3px 3px 0;background:linear-gradient(var(--qa-accent),color-mix(in srgb,var(--qa-accent) 20%,transparent));box-shadow:0 0 14px color-mix(in srgb,var(--qa-accent) 70%,transparent);transition:background .45s ease,box-shadow .45s ease}
li.qa-card:hover{transform:translateY(-2px);background:var(--vg-tile-hover,rgba(255,255,255,.07));box-shadow:var(--vg-shadow-tile-hover,0 18px 40px -14px rgba(0,0,0,.55))}
.qa-head{display:flex;align-items:flex-start;gap:.8rem;margin:0 0 .85rem}
.qa-num{flex:none;display:inline-grid;place-items:center;min-width:2.15rem;height:2.15rem;padding:0 .45rem;box-sizing:border-box;border-radius:.75rem;font:800 .78rem/1 var(--headerFont);letter-spacing:.03em;font-variant-numeric:tabular-nums;color:var(--qa-accent-text);background:var(--qa-accent-soft);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--qa-accent) 38%,transparent);transition:color .45s ease,background-color .45s ease,box-shadow .45s ease}
.qa-q{flex:1;min-width:0;padding-top:.28rem;font-family:var(--headerFont);font-weight:600;font-size:1.075rem;line-height:1.42;letter-spacing:0;color:var(--vg-text-strong,var(--dark))}
.qa-q strong{font-weight:inherit;color:inherit}
a.qa-anchor{flex:none;display:inline-grid;place-items:center;width:2rem;height:2rem;border-radius:.6rem;color:var(--vg-muted,var(--gray));background:transparent;opacity:0;transition:opacity .25s ease,color .25s ease,background-color .25s ease}
li.qa-card:hover a.qa-anchor,a.qa-anchor:focus-visible{opacity:1}
a.qa-anchor:hover{color:var(--qa-accent-text);background:var(--qa-accent-soft)}
.qa-ico{flex:none;display:block}
.qa-tabs{position:relative;isolation:isolate;display:inline-grid;grid-template-columns:1fr 1fr;padding:4px;margin:0 0 .9rem;border-radius:999px;background:var(--vg-seg,rgba(255,255,255,.06));box-shadow:inset 0 0 0 1px var(--vg-seg-line,rgba(255,255,255,.08)),inset 0 1px 3px rgba(0,0,0,.18)}
.qa-thumb{position:absolute;z-index:-1;top:4px;bottom:4px;left:4px;width:calc(50% - 4px);border-radius:999px;background:linear-gradient(135deg,color-mix(in srgb,var(--qa-accent-fill) 88%,#fff),var(--qa-accent-fill));box-shadow:0 6px 18px -4px color-mix(in srgb,var(--qa-accent) 60%,transparent),inset 0 1px 0 rgba(255,255,255,.35);transition:transform .5s var(--vg-spring,ease),background .45s ease,box-shadow .45s ease}
li.qa-card[data-qa-active=deep]>.qa-tabs .qa-thumb{transform:translateX(100%)}
.qa-tabs button{appearance:none;border:0;margin:0;background:transparent;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:.45rem;padding:.55rem 1.05rem;border-radius:999px;white-space:nowrap;font:600 .8rem/1 var(--bodyFont);letter-spacing:.01em;color:var(--vg-muted,var(--gray));transition:color .3s ease}
.qa-tabs button[aria-selected=true]{color:var(--vg-on-fill,#06101f)}
.qa-tabs button:not([aria-selected=true]):hover{color:var(--vg-text-strong,var(--dark))}
.qa-tabs button:focus-visible,.qa-seg button:focus-visible,a.qa-anchor:focus-visible{outline:2px solid var(--qa-accent,var(--vg-ir));outline-offset:2px}
.qa-panel{color:var(--vg-text,var(--darkgray));font-size:.98rem;line-height:1.72}
.qa-panel>p{margin:.15rem 0 .6rem}
.qa-panel>:last-child{margin-bottom:0}
.qa-panel>ul,.qa-panel>ol{margin:.55rem 0 0;padding-left:1.15rem}
.qa-panel li{margin:.3rem 0}
.qa-panel strong{color:var(--vg-text-strong,var(--dark));font-weight:650}
.qa-caption{margin:.8rem 0 .3rem;font:700 .74rem/1 var(--bodyFont);text-transform:uppercase;letter-spacing:.08em;color:var(--vg-muted,var(--gray))}
html.qa-js .qa-caption{display:none}
html.qa-js .qa-card[data-qa-active=ref]>[data-qa-panel=deep],html.qa-js .qa-card[data-qa-active=deep]>[data-qa-panel=ref]{display:none}
html.qa-js .qa-panel{animation:qa-in .38s var(--vg-ease,ease) both}
@keyframes qa-in{from{opacity:0;translate:0 5px}to{opacity:1;translate:0 0}}
html:not(.qa-js) .qa-tabs,html:not(.qa-js) .qa-dock,html:not(.qa-js) a.qa-anchor{display:none}
@supports (animation-timeline:view()){@media (prefers-reduced-motion:no-preference){html.qa-js li.qa-card{animation:qa-rise linear both;animation-timeline:view();animation-range:entry 0% entry 32%}}}
@keyframes qa-rise{from{opacity:0;translate:0 22px;scale:.985}to{opacity:1;translate:0 0;scale:1}}

/* ---- floating bar ----------------------------------------------------------------------- */
.qa-dock{--qa-accent:var(--vg-ir,#22d3ee);--qa-accent-fill:var(--vg-ir-fill,#22d3ee);position:fixed;z-index:60;left:50%;bottom:max(18px,env(safe-area-inset-bottom));width:min(740px,calc(100vw - 32px));box-sizing:border-box;padding:10px 12px 11px;border-radius:22px;background:var(--vg-glass-strong,rgba(18,22,44,.62));-webkit-backdrop-filter:blur(26px) saturate(185%);backdrop-filter:blur(26px) saturate(185%);box-shadow:var(--vg-shadow-lg,0 24px 60px -18px rgba(0,0,0,.6)),inset 0 1px 0 var(--vg-inner,rgba(255,255,255,.12));color:var(--vg-text,var(--darkgray));font-family:var(--bodyFont);transform:translate(-50%,140%);opacity:0;transition:transform .7s var(--vg-spring,ease),opacity .45s ease}
.qa-dock.is-in{transform:translate(-50%,0);opacity:1}
.qa-dock[data-mode=deep]{--qa-accent:var(--vg-deep,#a78bfa);--qa-accent-fill:var(--vg-deep-fill,#a78bfa)}
.qa-dock::before{content:"";position:absolute;inset:0;border-radius:inherit;padding:1px;pointer-events:none;background:linear-gradient(135deg,var(--vg-rim-1,rgba(255,255,255,.3)),var(--vg-rim-2,rgba(255,255,255,.04)) 45%,color-mix(in srgb,var(--qa-accent) 35%,transparent));-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0)}
.qa-dock-bar{position:relative;height:5px;margin:0 2px 10px;border-radius:999px;overflow:hidden;background:var(--vg-track,rgba(255,255,255,.08))}
.qa-dock-fill{position:absolute;inset:0;transform-origin:0 50%;transform:scaleX(var(--qa-p,0));border-radius:inherit;background:linear-gradient(90deg,var(--vg-ir,#22d3ee),var(--vg-deep,#a78bfa) 60%,var(--vg-pink,#f472b6));box-shadow:0 0 12px color-mix(in srgb,var(--vg-ir,#22d3ee) 60%,transparent);transition:transform .14s linear}
.qa-dock-row{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:.75rem}
.qa-dock-pos,.qa-dock-time{display:inline-flex;align-items:center;gap:.45rem;min-width:0;font:600 .78rem/1 var(--bodyFont);color:var(--vg-muted,var(--gray));white-space:nowrap;font-variant-numeric:tabular-nums}
.qa-dock-time{justify-self:end}
.qa-dock-pos-n,.qa-dock-time-t{color:var(--vg-text-strong,var(--dark))}
.qa-dock-pct{padding:.28rem .5rem;border-radius:999px;background:var(--vg-seg,rgba(255,255,255,.06));color:var(--vg-text,var(--darkgray))}
.qa-dock.is-done .qa-dock-time{color:var(--vg-ir-text,#22d3ee)}
.qa-seg{position:relative;isolation:isolate;display:grid;grid-template-columns:1fr 1fr;padding:4px;border-radius:999px;background:var(--vg-seg,rgba(255,255,255,.06));box-shadow:inset 0 0 0 1px var(--vg-seg-line,rgba(255,255,255,.08)),inset 0 1px 3px rgba(0,0,0,.2)}
.qa-seg-thumb{position:absolute;z-index:-1;top:4px;bottom:4px;left:4px;width:calc(50% - 4px);border-radius:999px;background:linear-gradient(135deg,color-mix(in srgb,var(--qa-accent-fill) 88%,#fff),var(--qa-accent-fill));box-shadow:0 6px 18px -4px color-mix(in srgb,var(--qa-accent) 60%,transparent),inset 0 1px 0 rgba(255,255,255,.35);transition:transform .5s var(--vg-spring,ease),opacity .3s ease,background .45s ease}
.qa-seg[data-state=deep] .qa-seg-thumb{transform:translateX(100%)}
.qa-seg[data-state=mixed] .qa-seg-thumb{opacity:0}
.qa-seg button{appearance:none;border:0;margin:0;background:transparent;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:.45rem;padding:.6rem 1.05rem;border-radius:999px;white-space:nowrap;font:600 .8rem/1 var(--bodyFont);letter-spacing:.01em;color:var(--vg-muted,var(--gray));transition:color .3s ease,background-color .3s ease}
.qa-seg button[aria-pressed=true]{color:var(--vg-on-fill,#06101f)}
.qa-seg button:not([aria-pressed=true]):hover{color:var(--vg-text-strong,var(--dark));background:var(--vg-hover,rgba(255,255,255,.05))}
.qa-l-short{display:none}
.popover .qa-dock,.popover a.qa-anchor{display:none}

/* ---- topic map -------------------------------------------------------------------------- */
nav.ti{display:grid;gap:1.4rem;margin:1.6rem 0 .5rem}
.ti-page{position:relative;padding:1.35rem 1.5rem 1.5rem;border-radius:var(--vg-r-lg,24px);background:var(--vg-tile,rgba(255,255,255,.05));box-shadow:var(--vg-shadow-tile,0 10px 30px -12px rgba(0,0,0,.45))}
.ti-page::before{content:"";position:absolute;inset:0;border-radius:inherit;padding:1px;pointer-events:none;background:linear-gradient(140deg,color-mix(in srgb,var(--vg-ir,#22d3ee) 45%,transparent),var(--vg-rim-1,rgba(255,255,255,.16)) 30%,var(--vg-rim-2,rgba(255,255,255,.05)) 70%,color-mix(in srgb,var(--vg-deep,#a78bfa) 40%,transparent));-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0)}
.ti-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.6rem 1rem;margin:0 0 1.1rem}
.ti-head h2{margin:0!important;font-size:1.5rem}
.ti-head h2 a{background:none!important;padding:0!important}
.ti-meta{display:flex;flex-wrap:wrap;gap:.45rem;margin:0}
.ti-meta span{padding:.4rem .7rem;border-radius:999px;font:600 .76rem/1 var(--bodyFont);color:var(--vg-text,var(--darkgray));background:var(--vg-seg,rgba(255,255,255,.06));box-shadow:inset 0 0 0 1px var(--vg-seg-line,rgba(255,255,255,.08))}
.ti-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,290px),1fr));gap:1rem}
.ti-cat{padding:1rem 1.05rem .9rem;border-radius:var(--vg-r-md,18px);background:var(--vg-tile-2,rgba(255,255,255,.035));box-shadow:inset 0 0 0 1px var(--vg-line,rgba(255,255,255,.07));transition:transform .4s var(--vg-ease,ease),box-shadow .4s ease,background-color .4s ease}
.ti-cat:hover{transform:translateY(-2px);background:var(--vg-tile-hover,rgba(255,255,255,.06));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--vg-ir,#22d3ee) 35%,transparent),0 14px 30px -16px color-mix(in srgb,var(--vg-ir,#22d3ee) 45%,transparent)}
.ti-cat-head{display:flex;align-items:flex-start;justify-content:space-between;gap:.6rem;margin:0 0 .55rem}
.ti-cat-name{font:700 .95rem/1.35 var(--headerFont);color:var(--vg-text-strong,var(--dark));letter-spacing:-.005em}
.ti-cat-count{flex:none;min-width:1.6rem;text-align:center;padding:.32rem .45rem;border-radius:999px;font:700 .72rem/1 var(--bodyFont);color:var(--vg-ir-text,#22d3ee);background:var(--vg-ir-soft,rgba(34,211,238,.14))}
ol.ti-qs{list-style:none;margin:0;padding:0}
ol.ti-qs>li{margin:0;padding:0}
ol.ti-qs>li::marker{content:none}
a.ti-link{display:flex;align-items:baseline;gap:.65rem;margin:0 -.55rem;padding:.42rem .55rem;border-radius:.65rem;background:transparent!important;color:var(--vg-text,var(--darkgray))!important;font-weight:500;line-height:1.42;transition:background-color .25s ease,color .25s ease}
a.ti-link .ti-n{flex:none;font:700 .7rem/1.6 var(--headerFont);font-variant-numeric:tabular-nums;color:var(--vg-muted,var(--gray));transition:color .25s ease}
a.ti-link .ti-q{flex:1}
a.ti-link::after{content:"→";flex:none;margin-left:.25rem;color:var(--vg-ir-text,#22d3ee);opacity:0;transform:translateX(-5px);transition:opacity .25s ease,transform .25s var(--vg-ease,ease)}
a.ti-link:hover{background:var(--vg-hover,rgba(255,255,255,.06))!important;color:var(--vg-text-strong,var(--dark))!important}
a.ti-link:hover .ti-n{color:var(--vg-ir-text,#22d3ee)}
a.ti-link:hover::after{opacity:1;transform:none}

/* ---- curveball pairs -------------------------------------------------------------------- */
.qa-pair{position:relative;margin:0 0 1rem;padding:1.05rem 1.25rem 1.15rem;border-radius:var(--vg-r-md,18px);background:var(--vg-tile,rgba(255,255,255,.05));box-shadow:var(--vg-shadow-tile,0 10px 30px -12px rgba(0,0,0,.45));transition:transform .45s var(--vg-ease,ease),box-shadow .45s ease,background-color .45s ease}
.qa-pair::before{content:"";position:absolute;inset:0;border-radius:inherit;padding:1px;pointer-events:none;background:linear-gradient(140deg,color-mix(in srgb,var(--vg-pink,#f472b6) 55%,transparent),var(--vg-rim-1,rgba(255,255,255,.16)) 28%,var(--vg-rim-2,rgba(255,255,255,.05)) 68%,color-mix(in srgb,var(--vg-ir,#22d3ee) 30%,transparent));-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0)}
.qa-pair:hover{transform:translateY(-2px);background:var(--vg-tile-hover,rgba(255,255,255,.07));box-shadow:var(--vg-shadow-tile-hover,0 18px 40px -14px rgba(0,0,0,.55))}
.qa-pair-q,.qa-pair-a{display:flex;align-items:flex-start;gap:.8rem}
.qa-pair-q{margin:0 0 .75rem;font-family:var(--headerFont);font-weight:600;font-size:1.04rem;line-height:1.45;letter-spacing:0;color:var(--vg-text-strong,var(--dark))}
.qa-pair-a{font-size:.98rem;line-height:1.72;color:var(--vg-text,var(--darkgray))}
.qa-pair-text{flex:1;min-width:0;padding-top:.2rem}
.qa-pair-tag{flex:none;display:inline-grid;place-items:center;width:2rem;height:2rem;border-radius:.7rem;font:800 .8rem/1 var(--headerFont)}
.qa-pair-q .qa-pair-tag{color:var(--vg-pink,#f472b6);background:color-mix(in srgb,var(--vg-pink,#f472b6) 15%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--vg-pink,#f472b6) 35%,transparent)}
.qa-pair-a .qa-pair-tag{color:var(--vg-ir-text,#22d3ee);background:var(--vg-ir-soft,rgba(34,211,238,.14));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--vg-ir,#22d3ee) 35%,transparent)}
@supports (animation-timeline:view()){@media (prefers-reduced-motion:no-preference){.qa-pair{animation:qa-rise linear both;animation-timeline:view();animation-range:entry 0% entry 32%}}}

/* ---- related and missing pages ---------------------------------------------------------- */
ul.related-chips{list-style:none;display:flex;flex-wrap:wrap;gap:.55rem;margin:.6rem 0 0;padding:0}
ul.related-chips>li{margin:0}
ul.related-chips>li::marker{content:none}
ul.related-chips a{display:inline-flex;align-items:center;padding:.5rem .95rem;border-radius:999px;font-size:.88rem;font-weight:600;color:var(--vg-text-strong,var(--dark))!important;background:var(--vg-tile,rgba(255,255,255,.05))!important;box-shadow:inset 0 0 0 1px var(--vg-line,rgba(255,255,255,.1));transition:transform .3s var(--vg-ease,ease),box-shadow .3s ease}
ul.related-chips a:hover{transform:translateY(-2px);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--vg-ir,#22d3ee) 55%,transparent),0 10px 24px -12px var(--vg-ir,#22d3ee)}
span.link-pending{text-decoration:underline dotted color-mix(in srgb,currentColor 45%,transparent);text-underline-offset:3px;cursor:help}

/* ---- motion, responsive, print ---------------------------------------------------------- */
@media (max-width:800px){
  li.qa-card{padding:1rem 1rem 1.1rem 1.15rem}
  .qa-tabs{display:grid;width:100%}
  .qa-tabs button{padding:.6rem .5rem}
  .qa-dock{width:calc(100vw - 16px);bottom:max(8px,env(safe-area-inset-bottom));padding:9px 9px 10px;border-radius:18px}
  .qa-dock-row{grid-template-columns:auto 1fr auto;gap:.5rem}
  .qa-dock-pct,.qa-dock-pos .qa-ico,.qa-dock-time .qa-ico{display:none}
  .qa-seg button{padding:.55rem .6rem}
  .ti-page{padding:1.1rem 1rem 1.15rem}
}
@media (max-width:560px){.qa-l-long{display:none}.qa-l-short{display:inline}}
@media (min-width:800px) and (max-width:1200px){.qa-dock{left:calc(50% + 160px);width:min(680px,calc(100vw - 360px))}}
@media (prefers-reduced-motion:reduce){li.qa-card,.qa-thumb,.qa-seg-thumb,.qa-dock,.qa-dock-fill,a.ti-link::after,.ti-cat{transition:none!important}html.qa-js .qa-panel{animation:none}}
@media print{.qa-dock,.qa-tabs,a.qa-anchor{display:none!important}html.qa-js .qa-caption{display:block}html.qa-js .qa-card>[data-qa-panel]{display:block!important}li.qa-card{break-inside:avoid;box-shadow:none}}
`

/* eslint-disable */
function qaClient(cfg) {
  const WPM = cfg.wpm || 200
  const root = document.documentElement
  root.classList.add("qa-js")
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)")
  const minutes = (w) => Math.max(1, Math.ceil(w / WPM))
  let page = null
  let ticking = false
  let firstLoad = true

  const setText = (node, value) => {
    if (node && node.textContent !== value) node.textContent = value
  }

  function setCard(card, k, focus) {
    if (!card || (k !== "ref" && k !== "deep")) return
    card.dataset.qaActive = k
    for (const b of card.querySelectorAll(":scope > .qa-tabs [data-qa-tab]")) {
      const on = b.dataset.qaTab === k
      b.setAttribute("aria-selected", on ? "true" : "false")
      b.tabIndex = on ? 0 : -1
      if (on && focus) b.focus()
    }
  }

  function setAll(k) {
    if (!page) return
    for (const c of page.cards) setCard(c, k)
    refresh()
  }

  function totals() {
    let ref = page.base
    let deep = page.base
    let now = page.base
    let anyRef = false
    let anyDeep = false
    for (const c of page.cards) {
      const r = Number(c.dataset.qaWordsRef) || 0
      const d = Number(c.dataset.qaWordsDeep) || 0
      ref += r
      deep += d
      if (c.dataset.qaActive === "deep") {
        now += d
        anyDeep = true
      } else {
        now += r
        anyRef = true
      }
    }
    return { ref, deep, now, state: anyRef && anyDeep ? "mixed" : anyDeep ? "deep" : "ref" }
  }

  function refresh() {
    if (!page) return
    const t = totals()
    page.minutes = minutes(t.now)
    page.dock.dataset.mode = t.state === "deep" ? "deep" : "ref"
    if (page.seg) {
      page.seg.dataset.state = t.state
      for (const b of page.seg.querySelectorAll("[data-qa-all]")) {
        b.setAttribute("aria-pressed", b.dataset.qaAll === t.state ? "true" : "false")
      }
    }
    if (page.meta) {
      const label = page.minutes + " min read"
      if (page.meta.textContent !== label) {
        page.meta.textContent = label
        if (!reduce.matches && page.meta.animate) {
          page.meta.animate(
            [
              { opacity: 0.15, transform: "translateY(-4px)" },
              { opacity: 1, transform: "none" },
            ],
            { duration: 380, easing: "cubic-bezier(.2,.8,.2,1)" },
          )
        }
      }
      page.meta.title =
        "Interview Reference ≈ " + minutes(t.ref) + " min · Deep Dive ≈ " + minutes(t.deep) + " min"
    }
    onScroll()
  }

  function onScroll() {
    if (ticking) return
    ticking = true
    requestAnimationFrame(update)
  }

  function update() {
    ticking = false
    if (!page) return
    const vh = window.innerHeight
    const r = page.article.getBoundingClientRect()
    const span = r.height - vh * 0.6
    const p = span > 0 ? Math.min(1, Math.max(0, (vh * 0.4 - r.top) / span)) : 1
    // The question being read: the last card whose top has reached the reading line (near the
    // top, so a card opened from the index counts as the current one). 0 before the first card.
    let cur = 0
    const line = Math.min(vh * 0.3, 240)
    for (let i = 0; i < page.cards.length; i++) {
      if (page.cards[i].getBoundingClientRect().top <= line) cur = i + 1
      else break
    }
    const pct = Math.round(p * 100)
    page.dock.style.setProperty("--qa-p", p.toFixed(4))
    page.bar.setAttribute("aria-valuenow", String(pct))
    setText(page.pct, pct + "%")
    setText(page.pos, cur + "/" + page.cards.length)
    const done = p >= 0.995
    setText(page.time, done ? "Finished" : "≈ " + Math.max(1, Math.ceil(page.minutes * (1 - p))) + " min left")
    page.dock.classList.toggle("is-done", done)
  }

  function findMeta() {
    const meta = document.querySelector(".page-header .content-meta") || document.querySelector(".content-meta")
    if (!meta) return null
    for (const s of meta.querySelectorAll("span")) if (/\bmin\b/.test(s.textContent || "")) return s
    return null
  }

  function flash(card) {
    if (!card) return
    if (reduce.matches || !card.animate) {
      card.style.outline = "2px solid var(--qa-accent)"
      setTimeout(() => (card.style.outline = ""), 1600)
      return
    }
    const cs = getComputedStyle(card)
    const accent = cs.getPropertyValue("--qa-accent").trim() || "#22d3ee"
    const base = cs.boxShadow && cs.boxShadow !== "none" ? ", " + cs.boxShadow : ""
    const mix = (pct) => "color-mix(in srgb, " + accent + " " + pct + "%, transparent)"
    const off = "0 0 0 0 " + mix(0) + ", 0 0 0 0 " + mix(0) + base
    const on = "0 0 0 3px " + mix(70) + ", 0 0 42px 6px " + mix(32) + base
    const bg = cs.backgroundColor
    const tint = "color-mix(in srgb, " + accent + " 12%, " + bg + ")"
    // Wait for the scroll to the card to finish, then light the card up and let it fade.
    let last = -1
    let still = 0
    let frames = 0
    const go = () => {
      card.animate(
        [
          { boxShadow: off, backgroundColor: bg, offset: 0 },
          { boxShadow: on, backgroundColor: tint, offset: 0.18 },
          { boxShadow: on, backgroundColor: tint, offset: 0.62 },
          { boxShadow: off, backgroundColor: bg, offset: 1 },
        ],
        { duration: 2000, easing: "ease-out" },
      )
    }
    const wait = () => {
      const y = window.scrollY
      still = y === last ? still + 1 : 0
      last = y
      if (still >= 4 || ++frames > 90) go()
      else requestAnimationFrame(wait)
    }
    requestAnimationFrame(wait)
  }

  function flashFromHash() {
    let id = ""
    try {
      id = decodeURIComponent(location.hash.slice(1))
    } catch (_) {
      return
    }
    if (!id.startsWith("q-")) return
    const card = document.getElementById(id)
    if (card && card.classList.contains("qa-card")) flash(card)
  }

  function enter() {
    if (reduce.matches) return
    const parts = document.querySelectorAll(".center > .page-header, .center > article, .center > .page-footer")
    parts.forEach((part, i) => {
      if (!part.animate) return
      part.animate(
        [
          { opacity: 0, transform: "translateY(12px)" },
          { opacity: 1, transform: "none" },
        ],
        { duration: firstLoad ? 640 : 420, delay: i * 60, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" },
      )
    })
    firstLoad = false
  }

  function teardown() {
    if (!page) return
    window.removeEventListener("scroll", onScroll)
    window.removeEventListener("resize", onScroll)
    page.dock.remove()
    page = null
  }

  function setup() {
    root.classList.add("qa-js")
    const article = document.querySelector(".center > article") || document.querySelector("article")
    if (!article || article.hasAttribute("data-qa-ready")) return
    article.setAttribute("data-qa-ready", "")
    teardown()
    enter()
    setTimeout(flashFromHash, 120)
    const cards = Array.from(article.querySelectorAll(".qa-card"))
    const dock = article.querySelector(".qa-dock")
    if (!cards.length || !dock) return
    document.body.appendChild(dock)
    page = {
      article,
      cards,
      dock,
      base: Number(dock.dataset.qaWordsBase) || 0,
      seg: dock.querySelector(".qa-seg"),
      bar: dock.querySelector(".qa-dock-bar"),
      pct: dock.querySelector(".qa-dock-pct"),
      pos: dock.querySelector(".qa-dock-pos-n"),
      time: dock.querySelector(".qa-dock-time-t"),
      meta: findMeta(),
      minutes: 1,
    }
    window.addEventListener("scroll", onScroll, { passive: true })
    window.addEventListener("resize", onScroll)
    refresh()
    requestAnimationFrame(() => requestAnimationFrame(() => page && page.dock.classList.add("is-in")))
  }

  if (!window.__qaCards) {
    window.__qaCards = true
    document.addEventListener("click", (e) => {
      const t = e.target instanceof Element ? e.target : null
      if (!t) return
      const tab = t.closest("[data-qa-tab]")
      if (tab) {
        const card = tab.closest(".qa-card")
        setCard(card, tab.dataset.qaTab)
        if (page && page.cards.includes(card)) refresh()
        return
      }
      const all = t.closest("[data-qa-all]")
      if (all) {
        setAll(all.dataset.qaAll)
        return
      }
      const anchor = t.closest('a[href^="#q-"]')
      if (anchor) setTimeout(flashFromHash, 80)
    })
    document.addEventListener("keydown", (e) => {
      const t = e.target instanceof Element ? e.target : null
      const tab = t && t.closest("[data-qa-tab]")
      if (tab && ["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) {
        const card = tab.closest(".qa-card")
        const k = e.key === "Home" ? "ref" : e.key === "End" ? "deep" : tab.dataset.qaTab === "ref" ? "deep" : "ref"
        setCard(card, k, true)
        if (page && page.cards.includes(card)) refresh()
        e.preventDefault()
        return
      }
      if (!page || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
      if (t && t.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')) return
      const key = (e.key || "").toLowerCase()
      if (key === "i") setAll("ref")
      else if (key === "d") setAll("deep")
    })
    document.addEventListener("prenav", teardown)
    document.addEventListener("nav", setup)
    document.addEventListener("render", setup)
  }
  setup()
}
/* eslint-enable */

// ---------------------------------------------------------------------------------------------
// The plugin.

function rehypeQaCards(opts) {
  return () => (tree, file) => {
    transformTopicIndex(tree)
    transformMissingLinks(tree, file)
    transformQaPairs(tree)
    transformTree(tree, opts)
  }
}

export function QaCards(userOpts = {}) {
  const wpm = Number(userOpts.wordsPerMinute) > 0 ? Number(userOpts.wordsPerMinute) : DEFAULT_WPM
  const script = `(${qaClient.toString()})(${JSON.stringify({ wpm })});`
  return {
    name: "QaCards",
    textTransform: (_ctx, src) => normalizeIndent(src),
    htmlPlugins: () => [rehypeQaCards({ wpm })],
    externalResources: () => ({
      css: [{ content: css, inline: true }],
      js: [{ script, loadTime: "afterDOMReady", contentType: "inline", moduleType: "module" }],
    }),
  }
}

export default QaCards

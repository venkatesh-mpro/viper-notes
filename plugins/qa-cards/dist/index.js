// Question cards for Viper Notes (SCOPE.md AD-20). A local Quartz transformer plugin, plain ES
// module JavaScript with no build step and no dependencies.
//
// At build time it turns every question written as
//
//   - **The question**
//     - **Interview Reference:** short answer
//     - **Deep Dive:** long answer            (or **Beginner Deep Dive:**)
//
// into a card with two tabs, and puts one "Show all" switch above the first card of the page.
// A small inline script only handles clicks. Without JavaScript both answers stay visible.
// Items that don't match the pattern are left exactly as they are.

const REF_LABEL = /^interview reference\s*:?\s*$/i
const DEEP_LABEL = /^(?:beginner\s+)?deep dive\s*:?\s*$/i
const IGNORED_SPAN = /(^|\s)(list-bullet|list-collapse-indicator)(\s|$)/

// ---------------------------------------------------------------------------------------------
// Text step: CMS and copy-paste sometimes indent nested bullets with non-breaking spaces
// (U+00A0), which Markdown doesn't count as indentation, so the nested list collapses into one
// paragraph. Turn leading non-breaking spaces into ordinary spaces before Markdown is parsed.

export function normalizeIndent(src) {
  return src.replace(/^[ \t ]+/gm, (ws) => ws.replace(/ /g, " "))
}

// ---------------------------------------------------------------------------------------------
// HTML step (hast).

const el = (tagName, properties, children = []) => ({
  type: "element",
  tagName,
  properties,
  children,
})
const text = (value) => ({ type: "text", value })

const classList = (node) => {
  const c = node.properties?.className
  return Array.isArray(c) ? c : typeof c === "string" ? c.split(/\s+/) : []
}
const isElement = (node, tag) => node?.type === "element" && (!tag || node.tagName === tag)
const isBlank = (node) => node.type === "text" && !node.value.trim()
const isDecoration = (node) =>
  (isElement(node, "span") && IGNORED_SPAN.test(classList(node).join(" "))) ||
  (node.type === "raw" && IGNORED_SPAN.test(node.value))

/** Text content of a hast node. */
export function toText(node) {
  if (node.type === "text") return node.value
  return (node.children ?? []).map(toText).join("")
}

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
  return { title: [...kids[0].children, ...titleExtra], ref, deep, extra }
}

function buildCard(parts, n) {
  const id = (k) => `qa-${n}-${k}`
  const tab = (k, label, selected) =>
    el(
      "button",
      {
        type: "button",
        role: "tab",
        id: id(`${k}-tab`),
        ariaSelected: selected ? "true" : "false",
        ariaControls: id(k),
        dataQaTab: k,
        tabIndex: selected ? 0 : -1,
      },
      [text(label)],
    )
  const panel = (k, label, children) =>
    el(
      "div",
      {
        className: ["qa-panel"],
        role: "tabpanel",
        id: id(k),
        ariaLabelledBy: id(`${k}-tab`),
        dataQaPanel: k,
      },
      [el("p", { className: ["qa-caption"] }, [text(label)]), ...children],
    )
  const deepChildren = parts.extra.length ? [...parts.deep, el("ul", {}, parts.extra)] : parts.deep

  return el("li", { className: ["qa-card"], dataQaActive: "ref" }, [
    el("div", { className: ["qa-q"] }, parts.title),
    el("div", { className: ["qa-tabs"], role: "tablist", ariaLabel: "Answer" }, [
      tab("ref", "Interview Reference", true),
      tab("deep", "Deep Dive", false),
    ]),
    panel("ref", "Interview Reference", parts.ref),
    panel("deep", "Deep Dive", deepChildren),
  ])
}

function buildSwitch() {
  const button = (k, label, pressed) =>
    el("button", { type: "button", dataQaAll: k, ariaPressed: pressed ? "true" : "false" }, [
      text(label),
    ])
  return el("div", { className: ["qa-switch"], role: "group", ariaLabel: "Show all answers as" }, [
    el("span", { className: ["qa-switch-label"] }, [text("Show all:")]),
    button("ref", "Interview Reference", true),
    button("deep", "Deep Dive", false),
  ])
}

/** Turn questions into cards in a hast tree. Returns the number of cards made. */
export function transformTree(tree) {
  let count = 0

  const visit = (node) => {
    if (!node.children) return
    for (const child of node.children) visit(child)
    if (!isElement(node, "ul") && !isElement(node, "ol")) return
    let changed = false
    node.children = node.children.map((child) => {
      const parts = matchQuestion(child)
      if (!parts) return child
      changed = true
      return buildCard(parts, ++count)
    })
    if (changed)
      node.properties = { ...node.properties, className: [...classList(node), "qa-list"] }
  }
  visit(tree)

  if (count > 0) {
    // Put the switch before the first card list, at the level of its top-level block.
    const findPath = (node, path) => {
      if (isElement(node) && classList(node).includes("qa-list")) return path
      for (let i = 0; i < (node.children ?? []).length; i++) {
        const found = findPath(node.children[i], [...path, [node, i]])
        if (found) return found
      }
      return null
    }
    const path = findPath(tree, [])
    if (path) {
      // Insert into the outermost element that holds the first card list: the page's body.
      const [parent, index] = path[0]
      parent.children.splice(index, 0, buildSwitch())
    }
  }
  return count
}

function rehypeQaCards() {
  return (tree) => {
    transformTree(tree)
  }
}

// ---------------------------------------------------------------------------------------------
// Client side: styles and the click handler (inline, a few KB, no storage, no network).

const css = `
.qa-switch{display:flex;flex-wrap:wrap;align-items:center;gap:.5rem;margin:1rem 0 1.25rem;padding:.5rem .75rem;border:1px solid var(--lightgray);border-radius:10px;background:var(--highlight)}
.qa-switch-label{font-weight:600;color:var(--darkgray);margin-right:.25rem}
.qa-switch button,.qa-tabs button{font:inherit;font-size:.9rem;cursor:pointer;border:1px solid var(--lightgray);background:var(--light);color:var(--darkgray);padding:.3rem .8rem;border-radius:999px;line-height:1.3}
.qa-switch button[aria-pressed=true],.qa-tabs button[aria-selected=true]{background:var(--secondary);border-color:var(--secondary);color:var(--light);font-weight:600}
.qa-switch button:focus-visible,.qa-tabs button:focus-visible{outline:2px solid var(--tertiary);outline-offset:2px}
ul.qa-list,ol.qa-list{list-style:none;padding-left:0;margin-left:0}
li.qa-card{list-style:none;margin:0 0 1rem;padding:1rem 1.1rem;border:1px solid var(--lightgray);border-radius:12px;background:var(--light)}
li.qa-card::marker{content:none}
li.qa-card>.list-bullet,li.qa-card>.list-collapse-indicator{display:none}
.qa-q{font-family:var(--headerFont);font-weight:700;font-size:1.08rem;color:var(--dark);margin-bottom:.6rem;line-height:1.35}
.qa-q strong{font-weight:inherit}
.qa-tabs{display:flex;gap:.4rem;margin-bottom:.6rem}
.qa-panel>p:first-of-type:not(.qa-caption),.qa-panel{margin-top:0}
.qa-panel{line-height:1.6}
.qa-panel>ul{margin-top:.4rem}
.qa-caption{margin:.75rem 0 .25rem;font-size:.8rem;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:var(--gray)}
html.qa-js .qa-caption{display:none}
html.qa-js .qa-card[data-qa-active=ref] [data-qa-panel=deep],html.qa-js .qa-card[data-qa-active=deep] [data-qa-panel=ref]{display:none}
html:not(.qa-js) .qa-tabs,html:not(.qa-js) .qa-switch{display:none}
`

const script = `
function qaSetCard(card, k) {
  card.dataset.qaActive = k;
  for (const b of card.querySelectorAll(':scope > .qa-tabs [data-qa-tab]')) {
    const on = b.dataset.qaTab === k;
    b.setAttribute('aria-selected', on ? 'true' : 'false');
    b.tabIndex = on ? 0 : -1;
  }
}
let qaBound = null;
function qaSetup() {
  document.documentElement.classList.add('qa-js');
  const root = document.querySelector('article') || document.body;
  if (qaBound === root || !root.querySelector('.qa-card')) return;
  qaBound = root;
  const onClick = (e) => {
    const tab = e.target.closest('[data-qa-tab]');
    if (tab) {
      qaSetCard(tab.closest('.qa-card'), tab.dataset.qaTab);
      return;
    }
    const all = e.target.closest('[data-qa-all]');
    if (all) {
      const k = all.dataset.qaAll;
      for (const card of root.querySelectorAll('.qa-card')) qaSetCard(card, k);
      for (const b of all.parentElement.querySelectorAll('[data-qa-all]')) {
        b.setAttribute('aria-pressed', b === all ? 'true' : 'false');
      }
    }
  };
  const onKey = (e) => {
    const tab = e.target.closest('[data-qa-tab]');
    if (!tab || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    const card = tab.closest('.qa-card');
    const k = tab.dataset.qaTab === 'ref' ? 'deep' : 'ref';
    qaSetCard(card, k);
    card.querySelector(':scope > .qa-tabs [data-qa-tab="' + k + '"]').focus();
    e.preventDefault();
  };
  root.addEventListener('click', onClick);
  root.addEventListener('keydown', onKey);
  if (window.addCleanup) {
    window.addCleanup(() => {
      qaBound = null;
      root.removeEventListener('click', onClick);
      root.removeEventListener('keydown', onKey);
    });
  }
}
document.addEventListener('nav', qaSetup);
document.addEventListener('render', qaSetup);
qaSetup();
`

export function QaCards() {
  return {
    name: "QaCards",
    textTransform: (_ctx, src) => normalizeIndent(src),
    htmlPlugins: () => [rehypeQaCards],
    externalResources: () => ({
      css: [{ content: css, inline: true }],
      js: [{ script, loadTime: "afterDOMReady", contentType: "inline", moduleType: "module" }],
    }),
  }
}

export default QaCards

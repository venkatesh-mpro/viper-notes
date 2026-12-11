#!/usr/bin/env node
// System Design topic index for Viper Notes (SCOPE.md AD-20).
//
// Reads every page in content/01-System-Design/ (except index.md) and writes, between the
// markers in content/01-System-Design/index.md, one section per page: a link to the page, its
// `###` categories, and under each category the titles of its questions. A question is a list
// item written as the question cards expect (plugins/qa-cards):
//
//   - **The question**
//     - **Interview Reference:** short answer
//     - **Deep Dive:** long answer            (or **Beginner Deep Dive:**)
//
// Pages are ordered by an optional numeric `order:` in front matter, then by title.
//
// Usage:
//   node scripts/topic-index.mjs            dry run: prints the index, changes nothing
//   node scripts/topic-index.mjs --write    writes it into index.md
// On Vercel (VERCEL=1) it writes automatically. That change exists only in the build workspace
// and is never committed. Don't run --write locally unless you restore with
// `git checkout -- content` afterwards. Node built-ins only.

import { readdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"

export const FOLDER = "01-System-Design"
export const START = "<!-- topic-index:start -->"
export const END = "<!-- topic-index:end -->"

const REF = /^\s*[-*+]\s+\*\*\s*interview reference\s*:?\s*\*\*\s*:?/i
const DEEP = /^\s*[-*+]\s+\*\*\s*(?:beginner\s+)?deep dive\s*:?\s*\*\*\s*:?/i
const ITEM = /^(\s*)[-*+]\s+\*\*(.+?)\*\*/
const FENCE = /^\s*(`{3,}|~{3,})/

const indentOf = (line) => line.match(/^\s*/)[0].length

/** Same clean-up as the qa-cards plugin: CRLF to LF, leading non-breaking spaces to spaces. */
export function normalize(src) {
  return src
    .replace(/\r\n?/g, "\n")
    .replace(/^[ \t ]+/gm, (ws) => ws.replace(/ /g, " ").replace(/\t/g, "    "))
}

function frontMatter(src) {
  const match = src.match(/^---\n([\s\S]*?)\n---\n?/)
  const keys = {}
  if (!match) return { keys, body: src }
  for (const line of match[1].split("\n")) {
    const kv = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/)
    if (kv) keys[kv[1]] = kv[2].trim().replace(/^["']|["']$/g, "")
  }
  return { keys, body: src.slice(match[0].length) }
}

/**
 * Parse one page.
 * @param {string} markdown The page's Markdown, front matter included.
 * @returns {{ title: string | undefined, order: number | undefined,
 *   categories: { name: string | null, questions: string[] }[] }}
 */
export function parseTopics(markdown) {
  const { keys, body } = frontMatter(normalize(markdown))
  const lines = body.split("\n")

  // Blank out fenced code so nothing inside it counts.
  let fence = null
  const visible = lines.map((line) => {
    const f = line.match(FENCE)
    if (fence) {
      if (f && f[1][0] === fence[0] && f[1].length >= fence.length) fence = null
      return ""
    }
    if (f) {
      fence = f[1]
      return ""
    }
    return line
  })

  const categories = []
  let current = null
  const category = () => {
    if (!current) {
      current = { name: null, questions: [] }
      categories.push(current)
    }
    return current
  }

  for (let i = 0; i < visible.length; i++) {
    const line = visible[i]
    const heading = line.match(/^(#{1,6})\s+(.*?)\s*#*\s*$/)
    if (heading) {
      if (heading[1].length === 3) {
        current = { name: heading[2], questions: [] }
        categories.push(current)
      } else if (heading[1].length < 3) {
        current = null
      }
      continue
    }
    const item = line.match(ITEM)
    if (!item || REF.test(line) || DEEP.test(line)) continue

    // The item's block: following lines indented deeper than the item (blank lines included).
    const indent = item[1].length
    let hasRef = false
    let hasDeep = false
    for (let j = i + 1; j < visible.length; j++) {
      const next = visible[j]
      if (next.trim() && indentOf(next) <= indent) break
      if (REF.test(next)) hasRef = true
      else if (DEEP.test(next)) hasDeep = true
    }
    if (hasRef && hasDeep) category().questions.push(item[2].trim())
  }

  const order = keys.order !== undefined && keys.order !== "" ? Number(keys.order) : undefined
  return {
    title: keys.title || undefined,
    order: Number.isFinite(order) ? order : undefined,
    categories: categories.filter((c) => c.questions.length > 0),
  }
}

/** Sort pages: those with `order` first (ascending), then by title. */
export function sortPages(pages) {
  return [...pages].sort((a, b) => {
    const ao = a.order ?? Infinity
    const bo = b.order ?? Infinity
    if (ao !== bo) return ao - bo
    return a.title.localeCompare(b.title, "en", { sensitivity: "base" })
  })
}

/**
 * Render the index Markdown.
 * @param {{ slug: string, title: string, order?: number,
 *   categories: { name: string | null, questions: string[] }[] }[]} pages
 */
export function renderIndex(pages) {
  if (pages.length === 0) return "_No System Design pages yet._"
  const out = []
  for (const page of sortPages(pages)) {
    const label = page.title.replace(/\|/g, "/").replace(/\]\]/g, "] ]")
    out.push(`## [[${FOLDER}/${page.slug}|${label}]]`, "")
    for (const c of page.categories) {
      if (c.name) {
        out.push(`- **${c.name}**`)
        for (const q of c.questions) out.push(`  - ${q}`)
      } else {
        for (const q of c.questions) out.push(`- ${q}`)
      }
    }
    if (page.categories.length) out.push("")
  }
  return out.join("\n").trimEnd()
}

/** Put `index` between the markers of `hub` (or append the block if the markers are missing). */
export function insertIndex(hub, index) {
  const text = hub.replace(/\r\n?/g, "\n")
  const block = `${START}\n${index}\n${END}`
  const s = text.indexOf(START)
  const e = text.indexOf(END)
  if (s === -1 || e === -1 || e < s) return `${text.trimEnd()}\n\n${block}\n`
  return text.slice(0, s) + block + text.slice(e + END.length)
}

/** Read the folder and build the index Markdown. */
export function buildIndex(contentDir) {
  const dir = path.join(contentDir, FOLDER)
  const pages = readdirSync(dir)
    .filter((f) => f.endsWith(".md") && f !== "index.md")
    .map((f) => {
      const slug = f.slice(0, -3)
      const parsed = parseTopics(readFileSync(path.join(dir, f), "utf8"))
      return { slug, ...parsed, title: parsed.title ?? slug }
    })
  return renderIndex(pages)
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const write = process.argv.includes("--write") || process.env.VERCEL === "1"
  const contentDir = path.join(process.cwd(), "content")
  const hubPath = path.join(contentDir, FOLDER, "index.md")
  const index = buildIndex(contentDir)
  if (write) {
    writeFileSync(hubPath, insertIndex(readFileSync(hubPath, "utf8"), index))
    console.log(`[topic-index] Wrote the index into ${path.relative(process.cwd(), hubPath)}.`)
  } else {
    console.log(index)
    console.log("\n[topic-index] Dry run. Use --write to update index.md.")
  }
}

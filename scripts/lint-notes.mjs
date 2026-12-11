#!/usr/bin/env node
// Advisory content lint for Viper Notes (SCOPE.md AD-17, F-26).
//
// Checks every note in content/ (hub index.md files and content/templates/ are skipped):
//   - kebab-case filename
//   - front matter with title, tags and a YYYY-MM-DD date
//   - the six template headings, with a Mermaid block under "Diagram" ("TL;DR" → "Summary")
//   - questions with Interview Reference but no Deep Dive (or the reverse): they won't become cards
//   - indentation with non-breaking spaces, and a whole note pasted inside a code fence
//   - leftover template placeholders
//   - Google Drive / Docs / googleusercontent links (media policy)
// and every file in content/assets/: .webp or .svg, at most 500 KB.
//
// Usage:  node scripts/lint-notes.mjs            (always exits 0: advisory)
//         node scripts/lint-notes.mjs --strict   (exits 1 if anything is reported)
// In GitHub Actions, findings are shown as warning annotations on the PR.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const CONTENT = path.join(ROOT, 'content');
const ASSETS = path.join(CONTENT, 'assets');
const MAX_ASSET_BYTES = 500 * 1024;
const REQUIRED_HEADINGS = ['Summary', 'Trade-offs', 'Diagram', 'Bottlenecks', 'Curveball Q&A', 'Related'];
const PLACEHOLDERS = [
  '<Topic>',
  '2–4 lines an interviewee can recite',
  'A tricky follow-up question',
  'Scaling limits and failure modes.',
  '[[Other Note]]',
  'The question or concept',
  'The short answer to say in the interview.',
  'The longer explanation, with examples.',
];
const FORBIDDEN_HOSTS = /https?:\/\/(drive|docs)\.google\.com|googleusercontent\.com/i;

const strict = process.argv.includes('--strict');
const inActions = process.env.GITHUB_ACTIONS === 'true';
const findings = [];

const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/');
const report = (file, message) => findings.push({ file: rel(file), message });

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

function frontMatter(text) {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) return null;
  const keys = {};
  for (const line of match[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
    if (kv) keys[kv[1]] = kv[2].trim().replace(/^["']|["']$/g, '');
  }
  return { keys, body: text.slice(match[0].length) };
}

function section(body, heading) {
  const lines = body.split(/\r?\n/);
  const start = lines.findIndex((l) => l.trim() === `## ${heading}`);
  if (start === -1) return null;
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => /^##\s/.test(l));
  return (end === -1 ? rest : rest.slice(0, end)).join('\n');
}

// A bold bullet with only one of the two answer sub-bullets won't become a card.
function halfQuestions(body) {
  const lines = body.replace(/^[ \t\u00a0]+/gm, (ws) => ws.replace(/\u00a0/g, ' ')).split(/\r?\n/);
  const REF = /^\s*[-*+]\s+\*\*\s*interview reference\s*:?\s*\*\*/i;
  const DEEP = /^\s*[-*+]\s+\*\*\s*(?:beginner\s+)?deep dive\s*:?\s*\*\*/i;
  const problems = [];
  let inFence = false;
  lines.forEach((line, i) => {
    if (/^\s*(`{3,}|~{3,})/.test(line)) inFence = !inFence;
    const item = !inFence && line.match(/^(\s*)[-*+]\s+\*\*(.+?)\*\*/);
    if (!item || REF.test(line) || DEEP.test(line)) return;
    let ref = false;
    let deep = false;
    for (const next of lines.slice(i + 1)) {
      if (next.trim() && next.match(/^\s*/)[0].length <= item[1].length) break;
      if (REF.test(next)) ref = true;
      if (DEEP.test(next)) deep = true;
    }
    if (ref !== deep) {
      problems.push(
        `Question "${item[2].trim()}" has ${ref ? 'an Interview Reference but no Deep Dive' : 'a Deep Dive but no Interview Reference'}, so it won't show as a card.`,
      );
    }
  });
  return problems;
}

function lintNote(file) {
  const name = path.basename(file);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*\.md$/.test(name)) {
    report(file, `Filename "${name}" should be kebab-case (lowercase letters, digits, hyphens).`);
  }
  const text = readFileSync(file, 'utf8');
  const fm = frontMatter(text);
  if (!fm) {
    report(file, 'Missing front matter (--- block with title, tags, date) at the top.');
    return;
  }
  if (!fm.keys.title) report(file, 'Front matter is missing "title".');
  if (!('tags' in fm.keys)) report(file, 'Front matter is missing "tags".');
  if (!fm.keys.date) report(file, 'Front matter is missing "date" (YYYY-MM-DD).');
  else if (!/^\d{4}-\d{2}-\d{2}/.test(fm.keys.date)) {
    report(file, `Front matter "date" should look like YYYY-MM-DD, got "${fm.keys.date}".`);
  }
  for (const heading of REQUIRED_HEADINGS) {
    if (section(fm.body, heading) !== null) continue;
    if (heading === 'Summary' && section(fm.body, 'TL;DR') !== null) {
      report(file, 'Rename "## TL;DR" to "## Summary".');
    } else {
      report(file, `Missing template heading "## ${heading}".`);
    }
  }
  if (/^[ \t]*\u00a0/m.test(fm.body)) {
    report(
      file,
      'Some lines are indented with non-breaking spaces; use ordinary spaces (the site fixes this when it builds, but other tools may not).',
    );
  }
  const blocks = fm.body.trim().split(/\r?\n/);
  const opener = blocks[0]?.match(/^\s*(`{3,}|~{3,})/);
  if (opener && blocks.length > 1 && blocks.at(-1).trim() === opener[1]) {
    report(file, 'The whole note is inside a code fence, so it shows as raw text. Remove the first and last fence lines.');
  }
  for (const problem of halfQuestions(fm.body)) report(file, problem);
  const diagram = section(fm.body, 'Diagram');
  if (diagram !== null && !/```mermaid/.test(diagram)) {
    report(file, 'The "Diagram" section has no ```mermaid block.');
  }
  for (const placeholder of PLACEHOLDERS) {
    if (text.includes(placeholder)) report(file, `Template placeholder left in: "${placeholder}".`);
  }
  if (FORBIDDEN_HOSTS.test(text)) {
    report(file, 'Links to Google Drive/Docs media are not allowed; upload images through the CMS.');
  }
}

function lintAsset(file) {
  const name = path.basename(file);
  if (name === '.gitkeep') return;
  if (!/\.(webp|svg)$/i.test(name)) report(file, 'Images in content/assets/ should be .webp (or .svg).');
  const size = statSync(file).size;
  if (size > MAX_ASSET_BYTES) {
    report(file, `Image is ${(size / 1024).toFixed(0)} KB; the limit is ${MAX_ASSET_BYTES / 1024} KB.`);
  }
}

const files = walk(CONTENT);
const notes = files.filter(
  (f) =>
    f.endsWith('.md') &&
    path.basename(f) !== 'index.md' &&
    !rel(f).startsWith('content/templates/'),
);
notes.forEach(lintNote);
files.filter((f) => f.startsWith(ASSETS + path.sep)).forEach(lintAsset);

for (const { file, message } of findings) {
  console.log(inActions ? `::warning file=${file}::${message}` : `⚠ ${file}: ${message}`);
}
console.log(
  `\nChecked ${notes.length} notes. ${findings.length ? `${findings.length} finding(s).` : 'No findings.'}`,
);
process.exit(strict && findings.length ? 1 : 0);

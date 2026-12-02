#!/usr/bin/env node
// Contributor credits for Viper Notes (SCOPE.md AD-18).
//
// Works out who created and who edited each note from Git history, then appends a
// "Credits" callout to the end of every note before Quartz builds the site.
//
//   Created by  = author of the commit that added the file (renames are followed)
//   Edited by   = everyone else who authored or co-authored a commit touching it
//
// CMS saves are committed under the Editor's display name (Sveltia CMS Additions), and
// GitHub keeps them as commit authors or Co-authored-by trailers when PRs are merged.
// Bots and AI assistants are left out. Only display names are shown, never emails.
// A note can override the result with front matter:  credits: [Name One, Name Two]
//
// Usage:
//   node scripts/credits.mjs            dry run: prints the credits, changes nothing
//   node scripts/credits.mjs --write    appends credits to the note files
// On Vercel (VERCEL=1) it writes automatically. Those changes exist only in the build
// workspace and are never committed. Don't run --write locally unless you restore with
// `git checkout -- content` afterwards.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const REPO_URL = 'https://github.com/venkatesh-mpro/viper-notes.git';
const write = process.argv.includes('--write') || process.env.VERCEL === '1';

const git = (args, opts = {}) =>
  execFileSync('git', ['-c', 'core.quotepath=off', ...args], {
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
    ...opts,
  });

// Vercel clones shallowly. Fetch the full history so first authors are correct.
function ensureFullHistory() {
  try {
    if (git(['rev-parse', '--is-shallow-repository']).trim() !== 'true') return;
  } catch {
    console.warn('[credits] Not a git repository; credits use the generic fallback.');
    return;
  }
  for (const remote of [[], [REPO_URL]]) {
    try {
      git(['fetch', '--unshallow', '--quiet', ...remote], { timeout: 120_000 });
      console.log('[credits] Fetched full git history.');
      return;
    } catch {
      // try the next option
    }
  }
  console.warn('[credits] Could not unshallow; credits may be incomplete.');
}

const isExcluded = ({ name, email }) =>
  /\[bot\]/i.test(name) ||
  /\[bot\]@/i.test(email) ||
  /@anthropic\.com$/i.test(email) ||
  /^(github|github-actions|dependabot|web-flow)$/i.test(name);

// Display names come from editors' own settings, so keep only safe characters
// to stop Markdown or HTML injection.
const clean = (name) =>
  name
    .normalize('NFC')
    .replace(/[^\p{L}\p{N} .'\-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);

function parseTrailer(value) {
  const m = value.trim().match(/^(.*?)\s*<([^>]*)>$/);
  return m ? { name: m[1], email: m[2] } : null;
}

function collectCredits() {
  let log = '';
  try {
    log = git([
      'log',
      '--reverse',
      '-M',
      '--name-status',
      '--format=%x1d%an%x1f%ae%x1f%(trailers:key=Co-authored-by,valueonly,separator=%x1e)',
      '--',
      'content/',
    ]);
  } catch {
    return new Map();
  }

  const byFile = new Map(); // path -> ordered unique people
  for (const chunk of log.split('\x1d').slice(1)) {
    const [header, ...lines] = chunk.split('\n');
    const [an, ae, trailers = ''] = header.split('\x1f');
    const people = [{ name: an, email: ae }, ...trailers.split('\x1e').map(parseTrailer).filter(Boolean)]
      .filter((p) => p.name && !isExcluded(p))
      .map((p) => ({ ...p, name: clean(p.name) }))
      .filter((p) => p.name);

    for (const line of lines) {
      const parts = line.split('\t');
      if (parts.length < 2) continue;
      const status = parts[0][0];
      if (status === 'D') {
        byFile.delete(parts[1]);
        continue;
      }
      let path = parts[1];
      if (status === 'R' || status === 'C') {
        const [from, to] = [parts[1], parts[2]];
        const prev = byFile.get(from) ?? [];
        if (status === 'R') byFile.delete(from);
        byFile.set(to, [...prev]);
        path = to;
      }
      const list = byFile.get(path) ?? [];
      for (const person of people) {
        if (!list.some((p) => p.name.toLowerCase() === person.name.toLowerCase())) list.push(person);
      }
      byFile.set(path, list);
    }
  }
  return byFile;
}

const isNote = (path) =>
  path.startsWith('content/') &&
  path.endsWith('.md') &&
  !path.endsWith('/index.md') &&
  path !== 'content/index.md' &&
  !path.startsWith('content/templates/');

function frontMatterCredits(text) {
  const fm = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!fm) return null;
  const inline = fm[1].match(/^credits:\s*\[(.*)\]\s*$/m);
  if (inline) return inline[1].split(',').map((s) => clean(s.replace(/["']/g, ''))).filter(Boolean);
  const block = fm[1].match(/^credits:\s*\r?\n((?:\s+-\s+.*\r?\n?)+)/m);
  if (block) {
    return block[1]
      .split(/\r?\n/)
      .map((l) => clean(l.replace(/^\s+-\s+/, '').replace(/["']/g, '')))
      .filter(Boolean);
  }
  return null;
}

const bold = (names) => names.map((n) => `**${n}**`).join(', ');

function creditsBlock(names) {
  if (names.length === 0) return '> [!quote] Credits\n> Written by the Viper Notes community.';
  const [creator, ...editors] = names;
  const line = editors.length
    ? `Created by **${creator}** · Edited by ${bold(editors)}`
    : `Created by **${creator}**`;
  return `> [!quote] Credits\n> ${line}`;
}

ensureFullHistory();
const credits = collectCredits();
const tracked = git(['ls-files', 'content/']).split('\n').filter(isNote);

let count = 0;
for (const path of tracked) {
  if (!existsSync(path)) continue;
  const text = readFileSync(path, 'utf8');
  const names = frontMatterCredits(text) ?? (credits.get(path) ?? []).map((p) => p.name);
  const block = creditsBlock(names);
  if (write) {
    writeFileSync(path, `${text.replace(/\s*$/, '')}\n\n${block}\n`);
  } else {
    console.log(`${path}\n  ${block.split('\n')[1].replace(/^> /, '')}`);
  }
  count += 1;
}
console.log(`[credits] ${write ? 'Added credits to' : 'Computed credits for'} ${count} notes.`);

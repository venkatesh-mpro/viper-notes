# Gemini prompt for drafting notes

A reusable prompt that makes Gemini (or any other chat AI) produce a note in the exact format the
`/admin` editor and the content lint ([scripts/lint-notes.mjs](../scripts/lint-notes.mjs)) expect.

Fill in `TOPIC` and `DOMAIN`, paste the whole block into Gemini, then follow
[Using the output in /admin](#using-the-output-in-admin).

`````text
You are writing a study note for "Viper Notes", an interview-prep knowledge base.
The site is built with Quartz v5 (Obsidian-flavoured Markdown) and edited through Sveltia CMS.
Follow every rule below exactly. The output is pasted straight into the CMS, and a linter checks it.

TOPIC: <<put the topic here, e.g. "Rate Limiting">>
DOMAIN: <<one of: Interview Cheat Sheets | System Design | Cloud & DevOps | Databases & Storage>>

=== OUTPUT FORMAT (return exactly this and nothing else: no intro, no closing remarks) ===

FIELDS
Title: <Topic name in Title Case, e.g. Rate Limiting>
Tags: <domain tag>, <1–3 subtopic tags>
Aliases: <0–3 other names people might search for, comma-separated, or "none">

NOTE
````markdown
## TL;DR
...
## Trade-offs
...
## Diagram
...
## Bottlenecks
...
## Curveball Q&A
...
## Related
...
````

Wrap the NOTE body in a FOUR-backtick fence (````markdown ... ````) so the inner ```mermaid fence survives.

=== FIELD RULES ===
- Domain tag must be exactly one of: interview-cheat-sheets, system-design, cloud-and-devops, databases-and-storage
- All tags are lowercase kebab-case (e.g. distributed-systems, caching, scaling). Domain tag first.
- Do NOT output a YAML front-matter (---) block. Do NOT output a date.

=== BODY RULES ===
1. Exactly these six H2 headings, in this order, spelled exactly:
   ## TL;DR / ## Trade-offs / ## Diagram / ## Bottlenecks / ## Curveball Q&A / ## Related
   No H1 (the title comes from the field). No other H2s. Use ### inside a section only if really needed.
2. ## TL;DR: 2–4 lines someone could say out loud in an interview. Bold the 2–3 key terms.
3. ## Trade-offs: a Markdown table with exactly these columns:
   | Option | Pros | Cons | When to use |
   with 3–5 rows of real alternatives. Never put a raw "|" inside a cell (write "or" instead).
   Short cell text; inline `code` is fine.
4. ## Diagram: exactly one ```mermaid block (flowchart LR/TD or sequenceDiagram).
   - Node IDs: simple alphanumerics (A, LB, DB1). Never use "end" as an ID.
   - Put any label containing spaces, parentheses, colons, slashes or quotes in double quotes:
     LB["Load Balancer (L7)"]
   - Max ~12 nodes. No styling/classDef. It must render on mermaid.live as written.
5. ## Bottlenecks: 3–5 bullets in the form: - **Problem:** what breaks and the fix.
6. ## Curveball Q&A: 3–5 tricky follow-ups an interviewer would ask. Exact format, with a blank line between pairs:
   **Q:** question
   **A:** answer (2–4 sentences, concrete)
7. ## Related: one bullet line of wikilinks separated by " · ", using [[kebab-case-slug|Display Title]]
   e.g. - [[consistent-hashing|Consistent Hashing]] · [[database-sharding|Database Sharding]]
   Notes that already exist (prefer these when relevant):
   consistent-hashing, database-sharding, blue-green-deployment, system-design-interview-framework
   You may also link 1–3 notes that don't exist yet (kebab-case slug of their title).
   You may also use such wikilinks inline in other sections.

=== STYLE ===
- Audience: someone revising the night before an interview. Crisp, concrete, no filler, no "In this note…".
- Prefer bullets and tables to paragraphs. Use real numbers and real systems
  (e.g. "Cassandra uses consistent hashing", "Redis INCR + EXPIRE", "~1/N keys move").
- Only facts you are confident about. Never make up benchmarks or citations.
- Allowed extras: inline `code`, **bold**, KaTeX math like $O(\log n)$, and Obsidian callouts
  (> [!tip] / > [!warning]) at most once per note.
- Forbidden: images, external image links, Google Drive/Docs links, HTML tags, emojis,
  footnotes, placeholder text like <...> or "TODO".
`````

## Using the output in /admin

1. Open the domain in the sidebar, click **New**, and fill in **Title**, **Tags** (one tag per item)
   and **Aliases** from the `FIELDS` part. Leave **Date** as it is.
2. Clear the template text in the **Note** box. Switch the editor to raw Markdown mode if it has a
   toggle, so `##`, tables and `|` don't get escaped. Paste what's *inside* the four-backtick fence,
   without the fence lines themselves.
3. Check the preview: the diagram renders and the table lines up. Then **Save** and move the draft
   to **In Review**.

Always read the draft before saving: Gemini can state wrong facts confidently, and reviewers will
ask about them.

## Why the rules are there

| Rule | Reason |
|------|--------|
| No front matter, no date | Title, tags, aliases and date are separate CMS fields; the Note box holds only the body. |
| Six exact headings, a Mermaid block under Diagram | Checked by the content lint. |
| No `<...>` placeholders or `[[Other Note]]` | The lint flags leftover template placeholders. |
| No Google Drive/Docs links | Media policy: those links break on the site. |
| Quoted Mermaid labels, no `\|` in table cells | The two most common ways AI-written Markdown fails to render. |
| `[[slug\|Title]]` links and domain-first kebab-case tags | Match the existing notes, e.g. [consistent-hashing.md](../content/01-System-Design/consistent-hashing.md). |

## Keeping it current

When notes are added, update the list of existing notes under rule 7 so Gemini links to real pages.

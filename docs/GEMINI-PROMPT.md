# Gemini prompt for drafting System Design pages

A reusable prompt that makes Gemini (or any other chat AI) produce a System Design page in the
exact format the `/admin` editor, the question cards and the content lint
([scripts/lint-notes.mjs](../scripts/lint-notes.mjs)) expect.

Fill in `TOPIC`, paste the whole block into Gemini, then follow
[Using the output in /admin](#using-the-output-in-admin).

`````text
You are writing a System Design study page for "Viper Notes", an interview-prep site.
The site is built with Quartz v5 (Obsidian-flavoured Markdown) and edited through Sveltia CMS.
Follow every rule below exactly. The output is pasted straight into the CMS, and a linter checks it.

TOPIC: <<put the topic here, e.g. "Caching">>

=== OUTPUT FORMAT (return exactly this and nothing else: no intro, no closing remarks) ===

FIELDS
Title: <Topic name in Title Case, e.g. Caching>
Tags: system-design, <1–3 subtopic tags>
Aliases: <0–3 other names people might search for, comma-separated, or "none">

NOTE
````markdown
## Summary
...
## Trade-offs
...
## Questions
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

Wrap the NOTE body in a FOUR-backtick fence (````markdown ... ````) so the inner ```mermaid fence
survives. The person pasting copies only what is INSIDE that fence.

=== FIELD RULES ===
- All tags are lowercase kebab-case (e.g. caching, distributed-systems). system-design first.
- Do NOT output a YAML front-matter (---) block. Do NOT output a date.

=== BODY RULES ===
1. Exactly these seven H2 headings, in this order, spelled exactly:
   ## Summary / ## Trade-offs / ## Questions / ## Diagram / ## Bottlenecks / ## Curveball Q&A / ## Related
   No H1 (the title comes from the field). No other H2s.
2. ## Summary: 2–4 lines someone could say out loud in an interview. Bold the 2–3 key terms.
3. ## Trade-offs: a Markdown table with exactly these columns:
   | Option | Pros | Cons | When to use |
   with 3–5 rows of real alternatives. Never put a raw "|" inside a cell (write "or" instead).
4. ## Questions: the main part of the page. Group the questions under 3–6 ### category headings.
   Under each category, write 3–6 questions in EXACTLY this shape (the site turns each one into a
   card with two tabs, so the labels and indentation must be exact):

   ### Category name
   - **The question or concept, as a short title**
     - **Interview Reference:** The answer to say in the interview: 1–3 crisp sentences.
     - **Deep Dive:** The full explanation for a beginner: why it works, a concrete example,
       real numbers and real systems. It may continue with nested bullets, indented 4 spaces:
         - *Point:* detail
         - *Point:* detail

   - The question line starts with "- **" at the left margin and ends with "**".
   - The two answer lines are indented with exactly 2 ordinary spaces, start with "- **", and use
     the labels "Interview Reference:" and "Deep Dive:" spelled exactly, colon inside the bold.
   - Indent only with ordinary spaces. Never tabs, never non-breaking spaces.
   - Every question has both answers. Nothing else goes directly under a question.
5. ## Diagram: exactly one ```mermaid block (flowchart LR/TD or sequenceDiagram).
   - Node IDs: simple alphanumerics (A, LB, DB1). Never use "end" as an ID.
   - Put any label containing spaces, parentheses, colons, slashes or quotes in double quotes:
     LB["Load Balancer (L7)"]
   - Max ~12 nodes. No styling/classDef. It must render on mermaid.live as written.
6. ## Bottlenecks: 3–5 bullets in the form: - **Problem:** what breaks and the fix.
7. ## Curveball Q&A: 3–5 tricky follow-ups an interviewer would ask. Exact format, with a blank
   line between pairs:
   **Q:** question
   **A:** answer (2–4 sentences, concrete)
8. ## Related: one bullet line of wikilinks separated by " · ", using [[kebab-case-slug|Display Title]]
   e.g. - [[caching|Caching]] · [[rate-limiting|Rate Limiting]]
   Link other System Design topics (kebab-case slug of their title), existing or not.

=== STYLE ===
- Audience: someone revising the night before an interview. Crisp, concrete, no filler.
- Use real numbers and real systems (e.g. "Redis INCR + EXPIRE", "~1/N keys move").
- Only facts you are confident about. Never make up benchmarks or citations.
- Allowed extras: inline `code`, **bold**, *italics*, KaTeX math like $O(\log n)$, and Obsidian
  callouts (> [!tip] / > [!warning]) at most once per page.
- Forbidden: images, external image links, Google Drive/Docs links, HTML tags, emojis,
  footnotes, placeholder text like <...> or "TODO".
`````

## Using the output in /admin

1. Open **System Design** in the sidebar, click **New**, and fill in **Title**, **Tags** (one tag
   per item) and **Aliases** from the `FIELDS` part. Leave **Date** as it is. **Order** is
   optional: it sets the page's position in the System Design index (lower comes first).
2. Clear the template text in the **Note** box. **Switch the editor to Markdown mode first**, so
   `##`, tables, `|` and indentation survive.
3. In Gemini, copy only what's **inside** the four-backtick fence: use the copy button on the code
   block, not the whole answer. Paste it. The first line in the Note box must be `## Summary`,
   not a line of backticks. (A note pasted with the fence lines shows as one block of raw text.)
4. Check the preview: the diagram renders and the table lines up. Then **Save** and move the draft
   to **In Review**.

Always read the draft before saving: Gemini can state wrong facts confidently, and reviewers will
ask about them.

## Why the rules are there

| Rule | Reason |
|------|--------|
| No front matter, no date | Title, tags, aliases, order and date are separate CMS fields; the Note box holds only the body. |
| Seven exact headings, a Mermaid block under Diagram | Checked by the content lint. |
| The exact question shape and labels | The site builds a card from each question only when it finds the bold title with **Interview Reference:** and **Deep Dive:** sub-bullets. The lint warns about questions with only one of them. |
| Ordinary-space indentation | Markdown ignores non-breaking spaces, so the answers would merge into the question's paragraph. The site repairs this on build, and the lint warns. |
| Copy only inside the fence | A note pasted with its fence lines renders as raw text. The lint warns. |
| No `<...>` placeholders or `[[Other Note]]` | The lint flags leftover template placeholders. |
| No Google Drive/Docs links | Media policy: those links break on the site. |
| Quoted Mermaid labels, no `\|` in table cells | The two most common ways AI-written Markdown fails to render. |

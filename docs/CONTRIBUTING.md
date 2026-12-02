# Editor Guide — Viper Notes

Welcome! This guide covers everything you need to write and update notes on
[Viper Notes](https://viper-notes.vercel.app). You don't need a GitHub account or any technical setup:
everything happens in your browser.

## How it works in one minute

1. You write or edit a note in the editor at **https://viper-notes.vercel.app/admin**.
2. When you **Save**, your change is stored as a **draft**. It is *not* live yet.
3. You mark it **In Review** when it's ready.
4. The site owner reviews it, may leave comments, and then publishes it.
5. About a minute after it's published, it appears on the public site.

Nothing you do can break the live site: every change is reviewed first.

---

## 1. Signing in

1. Open **https://viper-notes.vercel.app/admin**.
2. Enter the **username** and **temporary password** the owner sent you.
3. The first time, you'll be asked to choose your own password (at least 12 characters).
   Store it in a password manager.

Forgot your password? Ask the owner to reset it. You'll get a new temporary password.

### Your name in the credits

Every note ends with a **Credits** box: "Created by …" for the person who wrote it, and
"Edited by …" for everyone who improved it later. You're added automatically when your change is
published, under your **display name**. Set it to the name you want credited under **Settings → Account**.

## 2. Writing a new note

1. In the left sidebar, pick the domain the note belongs to:
   **Interview Cheat Sheets**, **System Design**, **Cloud & DevOps**, or **Databases & Storage**.
2. Click **New**.
3. Fill in the fields:
   - **Title**: the topic, e.g. *Rate Limiting*. **The note's web address is created from the title
     on the first save and never changes**, so get it right before saving.
   - **Tags**: the domain first, then subtopics, e.g. `system-design`, `caching`.
   - **Aliases**: other names people might search for, e.g. *Throttling*. Optional.
   - **Date**: filled in for you.
   - **Note**: already contains the template. Replace each placeholder with your content.
4. Click **Save**. Your draft is stored, but it's not public yet.

### The note template

Every note has the same six sections, in this order, so readers always know where to look:

| Section | What to write |
|---------|---------------|
| **TL;DR** | 2–4 lines someone could say out loud in an interview. |
| **Trade-offs** | A table of options with pros, cons and when to use each. |
| **Diagram** | A Mermaid diagram (see below). |
| **Bottlenecks** | Scaling limits and failure modes. |
| **Curveball Q&A** | Tricky follow-up questions an interviewer might ask, with answers. |
| **Related** | Links to related notes. |

Keep notes short and focused: one topic per note. If it's getting long, split it into two
notes and link them.

### Linking to other notes

Write the other note's title in double square brackets:

```
[[Consistent Hashing]]
[[database-sharding|Sharding]]      ← shows "Sharding" as the link text
```

Links to notes that don't exist yet are fine. They show where a new note is needed.

### Diagrams

Use a Mermaid code block in the **Diagram** section. The template includes a starter:

````
```mermaid
flowchart LR
  Client --> LoadBalancer --> Server
```
````

Mermaid has a live editor at https://mermaid.live where you can try diagrams before pasting them.

### Images

Prefer Mermaid diagrams. If you really need an image, use the image button in the editor to upload it.
It's converted to a compact `.webp` automatically.

**Don't** paste Google Drive, Google Photos or other links to images hosted elsewhere. They
break on the site and will be sent back.

## 3. Editing an existing note

1. Open the domain in the sidebar and click the note.
2. Make your changes and click **Save**.

The live note stays as it is until your change is reviewed and published.

If someone else has the note open, you'll see it's **locked**. Wait until they're done.

## 4. Sending your work for review

Your saved drafts appear in the **Workflow** view, with one of these statuses:

| Status | Meaning |
|--------|---------|
| **Draft** | Work in progress. Only you are working on it. |
| **In Review** | Ready for the owner to look at. Move it here when you're done. |
| **Ready** | Approved and waiting to be published. |

To submit, open your draft and change its status to **In Review**.

### Feedback

If the owner asks for changes, you'll see their **comments** on the note, and it will be back in
**Draft**. Make the changes, **Save**, and move it to **In Review** again.

Once the owner publishes it, the note goes live within about a minute.

## 5. Things only the owner can do

To keep links and structure stable, these are owner-only. Just ask if you need one of them:

- Publishing changes
- Deleting a note
- Renaming or moving a note (changing its web address)
- Editing the domain overview pages (the hub pages)
- Adding a new domain

## 6. Writing tips

- Write for someone revising the night before an interview: crisp, concrete, no filler.
- Prefer tables and bullet points over long paragraphs.
- Give real numbers and real systems where you can, e.g. "Cassandra uses consistent hashing".
- Link generously to other notes. Links are what build the knowledge graph.
- Check facts you're unsure of. Reviewers will ask.

Thanks for contributing! 🙌

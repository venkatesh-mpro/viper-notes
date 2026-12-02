---
title: System Design Interview Framework
tags: [interview-cheat-sheets, system-design]
aliases: []
date: 2026-12-02
---

## TL;DR
Spend the first ~10 minutes on **requirements and estimates**, then sketch a **high-level design**,
**deep-dive** into the one or two hardest components, and finish by naming **bottlenecks and
trade-offs**. Drive the conversation, think out loud, and check in with the interviewer at each step.

## Trade-offs
| Option | Pros | Cons | When to use |
|--------|------|------|-------------|
| Breadth-first (cover every component lightly) | Shows you see the whole system | Can look shallow | Junior/mid roles, or vague prompts |
| Depth-first (go deep on one component early) | Shows real expertise | Risks never finishing the design | Senior roles, when the interviewer steers you |
| Estimate up front | Grounds every later decision in numbers | Costs 3–5 minutes | Almost always; skip only if told to |

## Diagram
```mermaid
flowchart LR
  A[1. Requirements<br/>functional + non-functional] --> B[2. Estimates<br/>QPS, storage, bandwidth]
  B --> C[3. API + data model]
  C --> D[4. High-level design]
  D --> E[5. Deep dive<br/>1–2 hard parts]
  E --> F[6. Bottlenecks,<br/>trade-offs, wrap-up]
```

## Bottlenecks
- **Time:** the most common failure is running out of time before the deep dive. Timebox each phase.
- **Unstated assumptions:** say every assumption out loud ("I'll assume reads outnumber writes 100:1").
- **Single points of failure:** always name them before the interviewer does.

## Curveball Q&A
**Q:** The interviewer says "assume 10× the traffic." What do you do first?
**A:** Re-run the estimates, then find which component breaks first. Usually that's the database, so talk
about caching, read replicas, or [[database-sharding|sharding]]. Don't redesign everything from scratch.

**Q:** How do you spread keys across a cache cluster that grows and shrinks?
**A:** With [[consistent-hashing|consistent hashing]], so only about 1/N of the keys move when a node changes.

## Related
- [[consistent-hashing|Consistent Hashing]] · [[database-sharding|Database Sharding]] · [[blue-green-deployment|Blue-Green Deployment]]

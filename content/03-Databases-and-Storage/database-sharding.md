---
title: Database Sharding
tags: [databases-and-storage, scaling]
aliases: [Sharding, Horizontal Partitioning]
date: 2026-12-02
---

## TL;DR
**Sharding** splits one logical database across many machines by a **shard key**. Each shard holds a
subset of rows. It scales writes and storage beyond one machine, but makes cross-shard queries,
transactions, and rebalancing much harder. Choosing the shard key is the most important decision.

## Trade-offs
| Option | Pros | Cons | When to use |
|--------|------|------|-------------|
| Range-based | Range scans are efficient | Hot spots on recent or popular ranges | Time-series data with careful key design |
| Hash-based | Even distribution | Range queries hit every shard; resharding is painful without [[consistent-hashing\|consistent hashing]] | High write volume, point lookups |
| Directory / lookup-based | Flexible placement, easy moves | The lookup service is a bottleneck and a single point of failure | Multi-tenant SaaS (shard per tenant) |

## Diagram
```mermaid
flowchart LR
  App[Application] --> R{Shard Router<br/>key → shard}
  R --> S1[(Shard 1<br/>users A–H)]
  R --> S2[(Shard 2<br/>users I–Q)]
  R --> S3[(Shard 3<br/>users R–Z)]
```

## Bottlenecks
- **Hot shards:** a skewed key, such as a celebrity user, overloads one shard.
- **Cross-shard joins and transactions:** these need scatter-gather queries or distributed transactions.
- **Resharding:** moving data while staying online is slow and risky. Plan for it from the start.

## Curveball Q&A
**Q:** How do you pick a shard key?
**A:** High cardinality, an even spread of traffic, and present in most queries, so that a query hits one
shard. `user_id` is often good. `created_at` alone is bad because all new writes land on one shard.

**Q:** When should you *not* shard?
**A:** When vertical scaling, read replicas, caching, or archiving old data would solve the problem. Sharding is
hard to undo, so it's the last resort, not the first.

## Related
- [[consistent-hashing|Consistent Hashing]] · [[system-design-interview-framework|System Design Interview Framework]] · [[blue-green-deployment|Blue-Green Deployment]]

---
title: Blue-Green Deployment
tags: [cloud-and-devops, deployment]
aliases: []
date: 2026-12-02
---

## TL;DR
Run two identical production environments. **Blue** serves live traffic while **green** gets the new
release. After green passes its checks, switch the router or load balancer to green. To roll back,
switch back. Releases have no downtime and rollback is instant, but you need twice the capacity
during the switch.

## Trade-offs
| Option | Pros | Cons | When to use |
|--------|------|------|-------------|
| Blue-green | Instant switch and rollback, easy to reason about | 2× capacity, all users switch at once | Stateless services, high-stakes releases |
| Canary | Limits the blast radius, real-traffic signal | Slower, needs good metrics | Large user bases, risky changes |
| Rolling update | No extra capacity | Mixed versions live, slower rollback | Default in Kubernetes for routine releases |

## Diagram
```mermaid
flowchart LR
  U[Users] --> LB{Load Balancer}
  LB -- live --> B[Blue v1]
  LB -. after switch .-> G[Green v2]
  B --> DB[(Shared Database)]
  G --> DB
```

## Bottlenecks
- **Database schema changes:** both versions share the database, so migrations must be backward-compatible
  (expand, then migrate, then contract).
- **Long-lived connections:** WebSockets and sessions on blue need draining before blue is retired.
- **Cost:** keeping two full environments doubles infrastructure during releases.

## Curveball Q&A
**Q:** How do you handle a database migration in blue-green?
**A:** Make it backward-compatible. First add new columns or tables that the old code ignores. Deploy green.
Backfill the data. Remove old columns only after blue is retired. Never ship a breaking schema change in the
same step as the switch.

**Q:** Blue-green or canary?
**A:** Blue-green when you want a simple, all-or-nothing switch with instant rollback. Canary when you want to
limit how many users a bad release reaches.

## Related
- [[system-design-interview-framework|System Design Interview Framework]] · [[database-sharding|Database Sharding]]

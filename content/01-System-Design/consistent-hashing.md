---
title: Consistent Hashing
tags: [system-design, distributed-systems]
aliases: []
date: 2026-12-02
---

## TL;DR
Map both nodes and keys onto the same hash **ring**. Each key belongs to the first node clockwise
from it. When a node joins or leaves, only the keys in its arc move: about **1/N of the keys**,
instead of almost all of them with `hash(key) % N`. **Virtual nodes** smooth out uneven load.

## Trade-offs
| Option | Pros | Cons | When to use |
|--------|------|------|-------------|
| `hash(key) % N` | Trivial, perfectly even | Almost every key moves when N changes | Fixed-size clusters |
| Consistent hashing + virtual nodes | Minimal key movement, tunable balance | More metadata, ring lookups | Caches and storage that grow and shrink |
| Rendezvous (HRW) hashing | Simple, no ring to store, even spread | O(N) per lookup | Small N, or picking k replicas |

## Diagram
```mermaid
flowchart LR
  K1((key A)) --> N1[Node 1]
  K2((key B)) --> N2[Node 2]
  K3((key C)) --> N3[Node 3]
  N1 -. next clockwise .-> N2
  N2 -. next clockwise .-> N3
  N3 -. wraps around .-> N1
```

## Bottlenecks
- **Hot keys:** one very popular key still overloads one node. Fix with replication or by splitting the key.
- **Uneven arcs:** without virtual nodes, a few physical nodes own most of the ring.
- **Rebalancing traffic:** moving keys still costs bandwidth, so throttle the migration.

## Curveball Q&A
**Q:** Why do we need virtual nodes?
**A:** With only a few physical nodes, their positions on the ring are random, so their arcs differ a lot in
size. Giving each physical node 100–200 virtual positions evens out the load, and lets bigger machines take
more positions.

**Q:** Where is this used in real systems?
**A:** In distributed caches and in Dynamo-style databases such as Cassandra. It's also one way to route
keys in [[database-sharding|database sharding]].

## Related
- [[database-sharding|Database Sharding]] · [[system-design-interview-framework|System Design Interview Framework]]

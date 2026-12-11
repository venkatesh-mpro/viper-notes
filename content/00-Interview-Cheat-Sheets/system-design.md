---
title: system design
tags: []
aliases: []
date: 2026-12-11
---

````plain
## TL;DR
System design translates functional product goals and **non-functional requirements** (latency, availability, consistency, durability) into concrete distributed components backed by **first-principles capacity estimation**.
Modern hardware handles massive load on a single node (10k to 30k QPS on tuned PostgreSQL, 100k+ QPS on Redis), so every added cache, queue, or shard must be justified by **structured trade-offs** rather than memorized architecture templates.
Anchor every interview in a repeatable framework—scoping constraints, defining APIs and data ownership, sketching a clean baseline flow, and deep-diving the true tail-latency or failure bottlenecks.


## Trade-offs
| Option | Pros | Cons | When to use |
| --- | --- | --- | --- |
| Vertical Scaling (Scale-Up) | Zero network hops, full ACID joins, simple ops | Hard silicon ceiling, Single Point of Failure (SPOF) | Early-stage systems under 20k SQL QPS or datasets fitting on one NVMe node |
| Horizontal Scaling (Scale-Out) | Near-infinite capacity, multi-node fault tolerance | Requires sharding, distributed consensus, network overhead | Web-scale traffic exceeding single-node IOPS, RAM, or regional availability targets |
| Stateless Compute Tier | Instant autoscaling, simple L7 round-robin routing, zero-downtime deploys | Adds 0.5 ms network hop per request to fetch external state | REST or GraphQL API tiers, microservices, worker pools |
| Stateful Compute Tier | Sub-microsecond local memory access, persistent client sockets | Sticky routing, complex state migration and crash recovery | Databases, WebSocket gateways, in-memory order matching engines |
| Precomputed Push (Fan-Out on Write) | $O(1)$ sub-10 ms reads from Redis cache | Massive write amplification for high-follower hot keys | Read-heavy feeds (100:1 read-to-write) for normal accounts, paired with pull for celebrities |


### Design Scope and Paradigms
- **System Analysis vs. System Design**
  - **Interview Reference:** System analysis defines *what* problem must be solved by uncovering business rules, edge cases, and correctness invariants, whereas system design defines *how* services, APIs, and storage engines coordinate to meet those rules under load.
  - **Beginner Deep Dive:** Think of system analysis as detective work before laying bricks. If asked to build a payment service, analysis asks whether retries can double-charge a card, how fast merchants need settlement, and what audit laws apply. System design then builds the machinery—an API gateway enforcing `Idempotency-Key` headers, an ACID relational ledger, and an outbox event stream. Beginners often fail interviews by skipping analysis and immediately drawing Kafka and sharded NoSQL for a system that only processes 50 writes per second.
- **High-Level Design (HLD) vs. Low-Level Design (LLD) and Object-Oriented Design (OOD)**
  - **Interview Reference:** HLD defines macro-architecture across process and network boundaries (load balancers, microservices, databases, caches, queues, replication), while LLD and OOD define intra-process code architecture (classes, interfaces, SOLID principles, design patterns, and concurrency locks).
  - **Beginner Deep Dive:** HLD is city planning: deciding where highways, water mains, and power substations go so millions of citizens do not cause gridlock. LLD/OOD is the interior blueprint of one building: modeling clean entities, applying Composition over Inheritance, the Law of Demeter, and Dependency Inversion, and choosing GoF patterns (such as Strategy for swappable rate-limiting algorithms or Observer for in-memory event buses) alongside thread-safety primitives (`Mutex`, `ReadWriteLock`, atomic `CAS`). HLD optimizes distributed cost, availability, and latency; LLD optimizes code modularity, testability, and bug-free extensibility.
- **Functional vs. Non-Functional Requirements**
  - **Interview Reference:** Functional requirements (FRs) specify user-visible features and API behaviors (verbs and inputs/outputs), while non-functional requirements (NFRs) constrain operational runtime qualities (latency percentiles, throughput, availability nines, consistency, durability, security).
  - **Beginner Deep Dive:** A single Python Flask process backed by SQLite satisfies every functional requirement of X/Twitter (post tweet, follow user, view timeline) for 10 users. Non-functional requirements are the sole reason distributed systems exist: demanding `p99` timeline reads under 200 ms at 300,000 RPS with 99.99% uptime forces you to introduce L7 load balancers, Redis timeline caches, multi-AZ read replicas, and asynchronous fan-out workers. Every component added to a whiteboard must directly answer a specific NFR.
- **Architectural Characteristics ("-ilities")**
  - **Interview Reference:** The "-ilities" quantify structural trade-offs: **Reliability** (correctness despite faults), **Scalability** (handling load growth), **Availability** (uptime ratio), **Maintainability** (Operability, Simplicity, Evolvability), **Elasticity** (auto-sizing to demand), **Recoverability** (RPO/RTO restoration), **Modularity** (decoupled boundaries), and **Configurability** (runtime tuning without redeploys).
  - **Beginner Deep Dive:** Beginners often conflate these terms, so distinguish each cleanly from first principles:
    - *Reliability:* Continuing to deliver *correct* data even when disks corrupt bits, networks drop packets, or engineers push bad configs (achieved via checksums, Write-Ahead Logs, quorum writes, and idempotent retries).
    - *Scalability:* Maintaining stable latency when traffic grows by adding proportional hardware resources, quantified across specific load parameters (RPS, payload size, or fan-out ratio).
    - *Availability:* Percentage of valid requests served successfully over a year, measured in "nines"—99.9% ("three nines") allows 8.76 hours of annual downtime, 99.99% ("four nines") allows 52.6 minutes, and 99.999% ("five nines") allows 5.26 minutes.
    - *Maintainability:* Most software cost is ongoing maintenance rather than initial coding, split into **Operability** (rich telemetry, health checks, and automation for SREs), **Simplicity** (hiding accidental complexity behind clean abstractions rather than creating a tangled "big ball of mud"), and **Evolvability** (making schema and feature changes safe and fast).
    - *Elasticity:* Automatically adding and removing compute nodes as live load fluctuates (for example, Kubernetes Horizontal Pod Autoscalers spinning up pods during flash sales and scaling down overnight to save cloud spend).
    - *Recoverability:* Bounding disaster damage via **RPO** (Recovery Point Objective: maximum tolerable data loss window, such as 0 seconds with synchronous replication vs. 5 minutes with async snapshots) and **RTO** (Recovery Time Objective: maximum time to restore service).
    - *Modularity:* Encapsulating domain logic behind strict API contracts so teams modify or deploy one module without cascading breakage across neighboring codebases.
    - *Configurability:* Pushing dynamic rules—feature flags, rate-limit quotas, circuit-breaker thresholds—through a control plane (`etcd`, ZooKeeper, AWS AppConfig) in seconds without recompiling or restarting binaries.
- **Engineering Design Docs, RFCs and Architecture Decision Records (ADRs)**
  - **Interview Reference:** Design Docs and RFCs (Requests for Comments) align cross-team stakeholders on goals, non-goals, architecture blueprints, and rejected options *before* writing code, while ADRs are short, immutable Git-tracked records logging a single architectural decision and its context.
  - **Beginner Deep Dive:** Writing prose exposes flawed assumptions ten times cheaper than refactoring production microservices. A strong RFC explicitly documents Context, Goals, Non-Goals (preventing scope creep), API/Data Schemas, Failure & Security Modes, Cost Estimates, and Alternatives Considered so peers can stress-test edge cases asynchronously. Once ratified, teams commit a 1-page ADR (for example, `adr-004-use-sse-over-websockets-for-llm-streaming.md`) marked `Accepted` or `Superseded`; two years later, new hires know *why* a constraint exists instead of repeating failed experiments.
- **Engineering Level Expectations (Mid-Level L4, Senior L5, Staff and Principal L6+)**
  - **Interview Reference:** L4 interviews assess clean execution of standard building blocks on well-defined problems; L5 interviews test autonomous pacing, trade-off justification, and deep dives into failure/scaling bottlenecks; L6+ interviews evaluate ambiguity resolution, platform-wide invariants, multi-year evolvability, and FinOps economics.
  - **Beginner Deep Dive:** Knowing the rubric prevents misallocating your 45 minutes:
    - *Mid-Level (L4):* Prompts have clear contracts (URL shortener, rate limiter, view counter). Interviewers expect methodical structure—clean REST endpoints, sensible SQL vs. NoSQL schema, basic Redis cache-aside, and stateless horizontal scaling—with light prompting during the deep dive.
    - *Senior (L5):* You must drive the clock yourself, finishing requirements and the high-level blueprint in ~15–20 minutes to reserve 20+ minutes for unassisted deep dives on race conditions, cache stampedes, shard rebalancing, and consistency trade-offs.
    - *Staff / Principal (L6+):* Prompts are ambiguous or foundational infrastructure (distributed cron scheduler, global payment ledger, real-time ad auction). You are expected to negotiate product constraints, prove correctness under network partitions and clock skew (fencing tokens, consensus quorums), keep operational complexity manageable for engineering orgs, and optimize hardware cost per million requests.


### Core Performance and Scaling Trade-Offs
- **Performance vs. Scalability (Single-User Efficiency vs. Load Scalability)**
  - **Interview Reference:** A **performance issue** means an isolated request is slow for a single user on an idle system; a **scalability issue** means the system is fast for one user but degrades as concurrent load increases.
  - **Beginner Deep Dive:** Suppose loading a profile page takes 2.5 seconds with only one test user online because the ORM fires $N+1$ unindexed SQL queries—that is a performance problem, solved by adding a composite B-Tree index, batching queries, or reducing payload serialization overhead. If that endpoint runs in 8 ms for one user, but shoots up to 3,000 ms when 15,000 users arrive simultaneously due to database lock contention or thread-pool starvation, that is a scalability problem, solved by stateless horizontal replication, read caches, connection pooling (PgBouncer), or partitioning.
- **Latency vs. Throughput vs. Bandwidth**
  - **Interview Reference:** **Response time** is total client-observed duration (service time + network delay + queueing delay), **latency** is time spent waiting in flight or queues, **throughput** is completed work per unit time (RPS/QPS or MB/s), and **bandwidth** is maximum raw channel capacity (Gbps).
  - **Beginner Deep Dive:** Picture a water pipe: bandwidth is the pipe's diameter (max possible flow rate, such as a 10 Gbps NIC), latency is how many seconds one drop takes to travel from end to end, and throughput is total liters delivered per second. Systems constantly trade latency against throughput: Kafka buffers records for 5 ms before flushing a compressed batch over TCP—slightly increasing single-message latency in exchange for an order-of-magnitude jump in disk and network throughput. Also note workload shape: 100,000 RPS of 1 KB JSON payloads (CPU/syscall bound) requires a completely different architecture than 1 RPS of 100 MB video chunks (NIC bandwidth bound), despite identical 100 MB/s data throughput.
- **Tail Latency Amplification (p95, p99, p99.9) and "The Tail at Scale"**
  - **Interview Reference:** Percentile metrics (`p95`, `p99`, `p99.9`) measure the slowest 5%, 1%, and 0.1% of requests; when one user request fans out in parallel to $N$ backend services, end-to-end latency equals the slowest child call, causing **tail latency amplification** ($P(\text{slow}) = 1 - (1 - p)^N$).
  - **Beginner Deep Dive:** Arithmetic mean latency hides severe production pain—and high-value customers with the largest histories or shopping carts usually hit the `p99.9` tail! Even if each microservice node only experiences a transient `p99` hiccup 1% of the time (from JVM Garbage Collection pauses, SSD LSM-tree compaction, or cloud noisy neighbors), fanning one user request across 100 parallel nodes yields a $1 - (1 - 0.01)^{100} \approx 63\%$ chance that the user sees a slow response. Jeff Dean and Luiz Barroso's *"The Tail at Scale"* popularized **hedged requests** (sending a duplicate read to a second replica if the first has not replied by the `p95` mark, cancelling the straggler—cutting Google's `p99.9` from 1,800 ms to 74 ms for just 2% extra load), alongside request coalescing and thread-per-core non-GC engines (Discord shrank 177 Cassandra nodes to 72 C++ ScyllaDB nodes plus Rust data-service coalescing, dropping message-read `p99` from 40–125 ms to 15 ms).
- **Vertical Scaling (Scale-Up) vs. Horizontal Scaling (Scale-Out)**
  - **Interview Reference:** **Vertical scaling** upgrades CPU, RAM, and NVMe disks on one machine for simplicity and local speed, while **horizontal scaling** spreads traffic across fleets of commodity servers for fault tolerance and unbounded growth.
  - **Beginner Deep Dive:** Cloud VMs in 2026 offer 128 to 192+ vCPUs, multi-terabyte RAM, and local NVMe arrays pushing 3 to 14 GB/s—meaning one well-indexed PostgreSQL box handles 5,000 to 30,000 QPS without distributed transaction headaches or cross-network joins. However, vertical scaling hits a physical hardware ceiling, scales cost super-linearly at the top end, and leaves a hardware SPOF (if that box dies, downtime occurs during failover). Mature architectures scale up to a cost-efficient sweet spot per node, then scale out horizontally via stateless compute pools, read replicas, and partitioned storage.
- **Stateful vs. Stateless Service Design**
  - **Interview Reference:** **Stateless services** store zero client session or durable data in local process memory between requests so any instance can serve any call, while **stateful services** retain authoritative data, locks, or open sockets tied to specific node identities.
  - **Beginner Deep Dive:** If App Server 1 keeps a user's shopping cart or rate-limit counter in local heap memory, the load balancer must pin that user to Server 1 (sticky sessions); when Server 1 restarts or scales out, sessions break or edge nodes suffer "phantom bursts" where a client bursts $N \times \text{limit}$ across $N$ uncoordinated servers. Moving session and counter state to an atomic shared tier (Redis with Lua scripts) makes the app tier completely stateless, enabling effortless L7 load balancing, instant spot-instance replacement, and safe deployments. Reserve stateful topologies strictly for databases, stream brokers, and persistent WebSocket/WebRTC hubs routed via consistent hashing.


### First-Principles Math and Capacity Estimation
> [!tip] Run napkin math only at decision boundaries (such as proving whether the hot working set fits in 64 GB Redis RAM or forces sharding), rather than reciting blind arithmetic at the start of an interview.


- **Powers of Two and Data Volume Units**
  - **Interview Reference:** Map binary powers to decimal prefixes via $2^{10} = 1,024 \approx 10^3$: $2^{10} \approx 1\text{ KB}$, $2^{20} \approx 1\text{ MB}$ ($10^6$), $2^{30} \approx 1\text{ GB}$ ($10^9$), $2^{40} \approx 1\text{ TB}$ ($10^{12}$), and $2^{50} \approx 1\text{ PB}$ ($10^{15}$).
  - **Beginner Deep Dive:** Capacity math is about picking the right order of magnitude (within 2x), not exact decimal places. Memorize core primitive sizes so schema sizing takes 10 seconds: ASCII character = 1 B, UTF-8 character = 1 to 4 B, `int32` or IPv4 = 4 B, 64-bit `Snowflake ID` or Unix `timestamp` or `double` = 8 B, `UUID` = 16 B, standard metadata JSON/row = 0.5 to 2 KB, compressed web thumbnail = 50 to 200 KB, high-res photo = 1 to 3 MB. Always separate storage **Bytes (B)** from network **bits (b)**: $1\text{ Byte} = 8\text{ bits}$, and dividing nominal Gbps by 10 accounts for TCP/TLS framing overhead (1 Gbps NIC $\approx 100\text{ MB/s}$ sustained throughput; 10 Gbps NIC $\approx 1\text{ GB/s}$).
- **Latency Numbers Every Programmer Should Know**
  - **Interview Reference:** Anchor hardware tiers by order of magnitude: CPU L1 cache $\approx 0.5\text{ to }1\text{ ns}$, L2 cache $\approx 4\text{ to }7\text{ ns}$, Mutex lock/unlock $\approx 25\text{ ns}$, Main RAM $\approx 100\text{ ns}$, NVMe SSD random 4 KB read $\approx 15\text{ to }150\ \mu\text{s}$ (sequential read $1\text{ to }14\text{ GB/s}$, $\approx 0.25\text{ to }1\text{ ms}$ per MB), Intra-AZ datacenter RTT $\approx 0.2\text{ to }0.5\text{ ms}$, and Cross-Region US-to-EU RTT $\approx 70\text{ to }150\text{ ms}$.
  - **Beginner Deep Dive:** Scale every nanosecond to one full second to feel the physical gulf between tiers: L1 cache takes **1 second**, a RAM read takes **1.7 minutes**, a random NVMe SSD read ($50\ \mu\text{s}$) takes **14 hours**, a same-datacenter network RPC ($0.5\text{ ms}$) takes **5.8 days**, and a California-to-Europe fiber round-trip ($150\text{ ms}$) takes **4.75 years**! Three architectural laws fall straight out of these numbers: (1) reading from local or Redis RAM is ~1,000x faster than hitting disk across the network; (2) chaining 40 sequential microservice RPCs inside one AZ burns 20 ms purely on wire propagation before running a line of business code; and (3) synchronous cross-continental consensus cannot beat speed-of-light physics (6 to 14 round-trips per second globally vs. 2,000+ round-trips per second intra-AZ).
- **Traffic and Resource Sizing (DAU/MAU, QPS/RPS, Peak Multipliers, Read-to-Write Ratios, Memory, Storage, Bandwidth)**
  - **Interview Reference:** Divide daily events by $86,400\text{ s/day} \approx 10^5\text{ s}$ for average QPS, multiply by **2x to 5x** for peak QPS, separate read vs. write paths using the **Read-to-Write ratio** (typically 10:1 to 100:1), size cache RAM at **20% of daily active dataset**, and multiply raw storage by **3x replication** across retention years.
  - **Beginner Deep Dive:** Walk through a concrete social feed example with $100\text{M}$ DAU ($10^8$, out of $300\text{M}$ MAU), where each daily user views 20 posts and publishes 1 post containing $1\text{ KB}$ text/metadata plus a $500\text{ KB}$ compressed image (20:1 read-to-write ratio):
    - *Throughput (QPS/RPS):* Average writes $= 10^8 / 10^5\text{ s} = 1,000\text{ write QPS}$; with a 3x peak multiplier, **Peak Writes = 3,000 QPS** (one primary Postgres instance easily absorbs 3k writes/s!). Average reads $= 20 \times 1,000 = 20,000\text{ read QPS}$; **Peak Reads = 60,000 QPS** (exceeds one RDBMS, justifying Redis caching and read replicas).
    - *Storage:* Daily metadata $= 10^8 \times 1\text{ KB} = 100\text{ GB/day} \approx 36.5\text{ TB/year}$; over 5 years with 3x replication plus index overhead, metadata reaches $\approx 550\text{ TB}$ (justifying sharding across ~50–100 nodes over time). Daily media $= 10^8 \times 500\text{ KB} = 50\text{ TB/day} \approx 18.25\text{ PB/year}$ (proving immutable blobs belong in object storage like S3 rather than database rows).
    - *Cache Memory:* Applying the 80/20 Pareto rule to cache the hottest 20% of daily metadata ($0.2 \times 100\text{ GB} = 20\text{ GB}$) fits entirely inside a single 64 GB Redis primary with replicas!
    - *Network Bandwidth:* Peak ingress $= 3,000\text{ writes/s} \times 500\text{ KB} = 1.5\text{ GB/s}$ ($\approx 15\text{ Gbps}$); Peak egress $= 60,000\text{ reads/s} \times 500\text{ KB} = 30\text{ GB/s}$ ($\approx 300\text{ Gbps}$), immediately proving why media delivery must terminate at geographically distributed Edge CDN PoPs rather than origin app servers.


### Structured Design Frameworks
- **4-Step Backend System Design Framework**
  - **Interview Reference:** Drive a 45-minute backend interview across four deliberate phases: (1) **Requirements & Scope** (5–8 min), (2) **High-Level Blueprint, APIs & Schema** (10–15 min), (3) **Core Component Deep Dive** (15–20 min), and (4) **Bottlenecks, Scaling & Wrap-Up** (5 min).
  - **Beginner Deep Dive:** Treat the framework as a conversation map rather than a rigid checklist:
    - *Step 1 (Requirements & Scope):* Pin down 3 to 5 core functional flows, clarify NFRs (scale, `p99` target, CP vs. AP consistency under network partitions), and perform targeted napkin math only where numbers alter design choices.
    - *Step 2 (High-Level Blueprint):* Write crisp API contracts (HTTP verbs, paths, request/response payloads, pagination cursors) and core data entities first, then sketch the simplest working end-to-end architecture connecting Client, Load Balancer, Stateless Services, and Data Store.
    - *Step 3 (Core Component Deep Dive):* Collaborate with the interviewer to zoom into the 1 or 2 hardest domain challenges—such as distributed unique ID generation, geospatial quadtree indexing, exact-once ledger idempotency, or hybrid timeline fan-out.
    - *Step 4 (Bottlenecks, Scaling & Wrap-Up):* Iteratively audit your own diagram (benchmark, profile, mitigate): remove SPOFs via multi-AZ failover, scale reads with CDN/Redis/replicas, scale writes with partitioning and async Kafka queues, and close with observability SLIs/SLOs.
- **Problem Decomposition Framework (Verbs to Use Cases, Nouns to Entities and Ownership, Adjectives to Constraints)**
  - **Interview Reference:** Decompose unfamiliar or vague prompts systematically by grammar: **Verbs** define functional APIs and correctness rules, **Nouns** define data models and single-service write ownership, and **Adjectives** dictate NFR infrastructure components.
  - **Beginner Deep Dive:** When an interviewer gives a three-word prompt like *"Design Ride Sharing,"* beginners panic if they have not memorized Uber. Grammatical decomposition builds any architecture from scratch:
    - *Step 0 (Verbs to Use Cases):* Extract action words (*request ride*, *stream driver location*, *match rider*, *charge fare*). Each verb becomes an API endpoint with explicit semantics (does *charge fare* deduplicate network retries?).
    - *Step 1 (Nouns to Entities & Ownership):* Extract domain nouns (*Rider*, *DriverLocation*, *Trip*, *Payment*). Assign **strict single-service write authority** per entity (only `TripService` mutates `Trip` rows) to prevent conflicting distributed writes and define clean consistency boundaries.
    - *Step 2 (Adjectives to Constraints):* Translate every adjective into justified infrastructure—*real-time/instant* adds WebSockets/SSE and in-memory geohash/Redis stores; *reliable* adds Write-Ahead Logs, idempotency keys, exponential backoff with jitter, and Dead-Letter Queues; *highly available* adds multi-AZ replicas and stateless services; *auditable* adds append-only immutable logs and KMS encryption.
- **RADIO Frontend Framework (Requirements, Architecture, Data Model, Interface, Optimizations)**
  - **Interview Reference:** **RADIO** structures client-side and web system design interviews across **R**equirements, **A**rchitecture (View, Store, Data Access, Network layers), **D**ata Model (normalized client state), **I**nterface (component props and network APIs), and **O**ptimizations (virtualization, Core Web Vitals, accessibility).
  - **Beginner Deep Dive:** Frontend system design tackles browser main-thread responsiveness (60 fps = 16.6 ms frame budget), memory limits, and flaky client networks for a single user device:
    - *R (Requirements):* Scope core UI workflows, target devices (desktop vs. low-end mobile), offline-first needs, and rendering strategy (CSR, Streaming SSR, SSG, or React Server Components).
    - *A (Architecture):* Partition client responsibilities across View (declarative UI tree), Store (centralized normalized cache), Data Access (request deduplication, optimistic UI mutations, retry policies), and Network transport (HTTP/3, GraphQL BFF, WebSockets, SSE).
    - *D (Data Model):* Normalize relational entities in the client store (keying `entities.posts[id]` rather than duplicating user objects inside nested comment arrays) so one mutation updates every open widget consistently.
    - *I (Interface):* Specify cursor/keyset pagination contracts (preventing duplicate items when new posts shift offsets), real-time event payloads, and reusable headless component prop APIs.
    - *O (Optimizations):* Optimize Core Web Vitals (LCP, INP, CLS) via windowed list virtualization for infinite feeds, route-level bundle splitting, image `srcset` lazy loading, IndexedDB/SQLite delta sync with CRDTs for offline mode, and WAI-ARIA keyboard accessibility.
- **7-Step ML and Generative AI System Design Framework**
  - **Interview Reference:** Structure ML and GenAI interviews across seven end-to-end stages: (1) **Problem Formulation & Metrics**, (2) **Data & RAG Ingestion Pipeline**, (3) **Feature Store / Embeddings & Vector Indexing**, (4) **Model Architecture & Fine-Tuning**, (5) **Offline Training & Evals**, (6) **Low-Latency Serving & Guardrails**, and (7) **Online Experimentation & Drift Monitoring**.
  - **Beginner Deep Dive:** Unlike deterministic CRUD apps, ML and GenAI systems manage probabilistic quality alongside heavy GPU memory/compute constraints:
    - *1. Problem Formulation & Metrics:* Map product objectives (increase watch time or resolve support tickets accurately) to ML tasks (two-stage retrieval + ranking, or RAG generation) and define **offline metrics** (Recall@K, NDCG, groundedness) plus **online SLAs** (CTR lift, Time-to-First-Token under 300 ms, cost per 1,000 tokens).
    - *2. Data & Ingestion:* Design streaming event ingestion (Kafka + Flink), PII scrubbing, ground-truth label capture (implicit dwell/clicks vs. human RLHF), and structure-aware document chunking for RAG knowledge bases.
    - *3. Features & Vector Indexing:* Synchronize an **offline store** (Parquet/Iceberg for training) and **online store** (Redis/DynamoDB for sub-10 ms inference lookups) via a Feature Store to eliminate training-serving skew; index dense embeddings (HNSW/IVF) paired with BM25 lexical search for hybrid retrieval.
    - *4. Model Selection & Adaptation:* Start with fast, interpretable baselines (GBDTs or prompted small LLMs) before escalating to Two-Tower candidate retrieval + Cross-Encoder reranking, LoRA/QLoRA adapters, or tiered model routers.
    - *5. Training & Offline Evaluation:* Orchestrate distributed GPU training, automated golden-dataset regression suites, and LLM-as-a-judge hallucination/toxicity benchmarks prior to promotion.
    - *6. Serving, Inference Optimization & Guardrails:* Serve LLMs using continuous batching, PagedAttention KV-cache management, prefix caching, FP8/INT4 quantization, and speculative decoding (vLLM / TensorRT-LLM), stream tokens via **SSE**, cache frequent semantic queries, and enforce prompt-injection/PII output guardrails.
    - *7. Online Monitoring & Continual Learning:* Validate business lift via shadow traffic and A/B tests, alert on feature/embedding distribution drift or hallucination spikes, and feed user thumbs-up/edits back into retraining pipelines.


## Diagram
```mermaid
flowchart LR
    REQ["1. Requirements (FRs and NFRs)"] --> EST["2. Napkin Math (QPS, RAM, Storage)"]
    EST --> API["3. APIs and Entities"]
    API --> LB["L7 Load Balancer"]
    LB --> APP["Stateless App Tier"]
    APP --> CACHE["Redis Cache (Hot 20%)"]
    APP --> DB["Primary DB (Sharded)"]
    DB --> REPL["Read Replicas"]
    APP --> MQ["Async Queue (Kafka)"]
    MQ --> WORK["Background Workers"]
```


## Bottlenecks
- **Tail Latency Amplification:** Fanning one user request out to 100 parallel microservices turns a 1% `p99` node hiccup into a 63% chance of a slow end-to-end response; mitigate with hedged requests fired after the `p95` threshold, request coalescing, and non-GC storage engines like ScyllaDB.
- **Premature or Skewed Sharding:** Sharding a database handling under 10,000 QPS introduces cross-shard join complexity without gain, while naive modulo sharding melts a single hot partition under celebrity traffic; justify splits with capacity math, route via [[consistent-hashing|Consistent Hashing]], and append random shard salts to hot keys.
- **Thundering Herd on Cache Expiry or Outage Recovery:** Simultaneous TTL expiration or deterministic $2^n$ client retries hammer the primary database at the exact same millisecond; enforce singleflight request-coalescing locks on cache misses and add random jitter to exponential backoff with circuit breakers.
- **Head-of-Line Blocking Near Saturation:** Pushing server CPU or DB connection pools past 80% utilization causes queueing delays to explode exponentially as a few slow queries block fast ones behind them; isolate slow workloads into separate thread/connection pools, enforce strict RPC deadlines, and shed excess load early at the edge.
- **Uncoordinated Stateful Tiers:** Pinning session or rate-limit state in local app-server memory breaks horizontal autoscaling and causes $N \times \text{limit}$ edge burst leaks, while stale distributed lock holders cause split-brain writes; externalize ephemeral state to Redis atomic Lua scripts and validate incrementing fencing tokens on stateful storage writes.


## Curveball Q&A
**Q:** Why can a service show 2 ms average CPU processing time in server profiler logs while clients report 800 ms `p99` response times?
**A:** Server profilers often measure only active *service time*, ignoring *queueing delay* in OS socket buffers, thread pools, or load balancer queues before the request is scheduled. When traffic bursts push utilization above ~80% or a cloud noisy neighbor steals vCPU cycles, head-of-line blocking forces fast requests to wait behind a handful of slow requests or GC pauses. Always measure end-to-end response time histograms on the client side and apply adaptive load shedding before queues saturate.


**Q:** At what concrete 2026 hardware numbers should you stop vertically scaling a single relational database and propose caching, read replicas, or [[database-sharding|Database Sharding]]?
**A:** A single modern NVMe-backed PostgreSQL or MySQL instance comfortably serves 5,000 to 30,000 simple QPS and stores several terabytes of indexed data. Add Redis caching and read replicas first when read traffic exceeds ~20,000 QPS (a single Redis instance absorbs 100,000+ QPS in sub-millisecond RAM). Propose write sharding only when sustained write throughput exceeds ~10,000–15,000 write QPS, single-node working-set indexes outgrow available RAM (1+ TB), or multi-year storage surpasses single-volume recovery limits (~5–10 TB per shard for fast RTO).


**Q:** Why did X/Twitter abandon pure fan-out-on-write for a hybrid timeline architecture, and how do you spot that pattern in other domains?
**A:** Pure fan-out-on-write precomputes timelines by pushing every new post ID into all followers' Redis lists, giving $O(1)$ reads—but when an account with 50 million followers posts, writing 50 million Redis entries causes massive write backlog spikes (minutes of delivery lag). The hybrid fix pushes tweets on write for normal accounts (under a follower threshold like 100,000), while exempting celebrity accounts and merging their recent posts dynamically on read. Any high-skew bipartite graph (live-stream notifications, group chat channels, pub-sub topics) hits this exact fan-out distribution cliff and requires hybrid push-pull partitioning.


**Q:** In a Generative AI system design interview, why do standard REST JSON responses and stateless round-robin load balancers underperform for LLM serving?
**A:** Autoregressive LLM decoding takes multiple seconds to generate hundreds of tokens, so waiting for a full REST payload ruins perceived responsiveness; streaming tokens incrementally via unidirectional **SSE (Server-Sent Events)** drops perceived latency to the sub-300 ms Time-to-First-Token (TTFT). Furthermore, multi-turn chats and shared RAG system prompts reuse multi-gigabyte GPU **KV-caches** (managed via vLLM PagedAttention and prefix caching). Prefix-aware or session-affinity routing sends follow-up turns to the GPU replica already holding that prompt's KV-cache in VRAM, avoiding redundant prefill compute.


**Q:** How does an interviewer distinguish an L6 Staff candidate from an L4 Mid-Level candidate when both draw a working high-level diagram?
**A:** An L4 candidate proves competence by wiring standard components correctly (API gateway, stateless app, cache, database) for the happy path. An L6 candidate proactively defines failure invariants—explaining exactly what breaks during partial network partitions, gray failures, or 1-second NTP clock skew—and defends why *not* to add unnecessary distributed components that inflate operational toil and cloud spend. Staff-level answers treat team cognitive load, migration paths (such as dual-writes during [[blue-green-deployment|Blue-Green Deployment]] cutovers), and data ownership boundaries as first-class constraints alongside raw QPS.


## Related
- [[system-design-interview-framework|System Design Interview Framework]] · [[consistent-hashing|Consistent Hashing]] · [[database-sharding|Database Sharding]] · [[blue-green-deployment|Blue-Green Deployment]] · [[rate-limiting|Rate Limiting]] · [[cap-and-pacelc-theorem|CAP and PACELC Theorem]]
````

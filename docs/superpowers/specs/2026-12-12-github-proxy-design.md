# Design: route the CMS's GitHub calls through Vercel

**Date:** 2026-12-12 · **Size:** small change · **Status:** awaiting Owner approval

## Intent

The Owner doesn't want the `/admin` browser page calling GitHub directly. The page should send
its requests to a Vercel function on our own site, and that function should call GitHub.

## Goals

- Every GitHub request Sveltia CMS makes (REST and GraphQL) goes to `viper-notes.vercel.app`,
  and a Vercel function forwards it to `api.github.com`.
- Nothing else changes for Editors: same sign-in (Additions), roles, locks, comments, editorial
  workflow, and media conversion.

## Non-goals

- **Lower browser memory.** Sveltia still downloads every note and keeps it in memory and
  IndexedDB, so the browser's memory use stays about the same. The Owner chose this approach
  (B) knowing that; replacing Sveltia (A) was the option that would have cut memory.
- Moving the GitHub token out of the browser. Additions still hands it to the page; the page
  now sends it to our function instead of to GitHub.

## Anti-goals

- An open proxy: the function must not forward to any host but `api.github.com`, or to repos
  other than `venkatesh-mpro/viper-notes`.
- A new secret on Vercel, or a weaker review gate. The function holds no token of its own.
  It forwards the Editor's own short-lived token, so GitHub still enforces the Additions
  GitHub App's permissions and the `main` ruleset (AD-07).

## Constraints

- **$0 cost.** Vercel Hobby functions are free at this traffic level.
- **No new npm dependencies.** The function uses built-in `fetch` only.
- **Body size limit.** A Vercel function's request body can't exceed **4.5 MB**. A media
  upload goes into one commit as base64, which adds about 33%. AD-11 converts images to WebP
  at about 500 KB, so normal uploads fit. A file whose commit payload is over about 4.5 MB will
  fail, where today it would have worked.
- **Responses stream through.** The function returns `upstream.body` unbuffered, so large
  responses aren't held in memory and the 4.5 MB limit doesn't apply to them.

## Approaches

|                | Approach                                                                                            | Trade-off                                                                                                        |
| -------------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| A              | Replace Sveltia with a small editor of our own; a Vercel function creates the branch, commit and PR | Cuts browser memory, but loses locks, comments, the review board and image conversion, and needs its own sign-in |
| **B (picked)** | Keep Sveltia and point its `api_root` at a Vercel function that forwards to GitHub                  | Small, keeps every feature, but browser memory use stays about the same                                          |

## Design

**1. Config** (`static-root/admin/config.yml`, `backend:`):

```yaml
api_root: https://viper-notes.vercel.app/gh/api/v3
```

Sveltia treats a custom `api_root` like a self-hosted GitHub:

| Request type | URL Sveltia calls                                 |
| ------------ | ------------------------------------------------- |
| REST         | `https://viper-notes.vercel.app/gh/api/v3/<path>` |
| GraphQL      | `https://viper-notes.vercel.app/gh/api/graphql`   |

`graphql_api_root` defaults to `api_root`, so it isn't set.

**2. Routing** (`vercel.json`):

```json
"redirects": [
  { "source": "/gh/:path((?!api/).*)", "destination": "https://github.com/:path", "permanent": false }
],
"rewrites": [
  { "source": "/gh/api/:path*", "destination": "/api/github" }
]
```

The redirect is needed because Sveltia builds its "view on GitHub" links from the same
address, as `/gh/<owner>/<repo>/...`. The redirect sends them on to `github.com`.

**3. Function** (`api/github.js`, Node runtime, web-standard handlers `GET POST PUT PATCH
DELETE`):

1. Read the original path from the request URL.
   - `/gh/api/v3/<rest>` goes to `https://api.github.com/<rest>`.
   - `/gh/api/graphql` goes to `https://api.github.com/graphql`.
2. Keep the query string as it is.
3. Allow only these upstream paths:
   - `/repos/venkatesh-mpro/viper-notes` and anything under it
   - `/graphql`
   - `/user`

   Any other path gets `403`. **The builder confirms this list** against the requests Sveltia
   really makes, and adds any missing read-only path.

4. Requests without an `Authorization` header get `401`.
5. Send only these request headers upstream: `Authorization`, `Accept`, `Content-Type`,
   `If-None-Match`, `X-GitHub-Api-Version`. Also set a fixed `User-Agent`.
6. Return GitHub's status code and the body as a stream.
7. Return only these response headers: `Content-Type`, `ETag`, `Link`, `Retry-After`,
   `X-RateLimit-*`. Add `Cache-Control: no-store`.
8. Never log the token or request bodies.

Only the address mapping and the allowlist logic get unit tests (`node --test`). The
forwarding is checked live.

**4. Docs.** Add a row to SCOPE.md: AD-19 plus a changelog row, version v1.4. Add a line to the
RUNBOOK on how to roll back: remove `api_root`.

**5. Rollout: two PRs**, so the function is live before the CMS depends on it.

1. **PR 1** adds the function and `vercel.json`, which changes nothing for Editors. After the
   merge, check it on production:
   - `curl` a public read, `GET /gh/api/v3/repos/venkatesh-mpro/viper-notes`, with any token.
     It should give `200`.
   - A foreign path should give `403`.
2. **PR 2** sets `api_root` and updates the docs. After the merge, the Owner signs in at
   `/admin`, opens a note, saves a draft, and confirms the PR appears. The browser's Network
   tab should show no requests to `api.github.com`.

## Left to the builder

- The exact path-allowlist entries, confirmed from Sveltia's real traffic.
- The redirect regex syntax, checked on the PR 1 preview.
- Handling `HEAD` and `OPTIONS` if Sveltia sends them. No CORS is needed, because `/admin` and
  `/gh` share an origin.

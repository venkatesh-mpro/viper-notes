// Tests for the CMS GitHub proxy's path mapping and allowlist (api/github.js, AD-19).
// Run: node --test "scripts/test/*.test.mjs"
import { test } from "node:test"
import assert from "node:assert/strict"
import { toUpstreamUrl, proxy } from "../../api/github.js"

const SITE = "https://viper-notes.vercel.app"

test("maps REST calls under /gh/api/v3 to api.github.com", () => {
  assert.equal(
    toUpstreamUrl(`${SITE}/gh/api/v3/repos/venkatesh-mpro/viper-notes`),
    "https://api.github.com/repos/venkatesh-mpro/viper-notes",
  )
  assert.equal(
    toUpstreamUrl(
      `${SITE}/gh/api/v3/repos/venkatesh-mpro/viper-notes/git/trees/main:content?recursive=1`,
    ),
    "https://api.github.com/repos/venkatesh-mpro/viper-notes/git/trees/main:content?recursive=1",
  )
})

test("maps GraphQL to api.github.com/graphql", () => {
  assert.equal(toUpstreamUrl(`${SITE}/gh/api/graphql`), "https://api.github.com/graphql")
})

test("accepts the rewritten form with the path in __p and keeps other query params", () => {
  assert.equal(
    toUpstreamUrl(
      `${SITE}/api/github?__p=v3/repos/venkatesh-mpro/viper-notes/commits&path=content/a.md&per_page=1`,
    ),
    "https://api.github.com/repos/venkatesh-mpro/viper-notes/commits?path=content%2Fa.md&per_page=1",
  )
  assert.equal(toUpstreamUrl(`${SITE}/api/github?__p=graphql`), "https://api.github.com/graphql")
})

test("allows /user and repository invitations", () => {
  assert.equal(toUpstreamUrl(`${SITE}/gh/api/v3/user`), "https://api.github.com/user")
  assert.ok(toUpstreamUrl(`${SITE}/gh/api/v3/user/repository_invitations`))
  assert.ok(toUpstreamUrl(`${SITE}/gh/api/v3/user/repository_invitations/123`))
})

test("allows branch refs with slashes in the name", () => {
  assert.ok(
    toUpstreamUrl(
      `${SITE}/gh/api/v3/repos/venkatesh-mpro/viper-notes/git/refs/heads/cms/system-design/caching`,
    ),
  )
})

test("rejects other repos, other endpoints and unknown prefixes", () => {
  for (const path of [
    "/gh/api/v3/repos/someone/else",
    "/gh/api/v3/repos/venkatesh-mpro/viper-notes-other",
    "/gh/api/v3/user/repos",
    "/gh/api/v3/orgs/github",
    "/gh/api/v3/search/code",
    "/gh/api/v4/graphql",
    "/gh/api/graphql/extra",
    "/somewhere/else",
    "/api/github",
  ]) {
    assert.equal(toUpstreamUrl(`${SITE}${path}`), null, path)
  }
})

test("rejects dot segments that would step outside the repo", () => {
  assert.equal(
    toUpstreamUrl(`${SITE}/api/github?__p=v3/repos/venkatesh-mpro/viper-notes/../../someone/else`),
    null,
  )
  assert.equal(
    toUpstreamUrl(`${SITE}/api/github?__p=v3/repos/venkatesh-mpro/viper-notes/%2e%2e/x`),
    null,
  )
})

test("proxy answers 403 for a path outside the allowlist without calling GitHub", async () => {
  const res = await proxy(
    new Request(`${SITE}/gh/api/v3/orgs/github`, { headers: { authorization: "token x" } }),
  )
  assert.equal(res.status, 403)
})

test("proxy answers 401 when there is no token", async () => {
  const res = await proxy(new Request(`${SITE}/gh/api/v3/repos/venkatesh-mpro/viper-notes`))
  assert.equal(res.status, 401)
})

test("proxy answers CORS preflight only for this site", async () => {
  const ours = await proxy(
    new Request(`${SITE}/gh/api/graphql`, {
      method: "OPTIONS",
      headers: { origin: "https://viper-notes-git-feat-x-venkatesh.vercel.app" },
    }),
  )
  assert.equal(ours.status, 204)
  assert.equal(
    ours.headers.get("access-control-allow-origin"),
    "https://viper-notes-git-feat-x-venkatesh.vercel.app",
  )

  const theirs = await proxy(
    new Request(`${SITE}/gh/api/graphql`, {
      method: "OPTIONS",
      headers: { origin: "https://evil.example" },
    }),
  )
  assert.equal(theirs.headers.get("access-control-allow-origin"), null)
})

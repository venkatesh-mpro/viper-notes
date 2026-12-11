// GitHub proxy for Sveltia CMS (SCOPE.md AD-19).
//
// `static-root/admin/config.yml` sets `api_root` to `https://viper-notes.vercel.app/gh/api/v3`, so
// the CMS sends its REST calls to `/gh/api/v3/<path>` and its GraphQL calls to `/gh/api/graphql`.
// `vercel.json` rewrites both here, and this function forwards them to api.github.com.
//
// This function holds no token of its own. It forwards the Editor's short-lived token from Sveltia
// CMS Additions, so GitHub still enforces that token's permissions and the `main` ruleset (AD-07).
// Only this repo's endpoints are forwarded, so the function can't serve as a general GitHub proxy.
// It never logs tokens or bodies. Node built-ins only: no npm dependencies.

export const UPSTREAM = "https://api.github.com"
export const REPO = "venkatesh-mpro/viper-notes"

/** Query parameter the `vercel.json` rewrite uses to pass the original path. */
const PATH_PARAM = "__p"

const ALLOWED_PATHS = [
  new RegExp(`^/repos/${REPO}(?:/.*)?$`, "i"),
  /^\/graphql$/,
  /^\/user$/,
  // Accepting a repository invitation (Sveltia checks for these after sign-in).
  /^\/user\/repository_invitations(?:\/\d+)?$/,
]

const REQUEST_HEADERS = [
  "accept",
  "authorization",
  "content-type",
  "if-none-match",
  "x-github-api-version",
]
const RESPONSE_HEADERS = ["content-type", "etag", "link", "retry-after"]

/** Site origins allowed to call the proxy cross-origin (production aliases and previews). */
const ALLOWED_ORIGIN = /^https:\/\/viper-notes(?:-[a-z0-9-]+)?\.vercel\.app$/

/**
 * Map an incoming request URL to the api.github.com URL it stands for.
 * @param {string} requestUrl The URL the function received.
 * @returns {string | null} The upstream URL, or null if the path isn't one the CMS may use.
 */
export function toUpstreamUrl(requestUrl) {
  const url = new URL(requestUrl)
  const query = new URLSearchParams(url.search)
  const fromRewrite = query.get(PATH_PARAM)
  query.delete(PATH_PARAM)

  // Vercel may show the function either the original `/gh/api/...` path or the rewritten one
  // with the path in a query parameter. Accept both.
  let apiPath
  if (url.pathname.startsWith("/gh/api/")) apiPath = url.pathname.slice("/gh/api".length)
  else if (fromRewrite !== null) apiPath = `/${fromRewrite.replace(/^\/+/, "")}`
  else return null

  let path
  if (apiPath === "/graphql") path = "/graphql"
  else if (apiPath.startsWith("/v3/")) path = apiPath.slice("/v3".length)
  else return null

  // Reject dot segments and backslashes so a crafted path can't step outside the allowlist.
  if (/(^|\/)\.\.?(\/|$)|\\/.test(decodeURIComponent(path))) return null
  if (!ALLOWED_PATHS.some((re) => re.test(path))) return null

  const search = query.toString()
  return `${UPSTREAM}${path}${search ? `?${search}` : ""}`
}

/**
 * Headers for cross-origin requests from another deployment of this site, if the origin is ours.
 * @param {Request} request
 * @returns {Record<string, string>}
 */
function corsHeaders(request) {
  const origin = request.headers.get("origin")
  if (!origin || !ALLOWED_ORIGIN.test(origin)) return {}
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET, HEAD, POST, PUT, PATCH, DELETE",
    "access-control-allow-headers": REQUEST_HEADERS.join(", "),
    "access-control-expose-headers": ["etag", "link", "retry-after", "x-ratelimit-remaining"].join(
      ", ",
    ),
    "access-control-max-age": "600",
    vary: "Origin",
  }
}

/**
 * @param {number} status
 * @param {string} message
 * @param {Request} request
 */
function error(status, message, request) {
  return Response.json(
    { message },
    { status, headers: { "cache-control": "no-store", ...corsHeaders(request) } },
  )
}

/**
 * Forward one CMS request to GitHub and stream the answer back.
 * @param {Request} request
 * @returns {Promise<Response>}
 */
export async function proxy(request) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(request) })
  }

  const upstreamUrl = toUpstreamUrl(request.url)
  if (!upstreamUrl) return error(403, "This path is not available through the proxy.", request)
  if (!request.headers.get("authorization")) {
    return error(401, "Sign in to the CMS first.", request)
  }

  const headers = new Headers({ "user-agent": "viper-notes-cms-proxy" })
  for (const name of REQUEST_HEADERS) {
    const value = request.headers.get(name)
    if (value !== null) headers.set(name, value)
  }

  const hasBody = !["GET", "HEAD"].includes(request.method)
  let upstream
  try {
    upstream = await fetch(upstreamUrl, {
      method: request.method,
      headers,
      body: hasBody ? await request.arrayBuffer() : undefined,
      redirect: "manual",
    })
  } catch {
    return error(502, "Could not reach GitHub.", request)
  }

  const out = new Headers({ "cache-control": "no-store", ...corsHeaders(request) })
  for (const [name, value] of upstream.headers) {
    if (RESPONSE_HEADERS.includes(name) || name.startsWith("x-ratelimit-")) out.set(name, value)
  }
  // Stream the body through without buffering it.
  return new Response(upstream.body, { status: upstream.status, headers: out })
}

export const GET = proxy
export const HEAD = proxy
export const POST = proxy
export const PUT = proxy
export const PATCH = proxy
export const DELETE = proxy
export const OPTIONS = proxy

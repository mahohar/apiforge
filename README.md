# APIForge — Universal API Platform

APIForge combines a browser API tester with a configurable Cloudflare Worker adapter for public metadata from websites you own or are authorized to inspect.

## Deployment

- Dashboard: `https://apiforge.bsapi.workers.dev/`
- API Worker: `https://apiforge-api.bsapi.workers.dev/`

## Platform endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Worker status |
| GET | `/api/sources` | List configured source IDs and allowlisted domains |
| POST | `/api/ai/detect-schema` | Heuristic JSON field mapping |
| POST | `/` | Generic API request gateway for APIs you are authorized to call |

## Configured source endpoints

Replace `:id` with a source ID from `/api/sources`.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/:id/health` | Check configured source hosts |
| GET | `/api/:id/home` | Read public metadata and generic content cards from configured home page |
| GET | `/api/:id/search?q=QUERY` | Search only when that source has a configured public `searchPath` |
| GET | `/api/:id/sitemap` | Read same-origin sitemap entries |
| GET | `/api/:id/inspect?url=ENCODED_URL` | Inspect public HTML metadata |
| GET | `/api/:id/detail?url=ENCODED_URL` | Alias for public page inspection |
| GET | `/api/:id/player` | Return a configured user-owned/authorized demo media URL only |

The metadata adapter can read page title, description, poster image, year, genres, languages, JSON-LD details, and ordinary same-origin navigation. Results depend on what the public page exposes. Schema detection is heuristic in this MVP, not an LLM.

## Configure an authorized source

In Cloudflare Worker Settings → Variables and Secrets, add a JSON variable named `SOURCE_CONFIG`:

```json
{
  "my-source": {
    "domains": ["example.com", "www.example.com"],
    "sitemapPath": "/sitemap.xml",
    "healthPath": "/",
    "homePath": "/",
    "searchPath": "/?s={query}"
  }
}
```

Use exact hostnames for a website you own or have permission to inspect. A `searchPath` is optional; omit it if the site does not provide a public search route. The Worker does not automatically discover or trust replacement domains.

### Redirect behavior

Source requests deliberately do not follow HTTP redirects. If a site returns a redirect, APIForge reports the HTTP status and destination hostname (when available) so you can verify the destination independently. Do not automatically add a redirected host to the allowlist.

## Security and limits

- HTTPS only; private/local network targets and embedded URL credentials are blocked.
- Source hosts must exactly match the configured allowlist.
- Redirects are not followed.
- Source response size is limited to 1 MB and requests time out after 15 seconds.
- API keys can be set with the `API_KEYS` variable as comma-separated bearer tokens. If unset, routes are public; configure keys before production use.
- Set `ALLOWED_ORIGIN` to your exact frontend origin rather than `*` for production.
- Never commit API keys, cookies, session tokens, or other secrets.
- The generic gateway is intended for APIs you are authorized to call; do not expose it as an unrestricted public fetch proxy.
- APIForge does not extract protected streaming/download URLs, defeat DRM, replay private browser sessions, or bypass access controls. Use official APIs and media you own or are licensed to distribute.

## Local development

```bash
cd worker
npm install
npm test
npm run dev
```

## GitHub Actions deployment

Configure repository Actions secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. The workflow runs tests and a Wrangler dry-run, then deploys the Worker on pushes to `main`.

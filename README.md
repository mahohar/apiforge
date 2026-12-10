# APIForge — Universal API Platform

APIForge combines a browser API tester with a configurable Cloudflare Worker metadata adapter framework for websites you own or are authorized to inspect.

## Deployment URLs
- Dashboard: `https://apiforge.bsapi.workers.dev/` (existing frontend host)
- API Worker: `https://apiforge-api.bsapi.workers.dev/`

## Endpoints
- `GET /api/health` — Worker status
- `GET /api/sources` — configured sources
- `GET /api/source/health?source=SOURCE_ID` — health of configured exact domains
- `GET /api/source/inspect?source=SOURCE_ID&url=ENCODED_PAGE_URL` — public HTML metadata
- `GET /api/source/sitemap?source=SOURCE_ID&url=ENCODED_BASE_URL` — sitemap URL discovery
- `POST /api/ai/detect-schema` — heuristic JSON field mapping

The metadata adapter returns title, description, poster, year, genres and languages when available in public HTML metadata or JSON-LD. It does not extract protected streaming/download URLs, defeat DRM, replay private browser sessions or bypass access controls. Schema detection is heuristic in this MVP, not an LLM.

## Configure a source
In Cloudflare Worker Settings → Variables and Secrets, add a JSON variable named `SOURCE_CONFIG`:
```json
{
  "my-source": {
    "domains": ["example.com", "www.example.com"],
    "sitemapPath": "/sitemap.xml",
    "healthPath": "/"
  }
}
```
Use exact hostnames. Add backup domains only after independently verifying that they are legitimate domains for the same source. The Worker checks configured domains; it does not guess or discover replacement domains automatically.

Optionally set `API_KEYS` to comma-separated bearer keys. If unset, API routes are public; configure keys before public production use. Set `ALLOWED_ORIGIN` to your exact frontend origin rather than `*`.

## Local test
```bash
cd worker
npm install
npm test
npm run dev
```

## GitHub Actions
Add repository Actions secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. The workflow runs tests and a Wrangler dry-run on pushes to `main`, then deploys. Merge this feature branch into `main` to trigger production deployment.

## Security
Only configure sources you own or are authorized to inspect. Never commit API keys, cookies or session tokens. Source adapters require exact host allowlists, HTTPS, bounded responses and do not follow redirects. The generic request gateway is for APIs you are authorized to call; do not expose it as an unrestricted public fetch proxy.

# APIForge — Universal API Builder & Testing Platform

APIForge is a browser-based API request builder and tester for public APIs and systems you are authorized to test. It is a college-project MVP, not a hosted API marketplace or a way to take ownership of third-party private APIs.

## Features
- Compose GET, POST, PUT, PATCH and DELETE requests
- Configure URL query parameters, request headers and JSON body
- Import a cURL command (review imported credentials before sending)
- Inspect upstream status, response headers, response body, size and duration
- Generate cURL, JavaScript Fetch and Python Requests examples
- Keep a local browser history of method, URL and status only (no headers, tokens or bodies are saved)

## How the DevTools workflow fits
1. Open a website or API client that you own or are authorized to inspect.
2. Open browser DevTools (F12) → Network → Fetch/XHR.
3. Perform the action that makes the request.
4. Select the relevant request and inspect Headers, Payload and Response.
5. Use Copy → Copy as cURL where available.
6. Paste it into APIForge's Import cURL tab. Review the URL, method and headers; remove session cookies or secrets and use your own authorized API credentials.
7. Send the request and inspect the response.

A request visible in DevTools may be private, authenticated, rate-limited or governed by the website's terms. Do not replay requests without permission. APIForge does not bypass access controls or convert another service's private backend into an API you own.

## Repository layout
- `frontend/` — static dashboard, deployable on Vercel
- `worker/` — Cloudflare Worker gateway

## Run locally
Frontend: open `frontend/index.html` in a local static server. The request tester requires the Worker to be deployed and its URL configured in `frontend/app.js`.

Worker:
```bash
cd worker
npm install
npm run dev
```

## Deploy the Worker
1. Create/sign in to a Cloudflare account.
2. From the `worker/` directory run `npm install`, then `npx wrangler login`.
3. Run `npm run deploy`.
4. Copy the deployed `https://...workers.dev` URL.
5. Replace `API_GATEWAY_URL` at the top of `frontend/app.js` with that URL and commit the change.
6. In Cloudflare Worker settings, set `ALLOWED_ORIGIN` to your exact Vercel site origin (for example `https://your-project.vercel.app`). Avoid wildcard origins for a public deployment.

## Deploy the frontend to Vercel
1. Import this GitHub repository in Vercel.
2. Set Root Directory to `frontend`.
3. Choose Other / static site; leave Build Command empty and set Output Directory to `.`.
4. Deploy. After deployment, set the Worker `ALLOWED_ORIGIN` to the exact Vercel origin.

## Safety and known limitations
- Use only APIs you own or have explicit permission to test.
- Never commit API keys, passwords, session cookies or private tokens.
- The Worker accepts HTTPS URLs, rejects common private/local IP and hostname patterns, does not follow redirects, applies a 15-second timeout, and caps request/response sizes. These are defensive checks, not a complete substitute for a strict outbound allowlist or a production security review.
- The MVP has no user accounts, cloud-synced collections, D1 database, or server-side request history. Browser history is local to the current browser and intentionally excludes headers and request bodies.
- Some APIs reject browser-originated or server-proxied requests, require specific authentication, or impose rate limits. APIForge cannot remove those restrictions.

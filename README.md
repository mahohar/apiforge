# APIForge — Universal API Builder & Testing Platform

APIForge is a browser-based workspace to compose, send and inspect API requests to public APIs and systems you are authorized to test.

## MVP features
- GET, POST, PUT, PATCH and DELETE request builder
- Query parameters, headers and JSON request body
- Live response status, headers, duration and body viewer
- cURL import and cURL / JavaScript / Python snippet generation

## Project structure
- `frontend/` — static browser app; deploy on Vercel
- `worker/` — Cloudflare Worker gateway for API requests

## Setup
1. Deploy `worker/` to Cloudflare Workers with Wrangler.
2. Copy the deployed Worker URL into `API_GATEWAY_URL` in `frontend/app.js`.
3. Deploy the `frontend/` directory to Vercel as a static site (no build command; output directory `.`).

## Safety and limitations
Use only APIs you own or are explicitly authorized to test. Never commit API keys, passwords, session cookies or private tokens. The gateway accepts HTTPS targets, blocks common private/local addresses, does not follow redirects, and enforces request and response limits. These checks are defense-in-depth, not a substitute for authorization.

Browser DevTools can show requests made by a website, but those requests may be private, authenticated, rate-limited or restricted by the website's terms. APIForge helps inspect and replay authorized requests; it does not magically turn another website's private backend into your own API.

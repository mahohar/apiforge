# APIForge Capture (Manifest V3)

A reusable Chrome extension for inspecting network flows on sites you are authorized to test, creating a parameterized capture recipe, and generating a single-file Cloudflare Worker.

## Install locally
1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Choose **Load unpacked** and select this repository's `extension/` folder.
4. Open the target site in a tab, click the extension, and press **Start capture**.
5. Reload or perform the site workflow. Press **Stop**, then export the recipe or Worker.

## Capture design
- Uses `chrome.debugger` + Chrome DevTools Protocol `Network` events (MV3-compatible).
- Captures request/response metadata, JSON/text response bodies up to 1 MiB, timestamps, initiator metadata, and request IDs.
- Filters common analytics, pixels, static assets, and ad-tech requests while prioritizing JSON/API, redirects, embed/document, and media requests.
- Cookies and authorization headers are excluded by default. The opt-in toggle can expose secrets in local exports; keep it off unless strictly necessary.
- Captured data remains in the extension service worker's in-memory session and is cleared when capture stops or the debugger detaches.

## Exports
- `capture-recipe.json`: ordered steps, URL templates, placeholders, sample-value metadata, header templates, response samples, and generator metadata.
- `worker.js`: Cloudflare ES module with CORS, GET/POST input, timeout, trace, JSON response, and an origin allowlist derived from captured steps.

## Important limitations
- Dynamic path/query detection is heuristic; review every placeholder and sample value.
- The generated Worker only calls origins represented by captured recipe steps. Add any legitimate redirect/API origins deliberately and review the allowlist.
- The Worker does not solve browser challenges, execute obfuscated player JavaScript, bypass DRM, or mint expiring signatures. Those flows need an authorized browser/session relay.
- Capturing a request does not grant permission to reuse its API. Respect site terms, privacy, copyright, and rate limits.

## Test checklist
- [ ] Load unpacked without manifest errors.
- [ ] Start capture on a test page and confirm Chrome's debugger notice.
- [ ] Trigger a JSON API request and confirm it appears in captured requests.
- [ ] Trigger a permitted embed/iframe resolution chain and inspect initiator/timestamp ordering.
- [ ] Export and validate `capture-recipe.json`.
- [ ] Export `worker.js`, run `node --check worker.js`, and deploy to a test Cloudflare Worker.
- [ ] Verify `OPTIONS`, `GET ?url=`, and `POST {"url":"..."}`.
- [ ] Confirm unlisted origins are rejected and no cookies/tokens are present by default.

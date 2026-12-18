const NOISE = [
  "google-analytics", "googletagmanager", "doubleclick", "adservice", "adsystem",
  "facebook.com/tr", "hotjar", "segment.io", "mixpanel", "amplitude", "newrelic",
  "datadog", "cdn-cgi/rum", "clarity.ms", "popunder", "taboola", "outbrain"
];
const STATIC_EXT = /\.(?:png|jpe?g|gif|webp|svg|ico|css|woff2?|ttf|otf)(?:$|\?)/i;
const TRACKING_PATH = /\/(?:pixel|impr|ren|clk)(?:\/|$|\?)/i;
const PRIORITY = /(?:\/api\/|\/wp-json\/|\/v1\/|\/v2\/|\.m3u8(?:$|\?)|\.mp4(?:$|\?)|\/watch\/|\/view\/)/i;
const SENSITIVE = /^(?:cookie|set-cookie|authorization|proxy-authorization|x-api-key|x-auth-token)$/i;

export function sanitizeHeaders(headers, includeSensitive = false) {
  const out = {};
  for (const [key, value] of Object.entries(headers || {})) {
    if (!includeSensitive && SENSITIVE.test(key)) continue;
    if (/^(?:accept|content-type|referer|origin|user-agent|x-requested-with|x-csrf-token)$/i.test(key) ||
        (includeSensitive && SENSITIVE.test(key))) {
      out[key.toLowerCase()] = String(value).slice(0, 2000);
    }
  }
  return out;
}

export function isCandidateRequest(record) {
  let url;
  try { url = new URL(record.url); } catch { return false; }
  const lower = url.href.toLowerCase();
  if (NOISE.some(item => lower.includes(item))) return false;
  if (TRACKING_PATH.test(url.pathname) || STATIC_EXT.test(url.href)) return false;
  const contentType = String(record.contentType || "").toLowerCase();
  const priority = PRIORITY.test(url.href);
  const json = contentType.includes("json");
  const redirect = record.isRedirect;
  const embed = /iframe|document/i.test(record.resourceType || "") && !STATIC_EXT.test(url.href);
  const media = /mpegurl|video|octet-stream/i.test(contentType) || /\.m3u8|\.mp4/i.test(url.href);
  return Boolean(priority || json || redirect || embed || media);
}

export function buildRequestRecord(input) {
  const u = new URL(input.url);
  const query = {};
  for (const [key, value] of u.searchParams) query[key] = value;
  return {
    requestId: input.requestId,
    url: input.url,
    method: input.method,
    headers: input.headers,
    query,
    postData: input.postData || null,
    timestamp: input.timestamp,
    initiator: input.initiator,
    resourceType: input.resourceType,
    status: null,
    contentType: "",
    responseHeaders: {},
    responseBody: null,
    contentLength: 0
  };
}
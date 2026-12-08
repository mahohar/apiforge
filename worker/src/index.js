const MAX_BODY_BYTES = 256_000;
const MAX_RESPONSE_BYTES = 1_000_000;
const TIMEOUT_MS = 15_000;
const METHODS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE"]);
const BLOCKED_HEADERS = new Set(["host","connection","content-length","cookie","set-cookie","origin","referer","accept-encoding","transfer-encoding"]);

function json(data, status = 200, origin = "*") {
  return new Response(JSON.stringify(data), {status, headers:{
    "Content-Type":"application/json; charset=utf-8",
    "Access-Control-Allow-Origin":origin,
    "Access-Control-Allow-Methods":"POST, OPTIONS",
    "Access-Control-Allow-Headers":"Content-Type",
    "Cache-Control":"no-store",
    "Vary":"Origin"
  }});
}
function privateIPv4(host) {
  const parts = host.split(".").map(Number);
  if (parts.length !== 4 || parts.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  return parts[0] === 10 || parts[0] === 127 || parts[0] === 0 ||
    (parts[0] === 169 && parts[1] === 254) ||
    (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
    (parts[0] === 192 && parts[1] === 168) ||
    (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) || parts[0] >= 224;
}
function validateTarget(raw) {
  let url;
  try { url = new URL(raw); } catch { throw new Error("Invalid target URL."); }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (url.protocol !== "https:") throw new Error("Only HTTPS targets are allowed.");
  if (url.username || url.password) throw new Error("Credentials in target URLs are not allowed.");
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
      host.endsWith(".internal") || host === "metadata.google.internal" ||
      host === "169.254.169.254" || host === "::1" || host.startsWith("fc") ||
      host.startsWith("fd") || host.startsWith("fe80:") || privateIPv4(host) ||
      /^\d+$/.test(host)) throw new Error("Private or local network targets are blocked.");
  return url;
}
export default {
  async fetch(request, env) {
    const origin = env.ALLOWED_ORIGIN || "*";
    if (request.method === "OPTIONS") return new Response(null, {status:204,headers:{
      "Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"POST, OPTIONS",
      "Access-Control-Allow-Headers":"Content-Type","Vary":"Origin"
    }});
    if (request.method !== "POST") return json({error:"Use POST for APIForge gateway requests."},405,origin);
    const length = Number(request.headers.get("Content-Length") || 0);
    if (length > 32_000) return json({error:"Request payload is too large."},413,origin);
    let input;
    try { input = await request.json(); } catch { return json({error:"Invalid JSON payload."},400,origin); }
    if (!input || typeof input.url !== "string" || typeof input.method !== "string")
      return json({error:"A URL and HTTP method are required."},400,origin);
    const method = input.method.toUpperCase();
    if (!METHODS.has(method)) return json({error:"Unsupported HTTP method."},400,origin);
    let target;
    try { target = validateTarget(input.url); } catch (error) { return json({error:error.message},400,origin); }
    const body = typeof input.body === "string" ? input.body : "";
    if (new TextEncoder().encode(body).length > MAX_BODY_BYTES)
      return json({error:"Request body exceeds 256 KB."},413,origin);
    if ((method === "GET" || method === "DELETE") && body)
      return json({error:"This method does not accept a request body in APIForge."},400,origin);
    const headers = new Headers();
    if (input.headers && typeof input.headers === "object" && !Array.isArray(input.headers)) {
      for (const [key,value] of Object.entries(input.headers)) {
        if (typeof value !== "string" || key.length > 100 || value.length > 4000) continue;
        if (BLOCKED_HEADERS.has(key.toLowerCase()) || /[\r\n]/.test(key + value)) continue;
        try { headers.set(key,value); } catch { return json({error:"Invalid request header."},400,origin); }
      }
    }
    if (body && !headers.has("content-type")) headers.set("Content-Type","application/json");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(),TIMEOUT_MS);
    const started = Date.now();
    try {
      const upstream = await fetch(target.toString(),{
        method,headers,body:body || undefined,redirect:"manual",signal:controller.signal
      });
      const responseHeaders = {};
      for (const [key,value] of upstream.headers) {
        if (!["set-cookie","set-cookie2"].includes(key.toLowerCase())) responseHeaders[key] = value;
      }
      if (upstream.status >= 300 && upstream.status < 400) {
        await upstream.body?.cancel();
        return json({error:"The API returned a redirect. Redirects are not followed for safety.",upstreamStatus:upstream.status,headers:responseHeaders,durationMs:Date.now()-started},200,origin);
      }
      const reader = upstream.body?.getReader(), chunks = [];
      let total = 0;
      if (reader) {
        while (true) {
          const {done,value} = await reader.read();
          if (done) break;
          total += value.byteLength;
          if (total > MAX_RESPONSE_BYTES) {
            await reader.cancel();
            return json({error:"API response exceeded the 1 MB limit.",upstreamStatus:upstream.status,durationMs:Date.now()-started},200,origin);
          }
          chunks.push(value);
        }
      }
      const bytes = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) { bytes.set(chunk,offset); offset += chunk.length; }
      const text = new TextDecoder().decode(bytes);
      let parsed = text;
      if ((upstream.headers.get("content-type") || "").includes("json")) {
        try { parsed = JSON.parse(text); } catch {}
      }
      return json({upstreamStatus:upstream.status,upstreamStatusText:upstream.statusText,headers:responseHeaders,body:parsed,durationMs:Date.now()-started},200,origin);
    } catch (error) {
      const message = error.name === "AbortError" ? "API request timed out after 15 seconds." : "Could not reach target API. Check the URL and API availability.";
      return json({error:message,durationMs:Date.now()-started},200,origin);
    } finally { clearTimeout(timer); }
  }
};

const API = "https://api.cloudflare.com/client/v4";

export async function deployWorker({ accountId, apiToken, scriptName, source }) {
  const account = String(accountId || "").trim();
  const token = String(apiToken || "").trim();
  const name = String(scriptName || "").trim().toLowerCase();
  if (!/^[a-f0-9]{32}$/i.test(account)) throw new Error("Account ID must be 32 hexadecimal characters.");
  if (!token) throw new Error("Cloudflare API Token is required.");
  if (!/^[a-z0-9](?:[a-z0-9-]{0,58}[a-z0-9])?$/.test(name)) throw new Error("Worker name must be lowercase letters, numbers or hyphens.");
  if (typeof source !== "string" || !source.includes("export default")) throw new Error("Worker source is invalid.");

  const headers = { Authorization: "Bearer " + token };
  const subdomainRes = await fetch(API + "/accounts/" + account + "/workers/subdomain", { headers });
  const subdomainJson = await subdomainRes.json().catch(() => ({}));
  const subdomain = subdomainJson?.result?.subdomain || null;

  const form = new FormData();
  form.append("metadata", new Blob([JSON.stringify({
    main_module: "worker.js",
    compatibility_date: "2026-12-18"
  })], { type: "application/json" }), "metadata.json");
  form.append("worker.js", new Blob([source], { type: "application/javascript+module" }), "worker.js");

  const upload = await fetch(API + "/accounts/" + account + "/workers/scripts/" + encodeURIComponent(name), {
    method: "PUT",
    headers,
    body: form
  });
  const result = await upload.json().catch(() => ({}));
  if (!upload.ok || result.success !== true) {
    const detail = (result.errors || []).map(x => x.message).filter(Boolean).join("; ");
    throw new Error(detail || "Cloudflare deployment failed (HTTP " + upload.status + "). Check token permissions.");
  }
  return {
    success: true,
    scriptName: name,
    url: subdomain ? "https://" + name + "." + subdomain + ".workers.dev" : null,
    subdomainAvailable: Boolean(subdomain),
    message: "Worker uploaded successfully."
  };
}

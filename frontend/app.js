const API_GATEWAY_URL = "https://apiforge-api.bsapi.workers.dev/";
const $ = id => document.getElementById(id);
const state = { response: "" };
const HISTORY_KEY = "apiforge_request_history_v1";

function toast(message) {
  const el = $("toast"); el.textContent = message; el.classList.add("show");
  clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove("show"), 2300);
}
function addRow(type, key = "", value = "") {
  const row = document.createElement("div"); row.className = "kv-row";
  const k = document.createElement("input"), v = document.createElement("input"), del = document.createElement("button");
  k.placeholder = "Key"; k.setAttribute("aria-label", "Key");
  v.placeholder = "Value"; v.setAttribute("aria-label", "Value");
  k.value = key; v.value = value; del.textContent = "×"; del.type = "button"; del.setAttribute("aria-label", "Remove row");
  [k,v].forEach(el => el.addEventListener("input", renderSnippets));
  del.onclick = () => { row.remove(); renderSnippets(); };
  row.append(k,v,del); $(type + "Rows").append(row); renderSnippets();
}
function rows(type) {
  return [...$(type + "Rows").querySelectorAll(".kv-row")].map(row => {
    const inputs = row.querySelectorAll("input"); return [inputs[0].value.trim(), inputs[1].value];
  }).filter(pair => pair[0]);
}
function buildUrl() {
  const raw = $("url").value.trim(); if (!raw) return "";
  try { const url = new URL(raw); rows("params").forEach(([k,v]) => url.searchParams.set(k,v)); return url.toString(); }
  catch { return raw; }
}
function requestConfig() {
  return { method: $("method").value, url: buildUrl(), headers: Object.fromEntries(rows("headers")), body: $("bodyInput").value.trim() };
}
function renderSnippets() {
  const r = requestConfig(), bodyAllowed = r.body && !["GET","DELETE"].includes(r.method);
  const headerLines = Object.entries(r.headers).map(([k,v]) => "  -H " + JSON.stringify(k + ": " + v)).join(" \\\n");
  $("curlCode").textContent = "curl -X " + r.method + " " + JSON.stringify(r.url || "URL") + (headerLines ? " \\\n" + headerLines : "") + (bodyAllowed ? " \\\n  -d " + JSON.stringify(r.body) : "");
  $("jsCode").textContent = "const response = await fetch(" + JSON.stringify(r.url || "URL") + ", {\n  method: " + JSON.stringify(r.method) + ",\n  headers: " + JSON.stringify(r.headers,null,2) + (bodyAllowed ? ",\n  body: " + JSON.stringify(r.body) : "") + "\n});\nconst data = await response.json();";
  $("pythonCode").textContent = "import requests\nresponse = requests.request(\n    " + JSON.stringify(r.method) + ", " + JSON.stringify(r.url || "URL") + ",\n    headers=" + JSON.stringify(r.headers) + (bodyAllowed ? ",\n    data=" + JSON.stringify(r.body) : "") + "\n)\nprint(response.status_code)\nprint(response.text)";
}
function readHistory() {
  try { const value = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); return Array.isArray(value) ? value : []; }
  catch { return []; }
}
function saveHistory(item) {
  // Deliberately store only method, URL, status and time. Never persist headers, tokens or bodies.
  const history = [item, ...readHistory().filter(x => !(x.url === item.url && x.method === item.method))].slice(0,20);
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify(history)); } catch {}
}
function showHistory() {
  const old = $("historyDialog"); if (old) old.remove();
  const dialog = document.createElement("div"); dialog.id = "historyDialog"; dialog.className = "history-backdrop";
  const card = document.createElement("section"); card.className = "history-card";
  const head = document.createElement("div"); head.className = "history-heading";
  const title = document.createElement("strong"); title.textContent = "Recent requests";
  const actions = document.createElement("div");
  const clear = document.createElement("button"); clear.textContent = "Clear history"; clear.onclick = () => { localStorage.removeItem(HISTORY_KEY); showHistory(); };
  const close = document.createElement("button"); close.textContent = "Close"; close.onclick = () => dialog.remove();
  actions.append(clear,close); head.append(title,actions); card.append(head);
  const items = readHistory();
  if (!items.length) { const empty = document.createElement("p"); empty.className = "history-empty"; empty.textContent = "No requests yet. Send an API request and it will appear here."; card.append(empty); }
  items.forEach(item => {
    const row = document.createElement("button"); row.className = "history-item";
    const method = document.createElement("b"); method.textContent = item.method;
    const url = document.createElement("span"); url.textContent = item.url;
    const meta = document.createElement("small"); meta.textContent = (item.status || "Completed") + " · " + new Date(item.at).toLocaleString();
    row.append(method,url,meta); row.onclick = () => { $("url").value = item.url; $("method").value = item.method; renderSnippets(); dialog.remove(); toast("Request loaded. Add credentials if required."); };
    card.append(row);
  });
  dialog.append(card); dialog.addEventListener("click", e => { if (e.target === dialog) dialog.remove(); }); document.body.append(dialog);
}
document.querySelectorAll("[data-tab]").forEach(btn => btn.addEventListener("click", () => {
  document.querySelectorAll("[data-tab]").forEach(x => x.classList.toggle("active", x === btn));
  ["params","headers","body","import"].forEach(tab => $(tab + "Pane").classList.toggle("hidden", tab !== btn.dataset.tab));
}));
document.querySelectorAll("[data-response]").forEach(btn => btn.addEventListener("click", () => {
  document.querySelectorAll("[data-response]").forEach(x => x.classList.toggle("active", x === btn));
  $("responseBody").classList.toggle("hidden", btn.dataset.response !== "response");
  $("responseHeaders").classList.toggle("hidden", btn.dataset.response !== "responseHeaders");
}));
document.querySelectorAll("[data-add]").forEach(btn => btn.addEventListener("click", () => addRow(btn.dataset.add)));
$("url").addEventListener("input", renderSnippets);
$("method").addEventListener("change", renderSnippets);
$("bodyInput").addEventListener("input", renderSnippets);
$("clearBtn").onclick = () => {
  $("url").value = ""; $("method").value = "GET"; $("paramsRows").innerHTML = ""; $("headersRows").innerHTML = "";
  $("bodyInput").value = ""; $("curlInput").value = ""; $("statusValue").textContent = "—";
  $("timeValue").textContent = "—"; $("sizeValue").textContent = "—";
  $("responseBody").textContent = "Your API response will appear here.";
  $("responseHeaders").textContent = "Your response headers will appear here.";
  state.response = ""; renderSnippets();
};
$("importBtn").onclick = () => {
  try {
    const command = $("curlInput").value.trim();
    const urlMatch = command.match(/https?:\/\/[^\s'"]+/);
    if (!urlMatch) throw new Error("No HTTP URL found");
    $("url").value = urlMatch[0].replace(/[),;]+$/, "");
    const methodMatch = command.match(/-X\s+['"]?(GET|POST|PUT|PATCH|DELETE)['"]?/i);
    $("method").value = methodMatch ? methodMatch[1].toUpperCase() : "GET";
    $("headersRows").innerHTML = "";
    for (const match of command.matchAll(/-H\s+['"]([^'"]+)['"]/g)) {
      const split = match[1].indexOf(":"); if (split > 0) addRow("headers", match[1].slice(0,split).trim(), match[1].slice(split+1).trim());
    }
    const dataMatch = command.match(/--data(?:-raw|-binary)?\s+['"]([^'"]*)['"]|-d\s+['"]([^'"]*)['"]/);
    if (dataMatch) { $("bodyInput").value = dataMatch[1] || dataMatch[2]; if ($("method").value === "GET") $("method").value = "POST"; }
    renderSnippets(); toast("Imported. Review URL, headers and body before sending.");
  } catch (e) { toast("Could not parse cURL: " + e.message); }
};
$("sendBtn").onclick = async () => {
  const req = requestConfig(); if (!req.url) return toast("Enter an API URL first.");
  let target; try { target = new URL(req.url); } catch { return toast("Enter a valid URL."); }
  if (target.protocol !== "https:") return toast("Only HTTPS API URLs are supported.");
  if (API_GATEWAY_URL.includes("YOUR-WORKER-NAME")) return toast("Deploy the Cloudflare Worker and set API_GATEWAY_URL in app.js.");
  if (req.body && ["GET","DELETE"].includes(req.method)) return toast("This method cannot include a body.");
  if (req.body) { try { JSON.parse(req.body); } catch { return toast("Request body must be valid JSON."); } }
  const btn = $("sendBtn"); btn.disabled = true; btn.textContent = "Sending…";
  $("responseMessage").textContent = "Request in progress";
  try {
    const start = performance.now();
    const response = await fetch(API_GATEWAY_URL, { method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify(req) });
    const rawResponse = await response.text(); let data; try { data = rawResponse ? JSON.parse(rawResponse) : { error: "Gateway returned an empty response.", raw: rawResponse }; } catch { data = { error: "Gateway returned non-JSON content.", raw: rawResponse.slice(0, 5000) }; } const elapsed = Math.round(performance.now() - start);
    $("statusValue").textContent = data.upstreamStatus ? data.upstreamStatus + " " + (data.upstreamStatusText || "") : response.status + " Gateway";
    $("timeValue").textContent = (data.durationMs ?? elapsed) + " ms";
    const bodyText = typeof data.body === "string" ? data.body : JSON.stringify(data.body ?? data.error ?? data, null, 2);
    $("sizeValue").textContent = new Blob([bodyText]).size + " B";
    state.response = bodyText; $("responseBody").textContent = bodyText;
    $("responseHeaders").textContent = JSON.stringify(data.headers || {}, null, 2);
    $("responseMessage").textContent = data.error || "Request completed";
    saveHistory({method:req.method,url:req.url,status:data.upstreamStatus || (response.ok ? "Gateway OK" : response.status),at:Date.now()});
    if (!response.ok || data.error) toast(data.error || "Gateway returned an error.");
  } catch (e) {
    $("responseBody").textContent = "Could not reach APIForge gateway. Check Worker deployment and CORS settings.\\n\\n" + e.message;
    $("responseMessage").textContent = "Gateway connection failed"; toast("Could not reach the API gateway.");
  } finally { btn.disabled = false; btn.innerHTML = 'Send request <span>→</span>'; }
};
document.querySelectorAll("[data-copy]").forEach(btn => btn.addEventListener("click", async () => {
  try { await navigator.clipboard.writeText($(btn.dataset.copy + "Code").textContent); toast("Snippet copied."); }
  catch { toast("Clipboard unavailable. Select and copy the snippet manually."); }
}));
$("copyResponse").onclick = async () => {
  try { await navigator.clipboard.writeText(state.response || $("responseBody").textContent); toast("Response copied."); }
  catch { toast("Clipboard unavailable."); }
};
$("historyNav").onclick = showHistory;
addRow("params"); renderSnippets();

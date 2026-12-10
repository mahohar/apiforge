const API_GATEWAY_URL = "https://apiforge-api.bsapi.workers.dev/";
const $ = id => document.getElementById(id);
const state = { response: "" };
const HISTORY_KEY = "apiforge_request_history_v1";
const SENSITIVE_HEADER = /^(authorization|proxy-authorization|cookie|set-cookie|x-csrf-token|csrf-token|x-api-key|api-key)$/i;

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
function safeHeaders(entries) {
  const out=[];
  for(const [key,value] of entries){
    if(!key||SENSITIVE_HEADER.test(key)||/token|secret|session|auth/i.test(key))continue;
    if(typeof value!=="string"||/[\\r\\n]/.test(key+value))continue;
    out.push([key,value]);
  }
  return out;
}
function importRequestObject(item) {
  const req=item.request||item, url=req.url, method=String(req.method||"GET").toUpperCase();
  if(!url||!/^https:\\/\\//i.test(url))throw new Error("No valid HTTPS request URL found.");
  const parsed=new URL(url); $("url").value=parsed.origin+parsed.pathname;
  $("method").value=["GET","POST","PUT","PATCH","DELETE"].includes(method)?method:"GET";
  $("paramsRows").innerHTML=""; parsed.searchParams.forEach((v,k)=>addRow("params",k,v));
  $("headersRows").innerHTML="";
  const hs=req.headers||[], pairs=Array.isArray(hs)?hs.map(x=>[x.name,x.value]):Object.entries(hs);
  safeHeaders(pairs).forEach(([k,v])=>addRow("headers",k,v));
  const post=req.postData; $("bodyInput").value=post?.mimeType?.includes("json")?(post.text||""):"";
  renderSnippets();
}
function parseCapture(value) {
  const data=typeof value==="string"?JSON.parse(value):value;
  if(data.log?.entries?.length){
    const entries=data.log.entries.filter(x=>x.request?.url&&/^https:\\/\\//i.test(x.request.url));
    if(!entries.length)throw new Error("No HTTPS requests found in HAR.");
    importRequestObject(entries[entries.length-1]);
    return "HAR parsed: "+data.log.entries.length+" captured entries. Imported the latest HTTPS request; sensitive headers were removed.";
  }
  if(data.request||data.url){importRequestObject(data);return "Request JSON imported. Sensitive headers were removed.";}
  throw new Error("Unsupported JSON. Export a HAR file from DevTools or paste one request object.");
}
$("importBtn").onclick=()=>{
  try{
    const raw=$("curlInput").value.trim(); if(!raw)throw new Error("Paste cURL or HAR JSON first.");
    if(raw.startsWith("{"))$("importReport").textContent=parseCapture(raw);
    else{
      const m=raw.match(/https?:\\/\\/[^\\s'"]+/);if(!m)throw new Error("No URL found.");
      const u=new URL(m[0].replace(/[),;]+$/,""));if(u.protocol!=="https:")throw new Error("Only HTTPS is supported.");
      $("url").value=u.origin+u.pathname;$("paramsRows").innerHTML="";u.searchParams.forEach((v,k)=>addRow("params",k,v));
      const method=raw.match(/-X\\s+['"]?(GET|POST|PUT|PATCH|DELETE)['"]?/i);$("method").value=method?method[1].toUpperCase():"GET";
      $("headersRows").innerHTML="";
      for(const x of raw.matchAll(/-H\\s+['"]([^'"]+)['"]/g)){const i=x[1].indexOf(":");if(i>0)safeHeaders([[x[1].slice(0,i).trim(),x[1].slice(i+1).trim()]]).forEach(([k,v])=>addRow("headers",k,v));}
      const body=raw.match(/(?:--data(?:-raw|-binary)?|-d)\\s+(['"])([\\s\\S]*?)\\1/);$("bodyInput").value=body?.[2]||"";if(body&&$("method").value==="GET")$("method").value="POST";
      renderSnippets();$("importReport").textContent="cURL imported. Review all fields before sending.";
    }
  }catch(e){$("importReport").textContent="Import failed: "+e.message;toast(e.message);}
};
$("harFile").onchange=async e=>{const f=e.target.files?.[0];if(!f)return;try{$("importReport").textContent=parseCapture(await f.text());}catch(err){$("importReport").textContent="Import failed: "+err.message;}};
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
    const rp=$("redirectPanel");rp.classList.add("hidden");rp.innerHTML="";
    if(data.error&&/redirect/i.test(data.error)){
      const location=data.headers?.location||data.headers?.Location;
      rp.classList.remove("hidden");
      const title=document.createElement("strong");title.textContent="Redirect detected — manual verification required";
      const detail=document.createElement("p");
      let destination="";try{if(location)destination=new URL(location,req.url).toString();}catch{}
      detail.textContent=destination?"Destination reported by server: "+destination:"The server redirected but did not provide a usable destination.";
      rp.append(title,detail);
      if(destination){const use=document.createElement("button");use.className="secondary-btn";use.textContent="Load destination URL (do not send)";use.onclick=()=>{$("url").value=destination;renderSnippets();toast("Destination loaded. Verify domain ownership before sending.");};rp.append(use);}
    }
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

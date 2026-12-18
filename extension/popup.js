import { generateWorker } from "./lib/worker-generator.js";
import { deployWorker } from "./lib/deploy.js";
const $ = id => document.getElementById(id);
let tabId = null, pageUrl = "", currentRecipe = null, currentWorker = null;
async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) { $("tabInfo").textContent = "No active tab."; return; }
  tabId = tab.id; pageUrl = tab.url || "";
  $("tabInfo").textContent = pageUrl;
  const saved = await chrome.storage.local.get(["apiforgeCloudflare"]);
  if (saved.apiforgeCloudflare) {
    $("accountId").value = saved.apiforgeCloudflare.accountId || "";
    $("apiToken").value = saved.apiforgeCloudflare.apiToken || "";
    $("rememberCredentials").checked = true;
  }
  await refresh();
}
async function send(type, extra = {}) {
  const result = await chrome.runtime.sendMessage({ type, tabId, pageUrl, ...extra });
  if (!result?.ok) throw new Error(result?.error || "Extension action failed.");
  return result;
}
async function refresh() {
  try {
    const result = await send("GET_CAPTURE");
    $("count").textContent = result.records.length + " captured requests";
    $("recipe").disabled = result.records.length === 0;
    $("worker").disabled = result.records.length === 0;
    $("deploy").disabled = result.records.length === 0;
  } catch (error) { $("message").textContent = error.message; }
}
async function build() {
  const { recipe } = await send("BUILD_RECIPE");
  currentRecipe = recipe;
  currentWorker = generateWorker(recipe);
  return { recipe, worker: currentWorker };
}
$("start").addEventListener("click", async () => {
  try {
    await send("START_CAPTURE", { includeSensitiveHeaders: $("sensitive").checked });
    $("state").textContent = "Capturing";
    $("start").disabled = true; $("stop").disabled = false;
    $("message").textContent = "Capture started. Reload or use the page now.";
  } catch (error) { $("message").textContent = error.message; }
});
$("stop").addEventListener("click", async () => {
  try {
    await send("STOP_CAPTURE");
    $("state").textContent = "Stopped";
    $("start").disabled = false; $("stop").disabled = true;
    await refresh();
  } catch (error) { $("message").textContent = error.message; }
});
$("clear").addEventListener("click", async () => {
  try { await send("CLEAR_CAPTURE"); currentRecipe = currentWorker = null; await refresh(); $("message").textContent = "Capture cleared."; }
  catch (error) { $("message").textContent = error.message; }
});
$("recipe").addEventListener("click", async () => {
  try { const { recipe } = await build(); download("capture-recipe.json", JSON.stringify(recipe, null, 2), "application/json"); $("message").textContent = "Recipe exported."; }
  catch (error) { $("message").textContent = error.message; }
});
$("worker").addEventListener("click", async () => {
  try { const { worker } = await build(); download("worker.js", worker, "text/javascript"); $("message").textContent = "Worker generated. Review source and allowed hosts."; }
  catch (error) { $("message").textContent = error.message; }
});
$("rememberCredentials").addEventListener("change", async () => {
  if (!$("rememberCredentials").checked) {
    await chrome.storage.local.remove("apiforgeCloudflare");
    $("deployResult").textContent = "Saved credentials removed from this device.";
  }
});
$("deploy").addEventListener("click", async () => {
  $("deploy").disabled = true;
  $("deployResult").textContent = "Building Worker and connecting to Cloudflare…";
  try {
    const accountId = $("accountId").value.trim(), apiToken = $("apiToken").value.trim();
    const scriptName = $("workerName").value.trim();
    const { worker } = await build();
    const result = await deployWorker({ accountId, apiToken, scriptName, source: worker });
    if ($("rememberCredentials").checked) {
      await chrome.storage.local.set({ apiforgeCloudflare: { accountId, apiToken } });
    } else {
      await chrome.storage.local.remove("apiforgeCloudflare");
    }
    $("deployResult").textContent = result.url ? "Deployed: " + result.url : result.message + " Worker subdomain could not be read; check Cloudflare dashboard.";
  } catch (error) {
    $("deployResult").textContent = error.message;
  } finally { $("deploy").disabled = false; }
});
function download(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  chrome.downloads.download({ url, filename, saveAs: true }, () => setTimeout(() => URL.revokeObjectURL(url), 30000));
}
init();
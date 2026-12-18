const $ = id => document.getElementById(id);
let tabId = null, pageUrl = "";
async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) { $("tabInfo").textContent = "No active tab."; return; }
  tabId = tab.id; pageUrl = tab.url || "";
  $("tabInfo").textContent = pageUrl;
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
    const count = result.records.length;
    $("count").textContent = count + " captured requests";
    $("recipe").disabled = count === 0;
    $("worker").disabled = count === 0;
  } catch (error) { $("message").textContent = error.message; }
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
  try { await send("CLEAR_CAPTURE"); await refresh(); $("message").textContent = "Capture cleared."; }
  catch (error) { $("message").textContent = error.message; }
});
$("recipe").addEventListener("click", async () => {
  try {
    const { recipe } = await send("BUILD_RECIPE");
    download("capture-recipe.json", JSON.stringify(recipe, null, 2), "application/json");
    $("message").textContent = "Recipe exported.";
  } catch (error) { $("message").textContent = error.message; }
});
$("worker").addEventListener("click", async () => {
  try {
    const { recipe } = await send("BUILD_RECIPE");
    const { generateWorker } = await import("./lib/worker-generator.js");
    download("worker.js", generateWorker(recipe), "text/javascript");
    $("message").textContent = "Worker exported. Review the host allowlist before deployment.";
  } catch (error) { $("message").textContent = error.message; }
});
function download(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  chrome.downloads.download({ url, filename, saveAs: true }, () => setTimeout(() => URL.revokeObjectURL(url), 30000));
}
init();
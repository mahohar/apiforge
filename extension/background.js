import { isCandidateRequest, sanitizeHeaders, buildRequestRecord } from "./lib/capture.js";
import { buildRecipe } from "./lib/recipe.js";

const sessions = new Map();
const MAX_BODY_BYTES = 1024 * 1024;

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    try {
      if (message.type === "START_CAPTURE") {
        const tabId = message.tabId;
        if (!Number.isInteger(tabId)) throw new Error("No active tab selected.");
        if (sessions.has(tabId)) await stopCapture(tabId);
        await chrome.debugger.attach({ tabId }, "1.3");
        await chrome.debugger.sendCommand({ tabId }, "Network.enable", {
          maxTotalBufferSize: 8 * 1024 * 1024,
          maxResourceBufferSize: MAX_BODY_BYTES
        });
        sessions.set(tabId, {
          startedAt: Date.now(),
          active: true,
          includeSensitiveHeaders: Boolean(message.includeSensitiveHeaders),
          requests: new Map(),
          records: []
        });
        sendResponse({ ok: true });
      } else if (message.type === "STOP_CAPTURE") {
        await stopCapture(message.tabId);
        sendResponse({ ok: true });
      } else if (message.type === "GET_CAPTURE") {
        const session = sessions.get(message.tabId);
        sendResponse({ ok: true, records: session ? session.records : [] });
      } else if (message.type === "CLEAR_CAPTURE") {
        const session = sessions.get(message.tabId);
        if (session) { session.records = []; session.requests.clear(); }
        sendResponse({ ok: true });
      } else if (message.type === "BUILD_RECIPE") {
        const session = sessions.get(message.tabId);
        sendResponse({ ok: true, recipe: buildRecipe(session?.records || [], message.pageUrl || "") });
      } else {
        sendResponse({ ok: false, error: "Unknown command." });
      }
    } catch (error) {
      sendResponse({ ok: false, error: error.message || String(error) });
    }
  })();
  return true;
});

async function stopCapture(tabId) {
  if (!sessions.has(tabId)) return;
  try { await chrome.debugger.sendCommand({ tabId }, "Network.disable"); } catch {}
  try { await chrome.debugger.detach({ tabId }); } catch {}
  const session = sessions.get(tabId);
  if (session) session.active = false;
}

chrome.debugger.onEvent.addListener((source, method, params) => {
  if (!source.tabId) return;
  const session = sessions.get(source.tabId);
  if (!session) return;

  if (method === "Network.requestWillBeSent") {
    const req = params.request;
    const headers = sanitizeHeaders(req.headers || {}, session.includeSensitiveHeaders);
    const record = buildRequestRecord({
      requestId: params.requestId,
      url: req.url,
      method: req.method,
      headers,
      postData: req.postData,
      timestamp: params.wallTime ? params.wallTime * 1000 : Date.now(),
      initiator: params.initiator || null,
      resourceType: params.type || "Other"
    });
    session.requests.set(params.requestId, record);
  }

  if (method === "Network.responseReceived") {
    const record = session.requests.get(params.requestId);
    if (!record) return;
    record.status = params.response.status;
    record.responseHeaders = sanitizeHeaders(params.response.headers || {}, false);
    record.contentType = params.response.mimeType || params.response.headers?.["content-type"] || "";
    record.fromDiskCache = Boolean(params.response.fromDiskCache);
    record.responseUrl = params.response.url;
    record.resourceType = params.type || record.resourceType;
    record.isRedirect = params.response.status >= 300 && params.response.status < 400;
    record.responseReceivedAt = Date.now();
  }

  if (method === "Network.loadingFinished") {
    const record = session.requests.get(params.requestId);
    if (!record) return;
    chrome.debugger.sendCommand(source, "Network.getResponseBody", { requestId: params.requestId })
      .then(result => {
        if (result?.body && record.contentLength < MAX_BODY_BYTES) {
          const body = result.base64Encoded ? decodeBase64(result.body) : result.body;
          record.responseBody = body.slice(0, MAX_BODY_BYTES);
        }
      })
      .catch(() => {})
      .finally(() => {
        record.finishedAt = Date.now();
        if (isCandidateRequest(record)) {
          session.records.push(record);
          session.records.sort((a, b) => a.timestamp - b.timestamp);
        }
        session.requests.delete(params.requestId);
      });
  }

  if (method === "Network.loadingFailed") {
    const record = session.requests.get(params.requestId);
    if (record) {
      record.failed = true;
      record.failureText = params.errorText || "Network request failed";
      record.finishedAt = Date.now();
      if (isCandidateRequest(record)) session.records.push(record);
      session.requests.delete(params.requestId);
    }
  }
});

chrome.debugger.onDetach.addListener(source => {
  if (source.tabId) { const session = sessions.get(source.tabId); if (session) session.active = false; }
});

function decodeBase64(value) {
  try {
    const binary = atob(value);
    const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch { return ""; }
}
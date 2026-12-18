import { generalizeUrl, isVolatileParameter } from "./generalize.js";

export function buildRecipe(records, pageUrl = "") {
  const ordered = [...records].sort((a, b) => a.timestamp - b.timestamp);
  const steps = ordered.map((record, index) => {
    const generalized = generalizeUrl(record.url);
    const headersTemplate = {};
    for (const [key, value] of Object.entries(record.headers || {})) {
      if (isVolatileParameter(key)) continue;
      if (/^(?:referer|origin|content-type|accept|x-requested-with|user-agent)$/i.test(key)) headersTemplate[key] = value;
    }
    return {
      id: "step_" + (index + 1),
      name: inferName(record, index),
      order: index + 1,
      request: {
        url_template: generalized.template,
        method: record.method || "GET",
        headers_template: headersTemplate,
        query_template: record.query || {},
        body_template: record.postData || null
      },
      response: {
        status: record.status,
        content_type: record.contentType,
        body_sample: safeBodySample(record.responseBody),
        resource_type: record.resourceType
      },
      links: {
        initiator_url: record.initiator?.url || null,
        request_id: record.requestId
      },
      placeholders: generalized.placeholders,
      sample_values: generalized.sample_values
    };
  });
  const placeholders = [...new Set(steps.flatMap(s => s.placeholders))];
  return {
    schema_version: "1.0.0",
    steps,
    placeholders,
    headers_template: Object.assign({}, ...steps.map(s => s.request.headers_template)),
    response_extractors: [
      { from: "json", strategy: "recursive-url-discovery", output: "resolved_url" },
      { from: "json", strategy: "common-embed-field-discovery", output: "embed_url" }
    ],
    generator_meta: {
      name: "APIForge Capture",
      version: "1.0.0",
      captured_at: new Date().toISOString(),
      page_url: pageUrl,
      privacy: "Authorization and cookie headers are excluded by default. Sample values are metadata only.",
      limitations: [
        "Client-side obfuscated player logic may require a browser/session relay.",
        "Browser challenges and short-lived signed tokens cannot generally be reproduced by a plain Worker.",
        "Review captured steps and remove secrets before sharing this recipe."
      ]
    }
  };
}

function inferName(record, index) {
  try {
    const path = new URL(record.url).pathname.split("/").filter(Boolean).slice(-2).join("_");
    return path || "request_" + (index + 1);
  } catch { return "request_" + (index + 1); }
}

function safeBodySample(body) {
  if (!body) return null;
  try {
    const parsed = JSON.parse(body);
    return JSON.stringify(parsed).slice(0, 4000);
  } catch { return String(body).slice(0, 1000); }
}
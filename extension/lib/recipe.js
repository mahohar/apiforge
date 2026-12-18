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
    const body = generalizeBody(record.postData);
    return {
      id: "step_" + (index + 1),
      name: inferName(record, index),
      order: index + 1,
      request: {
        url_template: generalized.template,
        method: record.method || "GET",
        headers_template: headersTemplate,
        query_template: generalized.query_template || {},
        body_template: body.template,
        body_placeholders: body.placeholders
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
      placeholders: [...new Set([...generalized.placeholders, ...body.placeholders])],
      sample_values: [...generalized.sample_values, ...body.sample_values]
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
      privacy: "Authorization and cookie headers are excluded by default. Captured dynamic values are metadata only.",
      limitations: [
        "Client-side obfuscated player logic may require a browser/session relay.",
        "Browser challenges and short-lived signed tokens cannot generally be reproduced by a plain Worker.",
        "Review captured steps and remove secrets before sharing this recipe."
      ]
    }
  };
}

function generalizeBody(raw) {
  if (!raw) return { template: null, placeholders: [], sample_values: [] };
  try {
    const value = JSON.parse(raw);
    const placeholders = new Set(), sample_values = [];
    function walk(node, key = "") {
      if (Array.isArray(node)) return node.map(item => walk(item, key));
      if (node && typeof node === "object") {
        const out = {};
        for (const [childKey, child] of Object.entries(node)) {
          if (isVolatileParameter(childKey)) {
            sample_values.push({ key: childKey, value: child, volatile: true, location: "body" });
            continue;
          }
          out[childKey] = walk(child, childKey);
        }
        return out;
      }
      if (typeof node === "string" || typeof node === "number") {
        const name = /^(?:q|query|search|keyword|term)$/i.test(key) ? "query"
          : /^(?:url|input_url)$/i.test(key) ? "input_url"
          : /(?:post|movie|video|item).*id|^id$/i.test(key) ? "post_id"
          : null;
        if (name) {
          placeholders.add(name);
          sample_values.push({ placeholder: name, value: node, location: "body" });
          return "{" + name + "}";
        }
      }
      return node;
    }
    return { template: JSON.stringify(walk(value)), placeholders: [...placeholders], sample_values };
  } catch {
    return { template: raw, placeholders: [], sample_values: [] };
  }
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
    const redact = value => {\n      if (Array.isArray(value)) return value.map(redact);\n      if (value && typeof value === "object") {\n        const out = {};\n        for (const [key, child] of Object.entries(value)) {\n          if (isVolatileParameter(key) || /password|secret|credential|auth/i.test(key)) out[key] = "[REDACTED]";\n          else out[key] = redact(child);\n        }\n        return out;\n      }\n      return value;\n    };\n    return JSON.stringify(redact(parsed)).slice(0, 4000);
  } catch { return String(body).slice(0, 1000); }
}
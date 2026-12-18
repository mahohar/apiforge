const VOLATILE = /^(?:token|access_token|refresh_token|nonce|sig|signature|exp|expires|expiry|auth|authorization|key|api_key|cf_clearance|session|sessionid)$/i;
const DYNAMIC_KEY = /(?:^|_)(?:id|post|movie|video|item)(?:_id)?$/i;

export function generalizeUrl(rawUrl, sampleValues = []) {
  const url = new URL(rawUrl);
  const samples = [];
  let path = url.pathname;
  const segments = path.split("/").map((segment, index, all) => {
    if (!segment) return segment;
    const decoded = decodeURIComponent(segment);
    let placeholder = null;
    if (/^tt\d{7,10}$/i.test(decoded)) placeholder = "id";
    else if (/^(?:\d{3,}|[a-f0-9]{12,})$/i.test(decoded)) placeholder = index > 0 && /(?:post|movie|video|item)/i.test(all[index - 1]) ? "post_id" : "id";
    else if (/^[a-z0-9]+(?:-[a-z0-9]+)+$/i.test(decoded) && decoded.length > 10) placeholder = "slug";
    if (!placeholder) return segment;
    samples.push({ placeholder, value: decoded, location: "path" });
    return "{" + placeholder + "}";
  });
  path = segments.join("/");
  const query = [];
  for (const [key, value] of url.searchParams) {
    if (VOLATILE.test(key)) {
      samples.push({ key, value, volatile: true, location: "query" });
      continue;
    }
    if (/^(?:q|query|s|search|keyword|term)$/i.test(key)) {
      query.push([key, "{query}"]);
      samples.push({ placeholder: "query", value, location: "query" });
    } else if (/^url$/i.test(key)) {
      query.push([key, "{input_url}"]);
      samples.push({ placeholder: "input_url", value, location: "query" });
    } else if (DYNAMIC_KEY.test(key) || /^\d+$/.test(value)) {
      const placeholder = /post|movie|video|item/i.test(key) ? "post_id" : "id";
      query.push([key, "{" + placeholder + "}"]);
      samples.push({ placeholder, value, location: "query" });
    } else query.push([key, value]);
  }
  const queryString = query.map(([k, v]) => encodeURIComponent(k) + "=" + (v.startsWith("{") ? v : encodeURIComponent(v))).join("&");
  return {
    template: url.origin + path + (queryString ? "?" + queryString : ""),
    placeholders: [...new Set(samples.filter(x => x.placeholder).map(x => x.placeholder))],
    sample_values: samples
  };
}

export function isVolatileParameter(name) { return VOLATILE.test(name); }
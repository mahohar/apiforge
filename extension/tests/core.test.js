import test from "node:test";
import assert from "node:assert/strict";
import { generalizeUrl } from "../lib/generalize.js";
import { buildRecipe } from "../lib/recipe.js";
import { generateWorker } from "../lib/worker-generator.js";

test("generalizes query and input URL parameters", () => {
  const result = generalizeUrl("https://api.example.test/search?lang=en&q=matrix&url=https%3A%2F%2Fexample.test%2Fp%2F12345");
  assert.match(result.template, /q=\{query\}/);
  assert.match(result.template, /url=\{input_url\}/);
  assert.match(result.template, /lang=en/);
});

test("recipe omits authorization headers and redacts response secrets", () => {
  const recipe = buildRecipe([{
    url: "https://api.example.test/posts/12345", method: "GET", timestamp: 1,
    headers: { authorization: "Bearer secret", accept: "application/json" },
    status: 200, contentType: "application/json",
    responseBody: JSON.stringify({ id: 12345, token: "secret-value", title: "Demo" })
  }], "https://example.test");
  assert.equal(recipe.steps.length, 1);
  assert.equal(recipe.steps[0].request.headers_template.authorization, undefined);
  assert.match(recipe.steps[0].response.body_sample, /REDACTED/);
});

test("worker has CORS and origin allowlist checks", () => {
  const recipe = buildRecipe([{
    url: "https://api.example.test/posts/12345", method: "GET", timestamp: 1,
    headers: {}, status: 200, contentType: "application/json", responseBody: "{}"
  }], "https://example.test");
  const worker = generateWorker(recipe);
  assert.match(worker, /Access-Control-Allow-Origin/);
  assert.match(worker, /not in this recipe allowlist/);
  assert.match(worker, /export default/);
});

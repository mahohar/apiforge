import test from "node:test";
import assert from "node:assert/strict";
import worker from "./src/index.js";
const req=(path,init={})=>new Request("https://worker.test"+path,init);
test("health endpoint returns online",async()=>{const r=await worker.fetch(req("/api/health"),{});assert.equal(r.status,200);const b=await r.json();assert.equal(b.success,true);assert.equal(b.status,"online")});
test("source registry defaults to empty",async()=>{const r=await worker.fetch(req("/api/sources"),{});const b=await r.json();assert.deepEqual(b.sources,[])});
test("schema detector maps common metadata fields",async()=>{const r=await worker.fetch(req("/api/ai/detect-schema",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({response:{movie_name:"Demo",poster_url:"https://img.example/p.jpg",release_year:2025,genre:["Drama"]}})}),{});const b=await r.json();assert.equal(b.success,true);assert.equal(b.result.mapping.title,"movie_name");assert.equal(b.result.mapping.poster,"poster_url");assert.equal(b.result.mapping.year,"release_year")});
test("unknown path returns method guidance",async()=>{const r=await worker.fetch(req("/missing"),{});assert.equal(r.status,405)});

test("per-source routes reject unconfigured adapters",async()=>{const r=await worker.fetch(req("/api/vegamovie/inspect?url=https%3A%2F%2Fexample.com%2Fmovie"),{});assert.equal(r.status,404);const b=await r.json();assert.equal(b.success,false);assert.match(b.error,/Unknown or unconfigured source/)});

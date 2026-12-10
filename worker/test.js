import test from "node:test";
import assert from "node:assert/strict";
import worker from "./src/index.js";
const req=(path,init={})=>new Request("https://worker.test"+path,init);
test("health endpoint returns online",async()=>{const r=await worker.fetch(req("/api/health"),{});assert.equal(r.status,200);const b=await r.json();assert.equal(b.success,true);assert.equal(b.status,"online")});
test("source registry defaults to empty",async()=>{const r=await worker.fetch(req("/api/sources"),{});const b=await r.json();assert.deepEqual(b.sources,[])});
test("schema detector maps common metadata fields",async()=>{const r=await worker.fetch(req("/api/ai/detect-schema",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({response:{movie_name:"Demo",poster_url:"https://img.example/p.jpg",release_year:2025,genre:["Drama"]}})}),{});const b=await r.json();assert.equal(b.success,true);assert.equal(b.result.mapping.title,"movie_name");assert.equal(b.result.mapping.poster,"poster_url");assert.equal(b.result.mapping.year,"release_year")});
test("unknown path returns method guidance",async()=>{const r=await worker.fetch(req("/missing"),{});assert.equal(r.status,405)});

test("per-source routes reject unconfigured adapters",async()=>{const r=await worker.fetch(req("/api/vegamovie/inspect?url=https%3A%2F%2Fexample.com%2Fmovie"),{});assert.equal(r.status,404);const b=await r.json();assert.equal(b.success,false);assert.match(b.error,/Unknown or unconfigured source/)});

test("source registry exposes configured source domains",async()=>{const env={SOURCE_CONFIG:JSON.stringify({"demo-source":{domains:["catalog.example"],sitemapPath:"/sitemap.xml"}})};const r=await worker.fetch(req("/api/sources"),env);assert.equal(r.status,200);const b=await r.json();assert.equal(b.sources.length,1);assert.equal(b.sources[0].id,"demo-source");assert.deepEqual(b.sources[0].domains,["catalog.example"])});
test("source registry reports malformed configuration clearly",async()=>{const r=await worker.fetch(req("/api/sources"),{SOURCE_CONFIG:"{bad json"});assert.equal(r.status,500);const b=await r.json();assert.equal(b.success,false);assert.match(b.error,/SOURCE_CONFIG/)});
test("schema detector requires configured API key",async()=>{const r=await worker.fetch(req("/api/ai/detect-schema",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({response:{title:"Demo"}})}),{API_KEYS:"secret-key"});assert.equal(r.status,401);const b=await r.json();assert.match(b.error,/API key/)});
test("gateway rejects unsupported HTTP methods",async()=>{const r=await worker.fetch(req("/",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url:"https://example.com",method:"TRACE"})}),{});assert.equal(r.status,400);const b=await r.json();assert.match(b.error,/Unsupported method/)});
test("gateway blocks localhost targets",async()=>{const r=await worker.fetch(req("/",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url:"https://127.0.0.1/admin",method:"GET"})}),{});assert.equal(r.status,400);const b=await r.json();assert.match(b.error,/private|local|IP/i)});

test("detail endpoint returns expanded structured metadata and absolute poster URLs",async()=>{
 const original=globalThis.fetch;
 const html=`<html><head><meta property="og:title" content="Sample Film"><meta property="og:description" content="A test description"><meta property="og:image" content="/images/poster.jpg"><script type="application/ld+json">{"@type":"Movie","name":"Sample Film","datePublished":"2024-03-10","genre":["Drama"],"duration":"PT110M","contentRating":"PG-13","aggregateRating":{"ratingValue":"8.2","ratingCount":"120"},"director":{"@type":"Person","name":"A Director"},"actor":[{"@type":"Person","name":"An Actor"}]}</script></head><body><main><h1>Sample Film</h1><p>Public metadata fixture.</p></main></body></html>`;
 globalThis.fetch=async()=>new Response(html,{status:200,headers:{"Content-Type":"text/html; charset=utf-8"}});
 try{
  const env={SOURCE_CONFIG:JSON.stringify({"test-source":{domains:["catalog.example"]}})};
  const url="https://catalog.example/film/sample";
  const r=await worker.fetch(req("/api/test-source/detail?url="+encodeURIComponent(url)),env);
  assert.equal(r.status,200);
  const b=await r.json(),d=b.data;
  assert.equal(d.title,"Sample Film");
  assert.equal(d.poster,"https://catalog.example/images/poster.jpg");
  assert.equal(d.year,"2024");
  assert.equal(d.runtime,"PT110M");
  assert.equal(d.contentRating,"PG-13");
  assert.equal(d.rating.value,"8.2");
  assert.deepEqual(d.directors,["A Director"]);
  assert.deepEqual(d.actors,["An Actor"]);
 }finally{globalThis.fetch=original}
});
test("home endpoint extracts public cards and resolves relative poster URLs",async()=>{
 const original=globalThis.fetch;
 const html=`<html><head><title>Catalog</title></head><body><article class="movie-card"><a href="/film/one"><h2>Film One</h2></a><img src="/posters/one.jpg" alt="Film One"></article></body></html>`;
 globalThis.fetch=async()=>new Response(html,{status:200,headers:{"Content-Type":"text/html; charset=utf-8"}});
 try{
  const env={SOURCE_CONFIG:JSON.stringify({"test-source":{domains:["catalog.example"],homePath:"/"}})};
  const r=await worker.fetch(req("/api/test-source/home"),env);
  assert.equal(r.status,200);
  const b=await r.json();
  assert.equal(b.items.length,1);
  assert.equal(b.items[0].title,"Film One");
  assert.equal(b.items[0].poster,"https://catalog.example/posters/one.jpg");
 }finally{globalThis.fetch=original}
});

const MAX_BYTES=1_000_000, TIMEOUT=15_000;
const METHODS=new Set(["GET","POST","PUT","PATCH","DELETE"]);
const BLOCKED=new Set(["host","connection","content-length","cookie","set-cookie","origin","referer","accept-encoding","transfer-encoding"]);
const cors=o=>({"Access-Control-Allow-Origin":o,"Access-Control-Allow-Methods":"GET, POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type, Authorization","Vary":"Origin"});
const json=(data,status=200,origin="*")=>new Response(JSON.stringify(data,null,2),{status,headers:{"Content-Type":"application/json; charset=utf-8",...cors(origin),"Cache-Control":"no-store"}});
function validUrl(raw){let u;try{u=new URL(raw)}catch{throw Error("Invalid URL.")}const h=u.hostname.toLowerCase().replace(/^\[|\]$/g,"");const p=h.split(".").map(Number);const ipv4=p.length===4&&p.every(n=>Number.isInteger(n)&&n>=0&&n<=255);const priv=ipv4&&(p[0]===10||p[0]===127||p[0]===0||(p[0]===169&&p[1]===254)||(p[0]===172&&p[1]>=16&&p[1]<=31)||(p[0]===192&&p[1]===168)||(p[0]===100&&p[1]>=64&&p[1]<=127)||p[0]>=224);if(u.protocol!=="https:"||u.username||u.password)throw Error("Only HTTPS URLs without embedded credentials are allowed.");if(!h||h==="localhost"||h.endsWith(".localhost")||h.endsWith(".local")||h.endsWith(".internal")||h==="169.254.169.254"||h==="::1"||h.startsWith("fc")||h.startsWith("fd")||h.startsWith("fe80:")||priv||/^\d+$/.test(h))throw Error("Private or local network targets are blocked.");return u}
function config(env){if(!env.SOURCE_CONFIG)return {};try{const v=JSON.parse(env.SOURCE_CONFIG);return v&&typeof v==="object"&&!Array.isArray(v)?v:{}}catch{throw Error("SOURCE_CONFIG must be valid JSON.")}}
function sourceFor(env,id){const s=config(env)[id];return s&&Array.isArray(s.domains)&&s.domains.length?s:null}
function allowed(u,s){return s.domains.some(d=>String(d).toLowerCase()===u.hostname.toLowerCase())}
async function getText(url,accept="text/html,application/xml,text/xml,*/*"){const c=new AbortController(),t=setTimeout(()=>c.abort(),TIMEOUT);try{const r=await fetch(url,{headers:{Accept:accept,"User-Agent":"APIForge-MetadataAdapter/1.0"},redirect:"manual",signal:c.signal});if(r.status>=300&&r.status<400){const location=r.headers.get("location");let redirectHost=null;if(location){try{redirectHost=new URL(location,url).hostname.toLowerCase()}catch{}}await r.body?.cancel();throw Error("Source redirected (HTTP "+r.status+"). Redirect destination host: "+(redirectHost||"not disclosed by source")+". Redirects are not followed; verify the host independently before changing SOURCE_CONFIG.")}if(!r.ok)throw Error("Source returned HTTP "+r.status+".");const reader=r.body?.getReader(),chunks=[];let n=0;if(reader)while(true){const x=await reader.read();if(x.done)break;n+=x.value.byteLength;if(n>MAX_BYTES){await reader.cancel();throw Error("Source response exceeded 1 MB.")}chunks.push(x.value)}const b=new Uint8Array(n);let o=0;for(const x of chunks){b.set(x,o);o+=x.length}return {response:r,text:new TextDecoder().decode(b)}}finally{clearTimeout(t)}}
const entity=s=>(s||"").replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,"<").replace(/&gt;/g,">");
const clean=s=>entity(String(s||"").replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim());
function resolvePublicUrl(value,page){if(!value)return null;try{const u=new URL(value,page);return ["https:","http:"].includes(u.protocol)&&!u.username&&!u.password?u.toString():null}catch{return null}}
function meta(h,k){for(const m of h.matchAll(/<meta\b[^>]*>/gi)){const tag=m[0];const name=(tag.match(/\b(?:property|name)\s*=\s*["']([^"']+)["']/i)||[])[1];const value=(tag.match(/\bcontent\s*=\s*["']([^"']*)["']/i)||[])[1];if(name&&name.toLowerCase()===k.toLowerCase()&&value!==undefined)return entity(value)}return ""}
function jsonLd(h){const a=[];for(const m of h.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){try{const v=JSON.parse(m[1].trim());for(const x of Array.isArray(v)?v:[v]){if(x&&typeof x==="object")a.push(x);if(Array.isArray(x?.["@graph"]))a.push(...x["@graph"])}}catch{}}return a}
function attrs(tag){const out={};for(const m of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g))out[m[1].toLowerCase()]=entity(m[2]??m[3]??m[4]??"");return out}
const blockedAction=/\b(download|downloading|stream|streaming|watch now|play now|magnet|torrent|\.mkv|\.mp4|\.avi|\.zip|\.rar|\.7z|\.mp3|\.m3u8|\.mpd|drive\.google|terabox|gofile|mediafire|mega\.nz)\b/i;
function pageElements(h,page){
 const base=new URL(page),links=[],buttons=[],images=[],seen=new Set();
 for(const m of h.matchAll(/<a\b[^>]*>[\s\S]*?<\/a\s*>/gi)){
  const tag=(m[0].match(/^<a\b[^>]*>/i)||[])[0]||"",a=attrs(tag),label=clean(m[0].replace(/^<a\b[^>]*>/i,"").replace(/<\/a\s*>$/i,""));
  if(!a.href||!label||blockedAction.test(label+" "+a.href))continue;
  try{const u=new URL(a.href,base);if(u.origin!==base.origin||seen.has(u.href))continue;seen.add(u.href);links.push({label:label.slice(0,160),url:u.href,rel:a.rel||null})}catch{}
  if(links.length>=80)break;
 }
 for(const m of h.matchAll(/<(button|input)\b[^>]*>/gi)){
  const tag=m[0],a=attrs(tag),type=(a.type||"").toLowerCase(),label=clean(a["aria-label"]||a.title||a.value||"");
  if(type==="password"||blockedAction.test(label+" "+(a.name||"")))continue;
  if(label&&buttons.length<40)buttons.push({label:label.slice(0,120),type:type||"button",disabled:Object.hasOwn(a,"disabled")});
 }
 for(const m of h.matchAll(/<img\b[^>]*>/gi)){
  const a=attrs(m[0]),src=a.src||a["data-src"]||a["data-lazy-src"]||"";
  if(!src||images.length>=40)continue;
  try{const u=new URL(src,base);if(!["https:","http:"].includes(u.protocol)||seen.has("img:"+u.href))continue;seen.add("img:"+u.href);images.push({url:u.href,alt:(a.alt||"").slice(0,180),title:a.title||null})}catch{}
 }
 const headings=[...h.matchAll(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/gi)].map(m=>clean(m[1])).filter(Boolean).slice(0,30);
 const date=meta(h,"article:published_time")||(h.match(/<time\b[^>]*datetime=["']([^"']+)["']/i)||[])[1]||null;
 const pagination=[],pageSeen=new Set();
 for(const m of h.matchAll(/<a\b[^>]*>[\s\S]*?<\/a\s*>/gi)){
  const tag=(m[0].match(/^<a\b[^>]*>/i)||[])[0]||"",a=attrs(tag),label=clean(m[0].replace(/^<a\b[^>]*>/i,"").replace(/<\/a\s*>$/i,"")),rel=(a.rel||"").toLowerCase();
  if(!a.href||blockedAction.test(label+" "+a.href)||!(/(^|\s)(next|prev|previous)(\s|$)/i.test(rel)||/^(next|older|newer|›|»|\u203a|\u00bb)$/i.test(label)||/^(page\s*)?\d+$/i.test(label)))continue;
  try{const v=new URL(a.href,base);if(v.origin!==base.origin||pageSeen.has(v.href))continue;pageSeen.add(v.href);pagination.push({label:label.slice(0,80)||rel||"page",rel:rel||null,url:v.href})}catch{}
  if(pagination.length>=30)break;
 }
 const article=(h.match(/<(?:article|main)\b[^>]*>([\s\S]*?)<\/(?:article|main)>/i)||[])[1]||"";
 const textContent=clean(article||h.replace(/<script\b[\s\S]*?<\/script>/gi," ").replace(/<style\b[\s\S]*?<\/style>/gi," "));
 return {links,buttons,images,headings,publishedAt:date,pagination,contentExcerpt:textContent.slice(0,3500)};
}

function movieCards(h,page){
 const base=new URL(page),items=[],seen=new Set();
 const blocks=[...h.matchAll(/<(article|div)\b[^>]*(?:class|id)=[\"'][^\"']*(?:post-item|movie-item|film-item|movie-card|post-card)[^\"']*[\"'][^>]*>[\s\S]*?<\/\1\s*>/gi)];
 for(const b of blocks){
  const aTag=(b[0].match(/<a\b[^>]*>/i)||[])[0];if(!aTag)continue;
  const a=attrs(aTag),label=clean((b[0].match(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/i)||[])[1]||a.title||a["aria-label"]||"");
  if(!a.href||!label||blockedAction.test(label+" "+a.href))continue;
  try{const u=new URL(a.href,base);if(u.origin!==base.origin||seen.has(u.href))continue;seen.add(u.href);
   const imgTag=(b[0].match(/<img\b[^>]*>/i)||[])[0]||"",im=attrs(imgTag);
   const date=(b[0].match(/<time\b[^>]*datetime=[\"']([^\"']+)[\"']/i)||[])[1]||null;
   const rating=(b[0].match(/(?:data-rating|rating)[\s:=\"']+([0-9](?:\.[0-9]+)?)/i)||[])[1]||null;
   items.push({title:label.slice(0,240),url:u.href,poster:resolvePublicUrl(im.src||im["data-src"]||im["data-lazy-src"]||"",page.toString()),publishedAt:date,rating});
  }catch{}
  if(items.length>=60)break;
 }
 return items;
}
function searchTarget(source,query,base){
 if(!source.searchPath)throw Error("This source has no configured public searchPath.");
 const path=String(source.searchPath).replace(/\{query\}/g,encodeURIComponent(query));
 const u=new URL(path,base.origin);if(u.origin!==base.origin)throw Error("Search path must remain on the configured source domain.");
 return u;
}
function metadata(h,page){
 const ld=jsonLd(h),m=ld.find(x=>/Movie|TVEpisode|TVSeries/i.test(String(x["@type"])))||{};
 const title=meta(h,"og:title")||m.name||(h.match(/<title[^>]*>([\s\S]*?)<\/title>/i)||[])[1]||"";
 const desc=meta(h,"og:description")||meta(h,"description")||m.description||"";
 const image=meta(h,"og:image")||(typeof m.image==="string"?m.image:m.image?.url)||"";
 const rating=m.aggregateRating&&typeof m.aggregateRating==="object"?{value:m.aggregateRating.ratingValue||null,count:m.aggregateRating.ratingCount||m.aggregateRating.reviewCount||null}:null;
 const people=v=>{const a=Array.isArray(v)?v:(v?[v]:[]);return a.map(x=>typeof x==="string"?x:x?.name).filter(Boolean).slice(0,20)};
 const published=m.datePublished||m.uploadDate||m.dateCreated||meta(h,"article:published_time")||meta(h,"date")||null;
 const modified=m.dateModified||meta(h,"article:modified_time")||null;
 const y=String(published||"").slice(0,4),extra=pageElements(h,page);
 return {title:clean(title),description:clean(desc),poster:resolvePublicUrl(image,page),year:/^\d{4}$/.test(y)?y:null,genres:m.genre?(Array.isArray(m.genre)?m.genre:[m.genre]):[],languages:m.inLanguage?(Array.isArray(m.inLanguage)?m.inLanguage:[m.inLanguage]):[],runtime:m.duration||null,contentRating:m.contentRating||null,rating, directors:people(m.director),actors:people(m.actor),keywords:m.keywords||null,pageUrl:page,publishedAt:published||extra.publishedAt,modifiedAt:modified,pagination:extra.pagination,headings:extra.headings,contentExcerpt:extra.contentExcerpt,images:extra.images,navigationLinks:extra.links,buttons:extra.buttons,linkPolicy:"Same-origin public navigation only; media, streaming and download destinations are excluded."};
}
function sitemap(xml,base,limit=200){const out=[];for(const m of xml.matchAll(/<url>([\s\S]*?)<\/url>/gi)){const loc=(m[1].match(/<loc>([\s\S]*?)<\/loc>/i)||[])[1];const lm=(m[1].match(/<lastmod>([\s\S]*?)<\/lastmod>/i)||[])[1];if(loc){try{const u=new URL(entity(loc.trim()));if(u.origin===base.origin)out.push({url:u.toString(),lastmod:lm?clean(lm):null})}catch{}}if(out.length>=limit)break}return out}
function detect(v){const root=Array.isArray(v)?v[0]:v;if(!root||typeof root!=="object")return {format:typeof v,fields:[],mapping:{},confidence:"low"};const keys=Object.keys(root),aliases={title:["title","name","movie_name","post_title","original_title"],poster:["poster","poster_url","image","image_url","thumbnail","cover"],description:["description","overview","summary","content","plot"],year:["year","release_year","releasedate","datepublished"],genres:["genres","genre","categories"],languages:["languages","language","inlanguage"]},mapping={};for(const [k,names] of Object.entries(aliases)){const f=keys.find(x=>names.includes(x.toLowerCase()));if(f)mapping[k]=f}const n=Object.keys(mapping).length;return {format:Array.isArray(v)?"json-array":"json-object",fields:keys,mapping,confidence:n>=3?"high":n?"medium":"low"}}
function authorized(env,req){if(!env.API_KEYS)return true;const token=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");return !!token&&String(env.API_KEYS).split(",").map(x=>x.trim()).includes(token)}
async function sourceApi(req,env,u,o){
 if(!authorized(env,req))return json({success:false,error:"Valid API key required."},401,o);
 const m=u.pathname.match(/^\/api\/([a-z0-9-]+)\/(health|inspect|sitemap|home|search|detail|player)$/i);
 const id=m?m[1]:(u.searchParams.get("source")||"");
 const action=m?m[2]:(u.pathname.endsWith("/health")?"health":u.pathname.endsWith("/sitemap")?"sitemap":"inspect");
 const s=sourceFor(env,id);
 if(!s)return json({success:false,error:"Unknown or unconfigured source."},404,o);
 if(action==="player"){
  const raw=env.DEMO_VIDEO_URL;
  if(!raw)return json({success:false,error:"Set DEMO_VIDEO_URL to a video URL you own or are authorized to play."},503,o);
  try{const v=validUrl(raw);return json({success:true,player:{url:v.toString(),type:/\.m3u8(?:$|\?)/i.test(v.pathname+v.search)?"hls":"file",authorizedSource:true}},200,o)}
  catch(e){return json({success:false,error:e.message},500,o)}
 }
 if(action==="health"){
  const checks=[];
  for(const d of s.domains.slice(0,5)){try{const x=validUrl("https://"+d+(s.healthPath||"/"));const r=await getText(x.toString());checks.push({domain:d,status:"online",httpStatus:r.response.status})}catch(e){checks.push({domain:d,status:"unavailable",error:e.message})}}
  return json({success:true,source:id,checks},200,o)
 }
 const raw=u.searchParams.get("url");
 let target;
 try{
  if(raw){target=validUrl(raw);if(!allowed(target,s))throw Error("Host is not in this source's exact verified domain allowlist.")}
  else if(action==="home"||action==="search"||action==="sitemap"){target=validUrl("https://"+s.domains[0]+"/")}
  else return json({success:false,error:"url parameter required."},400,o);
 }catch(e){return json({success:false,error:e.message},400,o)}
 try{
  if(action==="home"){
   const home=new URL(s.homePath||"/",target.origin);if(!allowed(home,s))throw Error("Configured homePath is outside the source allowlist.");
   const r=await getText(home.toString());return json({success:true,source:id,type:"home",url:home.toString(),items:movieCards(r.text,home.toString()),page:metadata(r.text,home.toString())},200,o)
  }
  if(action==="search"){
   const q=(u.searchParams.get("q")||"").trim();if(!q)return json({success:false,error:"q parameter required."},400,o);
   const search=searchTarget(s,q,target);if(!allowed(search,s))throw Error("Search URL is outside the source allowlist.");
   const r=await getText(search.toString());return json({success:true,source:id,type:"search",query:q,url:search.toString(),items:movieCards(r.text,search.toString()),page:metadata(r.text,search.toString())},200,o)
  }
  if(action==="sitemap"){
   const su=new URL(s.sitemapPath||"/sitemap.xml",target.origin),r=await getText(su.toString(),"application/xml,text/xml");
   return json({success:true,source:id,sitemap:su.toString(),entries:sitemap(r.text,su,Math.min(Number(u.searchParams.get("limit"))||200,500))},200,o)
  }
  if(action==="inspect"||action==="detail"){
   const r=await getText(target.toString()),ct=r.response.headers.get("content-type")||"";
   if(ct.includes("xml")||target.pathname.endsWith(".xml"))return json({success:true,source:id,kind:"xml",contentType:ct,entries:sitemap(r.text,target,200)},200,o);
   if(!ct.includes("html")&&!/\.html?$/i.test(target.pathname))return json({success:true,source:id,kind:"other",contentType:ct,note:"Only public HTML metadata is parsed."},200,o);
   return json({success:true,source:id,kind:"html",contentType:ct,data:metadata(r.text,target.toString())},200,o)
  }
 }catch(e){return json({success:false,source:id,error:e.message},502,o)}
 return json({success:false,error:"Unknown source endpoint."},404,o)
}
export default {async fetch(req,env){const reqOrigin=req.headers.get("Origin")||"",configured=env.ALLOWED_ORIGIN||"*",origin=configured==="*"||!reqOrigin||reqOrigin===configured?configured:"null";if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors(origin)});const u=new URL(req.url);if(req.method==="GET"&&u.pathname==="/api/health")return json({success:true,name:"APIForge Universal API Platform",version:"0.2.0",status:"online"},200,origin);if(req.method==="GET"&&u.pathname==="/api/sources"){try{return json({success:true,sources:Object.entries(config(env)).map(([id,s])=>({id,domains:s.domains||[],sitemapPath:s.sitemapPath||"/sitemap.xml"}))},200,origin)}catch(e){return json({success:false,error:e.message},500,origin)}}if(req.method==="GET"&&(["/api/source/health","/api/source/inspect","/api/source/sitemap"].includes(u.pathname)||/^\/api\/[a-z0-9-]+\/(health|inspect|sitemap|home|search|detail|player)$/i.test(u.pathname)))return sourceApi(req,env,u,origin);if(req.method==="POST"&&u.pathname==="/api/ai/detect-schema"){if(!authorized(env,req))return json({success:false,error:"Valid API key required."},401,origin);let p;try{p=await req.json()}catch{return json({success:false,error:"Invalid JSON body."},400,origin)}return json({success:true,detector:"heuristic-v1",result:detect(p?.response)},200,origin)}if(req.method!=="POST")return json({error:"Use GET for platform routes or POST for gateway requests."},405,origin);if(!authorized(env,req))return json({success:false,error:"Valid API key required."},401,origin);let input;try{input=await req.json()}catch{return json({error:"Invalid JSON payload."},400,origin)}if(!input||typeof input.url!=="string"||typeof input.method!=="string")return json({error:"A URL and HTTP method are required."},400,origin);const method=input.method.toUpperCase();if(!METHODS.has(method))return json({error:"Unsupported method."},400,origin);let target;try{target=validUrl(input.url)}catch(e){return json({error:e.message},400,origin)}const body=typeof input.body==="string"?input.body:"";if(new TextEncoder().encode(body).length>256_000)return json({error:"Request body too large."},413,origin);if((method==="GET"||method==="DELETE")&&body)return json({error:"This method does not accept a body."},400,origin);const headers=new Headers();if(input.headers&&typeof input.headers==="object"&&!Array.isArray(input.headers))for(const [k,v] of Object.entries(input.headers)){if(typeof v!=="string"||BLOCKED.has(k.toLowerCase())||/[\r\n]/.test(k+v))continue;try{headers.set(k,v)}catch{return json({error:"Invalid request header."},400,origin)}}if(body&&!headers.has("content-type"))headers.set("Content-Type","application/json");const c=new AbortController(),timer=setTimeout(()=>c.abort(),TIMEOUT),started=Date.now();try{const r=await fetch(target.toString(),{method,headers,body:body||undefined,redirect:"manual",signal:c.signal}),rh={};for(const [k,v] of r.headers)if(!["set-cookie","set-cookie2"].includes(k.toLowerCase()))rh[k]=v;if(r.status>=300&&r.status<400){await r.body?.cancel();return json({error:"Upstream redirect blocked.",upstreamStatus:r.status,headers:rh,durationMs:Date.now()-started},200,origin)}const reader=r.body?.getReader(),chunks=[];let n=0;if(reader)while(true){const x=await reader.read();if(x.done)break;n+=x.value.byteLength;if(n>MAX_BYTES){await reader.cancel();return json({error:"Response exceeded 1 MB."},200,origin)}chunks.push(x.value)}const b=new Uint8Array(n);let off=0;for(const x of chunks){b.set(x,off);off+=x.length}const text=new TextDecoder().decode(b);let parsed=text;if((r.headers.get("content-type")||"").includes("json")){try{parsed=JSON.parse(text)}catch{}}return json({upstreamStatus:r.status,upstreamStatusText:r.statusText,headers:rh,body:parsed,durationMs:Date.now()-started},200,origin)}catch(e){return json({error:e.name==="AbortError"?"Request timed out.":"Could not reach target API.",durationMs:Date.now()-started},200,origin)}finally{clearTimeout(timer)}}};

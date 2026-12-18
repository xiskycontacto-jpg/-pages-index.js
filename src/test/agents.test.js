import test from "node:test";
import assert from "node:assert/strict";
import { ROLES, executeAgent, ask } from "../api/run.js";
import { parsePlan } from "../api/orchestrate.js";
import agentsHandler from "../api/agents.js";
import { isAuthorized, requireApiKey } from "../lib/auth.js";
import { searchWeb } from "../lib/research.js";

const specialistIds = [
  "opportunity-hunter", "money-growth", "sales-copilot",
  "social-media", "content-factory", "music-video", "automation-engineer"
];

test("SUPREMA and all seven active specialist role prompts exist and are distinct", () => {
  assert.equal(Object.keys(ROLES).length, 8);
  assert.ok(ROLES.suprema.length > 50);
  for (const id of specialistIds) assert.ok(ROLES[id]?.length > 50, `Missing role prompt: ${id}`);
  assert.equal(new Set(Object.values(ROLES)).size, 8);
});

test("public agent catalog exposes SUPREMA and exactly seven active specialists", () => {
  let payload;
  const res = { setHeader(){}, status(code){ assert.equal(code,200); return this; }, json(value){ payload=value; return this; } };
  agentsHandler({method:"GET"},res);
  assert.equal(payload.agents.length,8);
  assert.deepEqual(payload.agents.map(a=>a.id),["suprema",...specialistIds]);
});

test("API key validation rejects missing, wrong and weak secrets", () => {
  assert.equal(isAuthorized({headers:{}}, "x".repeat(32)), false);
  assert.equal(isAuthorized({headers:{"x-nexora-key":"wrong"}}, "x".repeat(32)), false);
  assert.equal(isAuthorized({headers:{"x-nexora-key":"x".repeat(32)}}, "x".repeat(32)), true);
  assert.equal(isAuthorized({headers:{"x-nexora-key":"x".repeat(31)}}, "x".repeat(31)), false);
});

test("all seven specialists execute independently with mocked providers", async () => {
  const previousKey=process.env.GROQ_API_KEY;
  const previousModel=process.env.GROQ_MODEL;
  const previousResearchKey=process.env.FIRECRAWL_API_KEY;
  const previousFetch=globalThis.fetch;
  process.env.GROQ_API_KEY="test-key-not-real";
  process.env.GROQ_MODEL="openai/gpt-oss-120b";
  process.env.FIRECRAWL_API_KEY="test-firecrawl-key";
  globalThis.fetch=async (url,options)=> {
    if(String(url).includes("firecrawl.dev")) {
      return new Response(JSON.stringify({success:true,data:{web:[{title:"Fuente simulada",url:"https://example.com/source",description:"Fuente de test",markdown:"Contenido de prueba"}]}}),{status:200,headers:{"Content-Type":"application/json"}});
    }
    const body=JSON.parse(options.body);
    return new Response(JSON.stringify({choices:[{message:{content:"RESULTADO DE PRUEBA: "+body.messages[1].content}}]}),{status:200,headers:{"Content-Type":"application/json"}});
  };
  try {
    for(const id of specialistIds) {
      const result=await executeAgent(id,"Prueba aislada del especialista "+id);
      assert.equal(result.ok,true,id);
      assert.equal(result.agent,id);
      assert.match(result.answer,new RegExp(id));
      assert.equal(result.provider,"Groq");
      if(id==="opportunity-hunter") {
        assert.equal(result.research_status,"verified");
        assert.equal(result.research_sources.length,1);
      }
    }
  } finally {
    globalThis.fetch=previousFetch;
    if(previousKey===undefined) delete process.env.GROQ_API_KEY; else process.env.GROQ_API_KEY=previousKey;
    if(previousModel===undefined) delete process.env.GROQ_MODEL; else process.env.GROQ_MODEL=previousModel;
    if(previousResearchKey===undefined) delete process.env.FIRECRAWL_API_KEY; else process.env.FIRECRAWL_API_KEY=previousResearchKey;
  }
});


test("Firecrawl normalizes nested grouped v2 web search results", async () => {
  const previousKey=process.env.FIRECRAWL_API_KEY;
  const previousFetch=globalThis.fetch;
  process.env.FIRECRAWL_API_KEY="test-firecrawl-key";
  globalThis.fetch=async()=>new Response(JSON.stringify({
    success:true,
    data:{web:{results:[{metadata:{sourceURL:"https://example.com/verified",title:"Verified source"},description:"Public description",markdown:"# Source content"}]}}
  }),{status:200,headers:{"Content-Type":"application/json"}});
  try {
    const result=await searchWeb("test query",{limit:1});
    assert.equal(result.sources.length,1);
    assert.equal(result.sources[0].url,"https://example.com/verified");
    assert.equal(result.sources[0].title,"Verified source");
    assert.match(result.sources[0].markdown,/Source content/);
  } finally {
    globalThis.fetch=previousFetch;
    if(previousKey===undefined) delete process.env.FIRECRAWL_API_KEY; else process.env.FIRECRAWL_API_KEY=previousKey;
  }
});

test("Firecrawl drops unrelated results when researching a named venue", async () => {
  const previousKey=process.env.FIRECRAWL_API_KEY;
  const previousFetch=globalThis.fetch;
  process.env.FIRECRAWL_API_KEY="test-firecrawl-key";
  globalThis.fetch=async()=>new Response(JSON.stringify({
    success:true,
    data:{web:[
      {title:"Sala Apolo - Home",url:"https://m.facebook.com/pages/Sala-Apolo/453740061375583",description:"Sala Apolo, Barcelona, Spain"},
      {title:"Weather report",url:"https://example.com/weather",description:"Barcelona weather"}
    ]}
  }),{status:200,headers:{"Content-Type":"application/json"}});
  try {
    const result=await searchWeb("Sala Apolo Barcelona conciertos",{limit:3});
    assert.equal(result.sources.length,1);
    assert.match(result.sources[0].title,/Sala Apolo/i);
  } finally {
    globalThis.fetch=previousFetch;
    if(previousKey===undefined) delete process.env.FIRECRAWL_API_KEY; else process.env.FIRECRAWL_API_KEY=previousKey;
  }
});

test("Firecrawl refuses successful responses without usable web URLs", async () => {
  const previousKey=process.env.FIRECRAWL_API_KEY;
  const previousFetch=globalThis.fetch;
  process.env.FIRECRAWL_API_KEY="test-firecrawl-key";
  globalThis.fetch=async()=>new Response(JSON.stringify({success:true,data:{web:[]}}),{status:200});
  try {
    await assert.rejects(()=>searchWeb("test query"),/sin resultados web utilizables/);
  } finally {
    globalThis.fetch=previousFetch;
    if(previousKey===undefined) delete process.env.FIRECRAWL_API_KEY; else process.env.FIRECRAWL_API_KEY=previousKey;
  }
});

test("SUPREMA can process a director prompt with a mocked LLM", async () => {
  const previousKey=process.env.GROQ_API_KEY;
  const previousModel=process.env.GROQ_MODEL;
  const previousFetch=globalThis.fetch;
  process.env.GROQ_API_KEY="test-key-not-real";
  process.env.GROQ_MODEL="openai/gpt-oss-120b";
  globalThis.fetch=async (_url,options)=> {
    const body=JSON.parse(options.body);
    assert.match(body.messages[0].content,/directora/i);
    assert.equal(body.reasoning_effort,"low");
    assert.equal(body.include_reasoning,false);
    return new Response(JSON.stringify({choices:[{message:{content:"SUPREMA_TEST_OK"}}]}),{status:200,headers:{"Content-Type":"application/json"}});
  };
  try {
    const result=await ask(ROLES.suprema,"Prueba de dirección","",50);
    assert.equal(result.answer,"SUPREMA_TEST_OK");
  } finally {
    globalThis.fetch=previousFetch;
    if(previousKey===undefined) delete process.env.GROQ_API_KEY; else process.env.GROQ_API_KEY=previousKey;
    if(previousModel===undefined) delete process.env.GROQ_MODEL; else process.env.GROQ_MODEL=previousModel;
  }
});

test("SUPREMA plan parser accepts all seven specialists and removes duplicates or unknown IDs", () => {
  const ids = [...specialistIds, specialistIds[0], "unknown-agent"];
  const plan = parsePlan(JSON.stringify({agents:ids,reason:"Misión integral"}));
  assert.deepEqual(plan.agents,specialistIds);
});

test("SUPREMA plan parser rejects invalid plans instead of silently assigning a fallback", () => {
  assert.throws(() => parsePlan("not json"), /JSON válido/);
  assert.throws(() => parsePlan(JSON.stringify({agents:["unknown-agent"]})), /ningún especialista válido/);
});

test("Vercel Preview SSO does not bypass Production API authentication", () => {
  const previousEnv=process.env.VERCEL_ENV;
  const previousSecret=process.env.NEXORA_API_SECRET;
  const makeResponse=()=>({
    code:null,payload:null,
    setHeader(){},
    status(code){this.code=code;return this;},
    json(payload){this.payload=payload;return this;}
  });
  try {
    delete process.env.NEXORA_API_SECRET;
    process.env.VERCEL_ENV="preview";
    const preview=makeResponse();
    assert.equal(requireApiKey({headers:{}},preview),true);
    process.env.VERCEL_ENV="production";
    const production=makeResponse();
    assert.equal(requireApiKey({headers:{}},production),false);
    assert.equal(production.code,503);
    assert.match(production.payload.error,/NEXORA_API_SECRET/);
  } finally {
    if(previousEnv===undefined) delete process.env.VERCEL_ENV; else process.env.VERCEL_ENV=previousEnv;
    if(previousSecret===undefined) delete process.env.NEXORA_API_SECRET; else process.env.NEXORA_API_SECRET=previousSecret;
  }
});

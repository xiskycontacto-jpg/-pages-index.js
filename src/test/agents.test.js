import test from "node:test";
import assert from "node:assert/strict";
import { ROLES, executeAgent, ask } from "../api/run.js";
import { parsePlan } from "../api/orchestrate.js";
import agentsHandler from "../api/agents.js";
import { isAuthorized, requireApiKey } from "../lib/auth.js";

const specialistIds = [
  "opportunity-hunter", "money-growth", "sales-copilot",
  "social-media", "content-factory", "automation-engineer"
];

test("SUPREMA and all seven specialist role prompts exist and are distinct", () => {
  assert.equal(Object.keys(ROLES).length, 7);
  assert.ok(ROLES.suprema.length > 50);
  for (const id of specialistIds) assert.ok(ROLES[id]?.length > 50, `Missing role prompt: ${id}`);
  assert.equal(new Set(Object.values(ROLES)).size, 8);
});

test("public agent catalog exposes exactly the eight expected agents", () => {
  let payload;
  const res = { setHeader(){}, status(code){ assert.equal(code,200); return this; }, json(value){ payload=value; return this; } };
  agentsHandler({method:"GET"},res);
  assert.equal(payload.agents.length,7);
  assert.deepEqual(payload.agents.map(a=>a.id),["suprema",...specialistIds]);
  assert.ok(!payload.agents.some(a=>a.id==="music-video"));
});

test("API key validation rejects missing, wrong and weak secrets", () => {
  assert.equal(isAuthorized({headers:{}}, "x".repeat(32)), false);
  assert.equal(isAuthorized({headers:{"x-nexora-key":"wrong"}}, "x".repeat(32)), false);
  assert.equal(isAuthorized({headers:{"x-nexora-key":"x".repeat(32)}}, "x".repeat(32)), true);
  assert.equal(isAuthorized({headers:{"x-nexora-key":"x".repeat(31)}}, "x".repeat(31)), false);
});

test("each of the seven specialists executes independently with a mocked LLM (no network or paid credits)", async () => {
  const previousKey=process.env.GROQ_API_KEY;
  const previousModel=process.env.GROQ_MODEL;
  const previousFetch=globalThis.fetch;
  process.env.GROQ_API_KEY="test-key-not-real";
  process.env.GROQ_MODEL="openai/gpt-oss-120b";
  globalThis.fetch=async (_url,options)=> {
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
    }
  } finally {
    globalThis.fetch=previousFetch;
    if(previousKey===undefined) delete process.env.GROQ_API_KEY; else process.env.GROQ_API_KEY=previousKey;
    if(previousModel===undefined) delete process.env.GROQ_MODEL; else process.env.GROQ_MODEL=previousModel;
  }
});

test("SUPREMA can process a director prompt with a mocked LLM (no network or paid credits)", async () => {
  const previousKey=process.env.GROQ_API_KEY;
  const previousModel=process.env.GROQ_MODEL;
  const previousFetch=globalThis.fetch;
  process.env.GROQ_API_KEY="test-key-not-real";
  process.env.GROQ_MODEL="openai/gpt-oss-120b";
  globalThis.fetch=async (_url,options)=> {
    const body=JSON.parse(options.body);
    assert.match(body.messages[0].content,/directora/i);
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


test("Vercel SSO-protected Preview works without a second app password; Production stays locked", () => {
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
    assert.equal(preview.code,null);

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


test("SUPREMA plan parser accepts all six active specialists and removes duplicates", () => {
  const ids = [...specialistIds, specialistIds[0], "music-video", "unknown-agent"];
  const plan = parsePlan(JSON.stringify({agents:ids,reason:"Misión integral"}));
  assert.deepEqual(plan.agents,specialistIds);
});

test("SUPREMA plan parser rejects invalid plans instead of silently assigning a fallback agent", () => {
  assert.throws(() => parsePlan("not json"), /JSON válido/);
  assert.throws(() => parsePlan(JSON.stringify({agents:["music-video"]})), /ningún especialista válido/);
});

import { ensureMemory } from "./memory.js";

export async function inspectConnections() {
  let provider="none", model=null, llm=false, memory=false, llm_error=null, memory_error=null;
  const g=process.env.GROQ_API_KEY, o=process.env.OPENROUTER_API_KEY;
  if(g) {
    provider="Groq";
    model=process.env.GROQ_MODEL||"openai/gpt-oss-120b";
    try {
      const r=await fetch("https://api.groq.com/openai/v1/models",{headers:{Authorization:"Bearer "+g},signal:AbortSignal.timeout(8000)});
      llm=r.ok; if(!r.ok) llm_error="Groq HTTP "+r.status;
    } catch(e) { llm_error=e.message; }
  }
  if(!llm&&o) {
    provider="OpenRouter"; model=process.env.OPENROUTER_MODEL||"openrouter/free";
    try {
      const r=await fetch("https://openrouter.ai/api/v1/models",{headers:{Authorization:"Bearer "+o},signal:AbortSignal.timeout(8000)});
      llm=r.ok; if(!r.ok) llm_error="OpenRouter HTTP "+r.status;
    } catch(e) { llm_error=e.message; }
  }
  try {
    const db=await ensureMemory();
    await db`SELECT 1 AS health_check`;
    memory=true;
  } catch(e) { memory_error=e.message; }
  const research=!!process.env.FIRECRAWL_API_KEY;
  return {
    status:llm&&memory?"operational":"degraded",
    llm_connected:llm,provider,model,llm_error,
    memory_connected:memory,memory_error,
    research_configured:research, research_status:"configuration_only",
    
  };
}

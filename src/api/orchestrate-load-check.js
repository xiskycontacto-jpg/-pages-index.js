export default async function handler(req,res) {
  try {
    const mod=await import("./orchestrate.js");
    return res.status(200).json({loaded:typeof mod.default==="function",exports:Object.keys(mod)});
  } catch(e) {
    return res.status(500).json({load_error:e.message,stack:e.stack});
  }
}
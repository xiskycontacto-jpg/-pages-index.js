import orchestrateHandler from "./orchestrate.js";
export default function handler(req,res) {
  return res.status(200).json({loaded:typeof orchestrateHandler==="function",type:typeof orchestrateHandler});
}
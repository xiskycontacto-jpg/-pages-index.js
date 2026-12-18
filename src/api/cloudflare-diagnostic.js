export const config = { maxDuration: 30 };

async function check(url,token) {
  try {
    const r=await fetch(url,{headers:{Authorization:"Bearer "+token},signal:AbortSignal.timeout(9000)});
    const data=await r.json().catch(()=>({}));
    return {
      http_status:r.status,
      success:r.ok&&data.success!==false,
      token_status:data.result?.status||null,
      errors:(data.errors||[]).map(x=>({code:x.code??null,message:x.message||"Error"}))
    };
  } catch(e) {
    return {http_status:null,success:false,token_status:null,errors:[{message:e.message}]};
  }
}

export default async function handler(req,res) {
  res.setHeader("Cache-Control","private, no-store");
  if(req.method!=="GET") return res.status(405).json({ok:false,error:"Método no permitido"});
  if(process.env.VERCEL_ENV!=="preview" || process.env.VERCEL_GIT_COMMIT_REF!=="nexora/audit-and-free-launch") {
    return res.status(404).json({ok:false,error:"Diagnóstico disponible únicamente en Preview protegido."});
  }
  const token=process.env.CLOUDFLARE_API_TOKEN;
  const account=process.env.CLOUDFLARE_ACCOUNT_ID;
  if(!token||!account) return res.status(200).json({configured:false,error:"Falta token o Account ID."});
  const userVerify=await check("https://api.cloudflare.com/client/v4/user/tokens/verify",token);
  const accountVerify=await check("https://api.cloudflare.com/client/v4/accounts/"+account+"/tokens/verify",token);
  const aiAccess=await check("https://api.cloudflare.com/client/v4/accounts/"+account+"/ai/models/search?search=flux-1-schnell&per_page=1",token);
  let permissionGroups={http_status:null,success:false,groups:[]};
  try {
    const p=await fetch("https://api.cloudflare.com/client/v4/user/tokens/permission_groups",{headers:{Authorization:"Bearer "+token},signal:AbortSignal.timeout(9000)});
    const d=await p.json().catch(()=>({}));
    permissionGroups={
      http_status:p.status,
      success:p.ok&&d.success!==false,
      groups:(d.result||[]).filter(x=>/^(Workers AI (Read|Write)|API Tokens (Read|Write))$/i.test(x.name||"")).map(x=>({id:x.id,name:x.name,is_selectable:x.is_selectable??null,scopes:x.scopes||[]}))
    };
  } catch(e) { permissionGroups={http_status:null,success:false,groups:[],error:e.message}; }
  let diagnosis="Token no validado: revisar token, tipo y cuenta.";
  if(userVerify.success&&userVerify.token_status==="active") diagnosis=aiAccess.success?"Token de usuario activo y acceso Workers AI de lectura confirmado.":"Token de usuario activo, pero acceso Workers AI denegado o sin permiso AI.";
  if(accountVerify.success&&accountVerify.token_status==="active") diagnosis=aiAccess.success?"Token de cuenta activo y acceso Workers AI de lectura confirmado.":"Token de cuenta activo, pero acceso Workers AI denegado o sin permiso AI.";
  return res.status(200).json({configured:true,user_token_verification:userVerify,account_token_verification:accountVerify,workers_ai_access:aiAccess,relevant_permission_groups:permissionGroups,diagnosis});
}

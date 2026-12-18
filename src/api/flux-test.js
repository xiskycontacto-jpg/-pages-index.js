import imageHandler from "./image.js";

export const config = { maxDuration: 180 };

export default async function handler(req,res) {
  res.setHeader("Cache-Control","private, no-store");
  if(req.method!=="GET") return res.status(405).json({ok:false,error:"Método no permitido"});
  if(process.env.VERCEL_ENV!=="preview" || process.env.VERCEL_GIT_COMMIT_REF!=="nexora/audit-and-free-launch") {
    return res.status(404).json({ok:false,error:"Prueba disponible únicamente en la rama Preview protegida."});
  }
  const inner={
    code:200,body:null,
    setHeader(){return this;},
    status(code){this.code=code;return this;},
    json(body){this.body=body;return this;}
  };
  await imageHandler({
    method:"POST",
    body:{prompt:"A polished minimalist 3D illustration of an abstract AI neural network core, luminous interconnected nodes, deep midnight blue background, elegant cyan and violet light, premium enterprise technology aesthetic, no text, square composition."}
  },inner);
  const image=inner.body?.image;
  return res.status(inner.code).json({
    test:"nexora-live-flux",
    environment:"preview",
    http_status:inner.code,
    ok:inner.body?.ok===true && typeof image==="string",
    mime:image?.slice(0,30)||null,
    image_bytes:image?Math.floor((image.length-("data:image/jpeg;base64,".length))*3/4):0,
    error:inner.body?.error||null
  });
}

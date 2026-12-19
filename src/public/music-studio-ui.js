const el=id=>document.getElementById(id);
const input=el("musicFile"),record=el("studioRecord"),stop=el("studioStop"),status=el("studioRecordStatus");
let stream=null,recorder=null,chunks=[],audioContext=null,raf=0;
function drawWave(buffer){
 const canvas=el("studioWave");if(!canvas)return;const ctx=canvas.getContext("2d"),w=canvas.width,h=canvas.height;
 ctx.clearRect(0,0,w,h);ctx.strokeStyle="#263957";ctx.beginPath();ctx.moveTo(0,h/2);ctx.lineTo(w,h/2);ctx.stroke();
 const data=buffer.getChannelData(0),step=Math.max(1,Math.floor(data.length/w));ctx.strokeStyle="#86aaff";ctx.lineWidth=1.5;ctx.beginPath();
 for(let x=0;x<w;x++){let min=1,max=-1;for(let j=0;j<step;j++){const v=data[x*step+j]||0;min=Math.min(min,v);max=Math.max(max,v)}ctx.moveTo(x,(1+min)*h/2);ctx.lineTo(x,(1+max)*h/2)}ctx.stroke();
}
async function inspect(file){
 if(!file)return;el("studioFileInfo").textContent=file.name+" · "+(file.size/1048576).toFixed(1)+" MB";
 try{const c=new AudioContext(),buf=await c.decodeAudioData(await file.arrayBuffer());drawWave(buf);el("studioFileInfo").textContent=file.name+" · "+(file.size/1048576).toFixed(1)+" MB · "+Math.floor(buf.duration/60)+":"+String(Math.floor(buf.duration%60)).padStart(2,"0");await c.close()}catch(e){el("studioFileInfo").textContent=file.name+" · No se pudo previsualizar la forma de onda: "+e.message}
}
input?.addEventListener("change",()=>inspect(input.files?.[0]));
el("studioBpm")?.addEventListener("input",e=>el("studioBpmValue").textContent=e.target.value+" BPM");
for(const [id,out,suffix] of [["studioOriginalGain","studioOriginalValue","%"],["studioMasterGain","studioMasterValue","%"],["studioLowEQ","studioLowValue"," dB"],["studioMidEQ","studioMidValue"," dB"],["studioHighEQ","studioHighValue"," dB"],["studioReverb","studioReverbValue","%"]]){
 el(id)?.addEventListener("input",e=>el(out).textContent=e.target.value+suffix);
}
function meter(){
 if(!audioContext||!stream)return;const analyser=audioContext.createAnalyser();const source=audioContext.createMediaStreamSource(stream);source.connect(analyser);analyser.fftSize=256;const data=new Uint8Array(analyser.frequencyBinCount);
 const tick=()=>{analyser.getByteTimeDomainData(data);let sum=0;for(const x of data){const v=(x-128)/128;sum+=v*v}const rms=Math.sqrt(sum/data.length);el("studioMicMeter").style.width=Math.min(100,rms*260)+"%";raf=requestAnimationFrame(tick)};tick();
}
record?.addEventListener("click",async()=>{
 record.disabled=true;status.textContent="Solicitando permiso para usar el micrófono…";
 try{
  if(!navigator.mediaDevices?.getUserMedia)throw Error("La grabación requiere un navegador compatible y una página HTTPS.");
  stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
  const mime=["audio/webm;codecs=opus","audio/ogg;codecs=opus","audio/mp4"].find(x=>MediaRecorder.isTypeSupported(x));
  recorder=new MediaRecorder(stream,mime?{mimeType:mime}:undefined);chunks=[];
  recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
  recorder.onstop=()=>{
   const blob=new Blob(chunks,{type:recorder.mimeType||"audio/webm"}),ext=blob.type.includes("mp4")?"m4a":blob.type.includes("ogg")?"ogg":"webm";
   const file=new File([blob],"nexora_toma_"+new Date().toISOString().replace(/[:.]/g,"-")+"."+ext,{type:blob.type});
   const dt=new DataTransfer();dt.items.add(file);input.files=dt.files;inspect(file);
   status.textContent="Toma grabada · "+(blob.size/1048576).toFixed(1)+" MB. Ya está cargada en el estudio.";
   stream?.getTracks().forEach(t=>t.stop());stream=null;audioContext?.close();audioContext=null;cancelAnimationFrame(raf);el("studioMicMeter").style.width="0%";
  };
  recorder.start(250);audioContext=new AudioContext();meter();record.disabled=false;stop.disabled=false;status.textContent="Grabando. Habla o canta cerca del micrófono.";
 }catch(e){status.textContent="No se pudo iniciar la grabación: "+e.message;record.disabled=false;stream?.getTracks().forEach(t=>t.stop());stream=null}
});
stop?.addEventListener("click",()=>{if(recorder?.state==="recording"){recorder.stop();stop.disabled=true;record.disabled=false}});

// Nexora Music Intelligence — análisis local sin subir audio ni usar servicios de pago.
const $ = id => document.getElementById(id);
const NOTES = ["Do","Do♯","Re","Re♯","Mi","Fa","Fa♯","Sol","Sol♯","La","La♯","Si"];
const MAJOR = [6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88];
const MINOR = [6.33,2.68,3.52,5.38,2.6,3.53,2.54,4.75,3.98,2.69,3.34,3.17];
function fft(re,im){
 const n=re.length;
 for(let i=1,j=0;i<n;i++){let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]]}}
 for(let len=2;len<=n;len<<=1){const ang=-2*Math.PI/len,wr0=Math.cos(ang),wi0=Math.sin(ang);for(let i=0;i<n;i+=len){let wr=1,wi=0;for(let j=0;j<len/2;j++){const u=i+j,v=i+j+len/2,tr=re[v]*wr-im[v]*wi,ti=re[v]*wi+im[v]*wr;re[v]=re[u]-tr;im[v]=im[u]-ti;re[u]+=tr;im[u]+=ti;const nw=wr*wr0-wi*wi0;wi=wr*wi0+wi*wr0;wr=nw}}}
}
function corr(a,b){let ma=0,mb=0;for(let i=0;i<12;i++){ma+=a[i];mb+=b[i]}ma/=12;mb/=12;let num=0,da=0,db=0;for(let i=0;i<12;i++){const x=a[i]-ma,y=b[i]-mb;num+=x*y;da+=x*x;db+=y*y}return num/Math.sqrt((da*db)||1)}
function detectKey(chroma){
 let best={score:-2},second=-2;
 for(let root=0;root<12;root++)for(const mode of ["major","minor"]){const profile=mode==="major"?MAJOR:MINOR,rot=profile.map((_,i)=>profile[(i-root+12)%12]),score=corr(chroma,rot);if(score>best.score){second=best.score;best={root,mode,score}}else if(score>second)second=score}
 return {...best,confidence:Math.max(0,Math.min(1,(best.score-second)*3.2))};
}
function detectChord(c){
 let best={score:-Infinity};
 for(let root=0;root<12;root++)for(const mode of ["major","minor"]){const tones=mode==="major"?[0,4,7]:[0,3,7],set=new Set(tones.map(x=>(root+x)%12));let score=0;for(let i=0;i<12;i++)score+=c[i]*(set.has(i)?1:-.32);if(score>best.score)best={root,mode,score}}
 return NOTES[best.root]+(best.mode==="minor"?"m":"");
}
function tempoFromOnsets(samples,sr){
 const win=1024,hop=512,env=[];let prev=0;
 for(let i=0;i+win<samples.length;i+=hop){let e=0;for(let j=0;j<win;j+=4){const x=samples[i+j];e+=x*x}e=Math.sqrt(e/(win/4));env.push(Math.max(0,e-prev));prev=e}
 const rate=sr/hop;let best={bpm:0,score:-1};
 for(let bpm=55;bpm<=180;bpm++){const lag=Math.round(rate*60/bpm);let score=0,n=0;for(let i=lag;i<env.length;i++){score+=env[i]*env[i-lag];n++}score/=Math.max(1,n);if(score>best.score)best={bpm,score}}
 return best.bpm;
}
async function analyse(file){
 const ctx=new AudioContext();let buffer;
 try{buffer=await ctx.decodeAudioData(await file.arrayBuffer())}finally{await ctx.close()}
 const sr=buffer.sampleRate,mono=new Float32Array(buffer.length),left=buffer.getChannelData(0),right=buffer.numberOfChannels>1?buffer.getChannelData(1):left;
 for(let i=0;i<mono.length;i++)mono[i]=(left[i]+right[i])*.5;
 const bpm=tempoFromOnsets(mono,sr),N=4096,hop=4096,window=new Float32Array(N),re=new Float64Array(N),im=new Float64Array(N),global=new Float64Array(12),sections=[];
 const frames=Math.floor((mono.length-N)/hop),sectionFrames=Math.max(1,Math.floor(sr*8/hop));let local=new Float64Array(12),localCount=0;
 const freqs=Array.from({length:12},(_,pc)=>Array.from({length:4},(_,oct)=>440*Math.pow(2,((12*(oct+2)+pc)-69)/12)));
 for(let f=0;f<=frames;f++){
  const start=f*hop;for(let i=0;i<N;i++){const x=mono[start+i];window[i]=x*(.5-.5*Math.cos(2*Math.PI*i/(N-1)));re[i]=window[i];im[i]=0}
  fft(re,im);
  const energy=new Float64Array(12);
  for(let pc=0;pc<12;pc++)for(const hz of freqs[pc]){const bin=Math.round(hz*N/sr);if(bin>1&&bin<N/2){const mag=Math.hypot(re[bin],im[bin]);energy[pc]+=mag/(1+Math.pow(hz/1400,1.1))}}
  for(let pc=0;pc<12;pc++){global[pc]+=energy[pc];local[pc]+=energy[pc]}localCount++;
  if(localCount>=sectionFrames||f===frames){sections.push(Array.from(local));local.fill(0);localCount=0}
 }
 const chroma=Array.from(global,x=>Math.log1p(x));const key=detectKey(chroma);
 const chords=sections.map(detectChord);
 const clean=chords.filter((x,i)=>i===0||x!==chords[i-1]);
 return {bpm,key,chords:clean,chroma,confidence:key.confidence,duration:buffer.duration};
}
function show(result){
 const box=$("studioAnalysisResult");if(!box)return;
 const confidence=result.confidence>.28?"orientativa con confianza moderada":"de baja confianza; conviene confirmarla escuchando";
 box.textContent="Análisis automático (orientativo)\nTempo estimado: "+result.bpm+" BPM · Tonalidad candidata: "+NOTES[result.key.root]+" "+(result.key.mode==="minor"?"menor":"mayor")+" ("+confidence+").\nAcordes detectados por bloques de unos 8 segundos: "+result.chords.join(" · ")+".\n\nImportante: la grabación conserva voz y guitarra mezcladas. El análisis puede confundir acordes por la melodía, afinación o rasgueo; úsalo como punto de partida, no como verdad musical.";
 const tempo=$("studioBpm");if(tempo){tempo.value=Math.max(Number(tempo.min),Math.min(Number(tempo.max),result.bpm));$("studioBpmValue").textContent=tempo.value+" BPM"}
}
$("analyseMusic")?.addEventListener("click",async()=>{
 const file=$("musicFile")?.files?.[0],button=$("analyseMusic"),status=$("studioAnalysisStatus");
 if(!file){status.textContent="Carga primero una grabación.";return}
 button.disabled=true;status.textContent="Escuchando y analizando tempo, tonalidad y armonía en este dispositivo…";
 try{const result=await analyse(file);show(result);status.textContent="Análisis terminado. Revisa las sugerencias antes de producir."}
 catch(e){status.textContent="No se pudo analizar el audio: "+e.message}
 finally{button.disabled=false}
});

const $m=id=>document.getElementById(id);
const SR=44100;
function chord(bar){
 const p={
  "Bm-G-D-A":[{root:47,iv:[0,3,7]},{root:43,iv:[0,4,7]},{root:50,iv:[0,4,7]},{root:45,iv:[0,4,7]}],
  "G-D-Em-C":[{root:43,iv:[0,4,7]},{root:50,iv:[0,4,7]},{root:40,iv:[0,3,7]},{root:48,iv:[0,4,7]}],
  "C-G-Am-F":[{root:48,iv:[0,4,7]},{root:43,iv:[0,4,7]},{root:45,iv:[0,3,7]},{root:41,iv:[0,4,7]}],
  "D-A-Bm-G":[{root:50,iv:[0,4,7]},{root:45,iv:[0,4,7]},{root:47,iv:[0,3,7]},{root:43,iv:[0,4,7]}]
 };
 return (p[$m("studioProgression")?.value]||p["Bm-G-D-A"])[bar%4]
}
function energy(bar,bars){const p=bar/Math.max(1,bars-1);if(p<.08)return .55;if((p>.28&&p<.48)||(p>.68&&p<.88))return 1;if(p>.92)return .55;return .72}
function arrange(duration,bpm=Number($m("studioBpm")?.value||72)){
 const beat=60/bpm,barSec=beat*4,bars=Math.ceil(duration/barSec);
 const gain=(id,fallback)=>{const enabled=$m("studioTracks")?.querySelector('[data-track="'+id+'"]')?.checked!==false;const slider=$m("studioTracks")?.querySelector('[data-gain="'+id+'"]');return enabled?Number(slider?.value??Math.round(fallback*100))/100:0};
 const tracks=[
  {name:"Piano",id:"acoustic_grand_piano",gain:gain("piano",.68),notes:[]},
  {name:"Guitarra acústica",id:"acoustic_guitar_steel",gain:gain("guitar",.42),notes:[]},
  {name:"Cuerdas",id:"string_ensemble_1",gain:gain("strings",.28),notes:[]},
  {name:"Bajo",id:"electric_bass_finger",gain:gain("bass",.38),notes:[]},
  {name:"Percusión suave",id:"synth_drum",gain:gain("drums",.14),notes:[]}
 ];
 const add=(t,p,s,d,v)=>{if(s<duration)t.notes.push({p,s,d:Math.min(d,duration-s),v:Math.round(v)})};
 const genre=$m("studioGenre")?.value||"pop",fusion=$m("studioFusion")?.value||"";
 const profiles={
  flamenco:{guitar:"acoustic_guitar_nylon",keys:"acoustic_grand_piano",strings:"string_ensemble_1",groove:"flamenco"},
  rumba:{guitar:"acoustic_guitar_nylon",keys:"acoustic_grand_piano",strings:"string_ensemble_1",groove:"rumba"},
  samba:{guitar:"acoustic_guitar_nylon",keys:"electric_piano_1",strings:"brass_section",groove:"samba"},
  rock:{guitar:"overdriven_guitar",keys:"rock_organ",strings:"string_ensemble_1",groove:"rock"},
  blues:{guitar:"electric_guitar_clean",keys:"drawbar_organ",strings:"brass_section",groove:"blues"},
  salsa:{guitar:"acoustic_guitar_nylon",keys:"electric_piano_1",strings:"brass_section",groove:"salsa"},
  bachata:{guitar:"acoustic_guitar_nylon",keys:"electric_piano_1",strings:"string_ensemble_1",groove:"bachata"},
  merengue:{guitar:"electric_guitar_clean",keys:"accordion",strings:"brass_section",groove:"merengue"},
  reggae:{guitar:"electric_guitar_clean",keys:"rock_organ",strings:"string_ensemble_1",groove:"reggae"},
  jazz:{guitar:"electric_guitar_jazz",keys:"acoustic_grand_piano",strings:"brass_section",groove:"jazz"},
  soul:{guitar:"electric_guitar_clean",keys:"drawbar_organ",strings:"string_ensemble_1",groove:"soul"},
  funk:{guitar:"electric_guitar_clean",keys:"clavinet",strings:"brass_section",groove:"funk"},
  country:{guitar:"acoustic_guitar_steel",keys:"acoustic_grand_piano",strings:"string_ensemble_1",groove:"country"},
  electronic:{guitar:"electric_guitar_clean",keys:"synth_strings_1",strings:"synth_strings_1",groove:"electronic"},
  bolero:{guitar:"acoustic_guitar_nylon",keys:"acoustic_grand_piano",strings:"string_ensemble_1",groove:"bolero"},
  cumbia:{guitar:"electric_guitar_clean",keys:"accordion",strings:"brass_section",groove:"cumbia"},
  tango:{guitar:"acoustic_guitar_nylon",keys:"acoustic_grand_piano",strings:"string_ensemble_1",groove:"tango"},
  acoustic:{guitar:"acoustic_guitar_steel",keys:"acoustic_grand_piano",strings:"string_ensemble_1",groove:"acoustic"},
  cinematic:{guitar:"acoustic_guitar_steel",keys:"acoustic_grand_piano",strings:"string_ensemble_1",groove:"cinematic"},
  pop:{guitar:"acoustic_guitar_steel",keys:"acoustic_grand_piano",strings:"string_ensemble_1",groove:"pop"}
 };
 const profile=profiles[genre]||profiles.pop,blend=profiles[fusion]||null;
 tracks[0].id=blend&&fusion!==genre?profile.keys:profile.keys;
 tracks[1].id=profile.guitar;
 tracks[2].id=profile.strings;
 const style=$m("studioStyle")?.value||"ballad";
 for(let b=0;b<bars;b++){
  const c=chord(b),t=b*barSec,e=energy(b,bars),tri=c.iv.map(x=>c.root+x);
  const arp=style==="acoustic"||["flamenco","rumba","bolero","tango"].includes(profile.groove)?[tri[0]+12,tri[1]+12,tri[2]+12,tri[1]+12]:[tri[0]+12,tri[2]+12,tri[1]+12,tri[2]+12,tri[0]+24,tri[1]+12,tri[2]+12,tri[1]+12];
  arp.forEach((p,i)=>add(tracks[0],p,t+i*(style==="acoustic"?beat:beat/2),beat*.42,38+e*28));
  tri.forEach((p,i)=>add(tracks[1],p+12,t+i*.018,beat*.66,24+e*25));
  tri.forEach(p=>{if(b%2===0)add(tracks[2],p+24,t,barSec*1.85,20+e*24)});
  add(tracks[3],c.root-12,t,beat*.88,34+e*24);add(tracks[3],c.root-5,t+beat*2,beat*.78,28+e*20);
  if(b>=2&&b<bars-1){
   const groove=blend&&fusion!==genre&&b%2?blend.groove:profile.groove;
   const patterns={
    flamenco:{kick:[0,2.5],snare:[1.5,3.5],hat:[.5,1.5,2.5,3.5],clap:[1,3]},
    rumba:{kick:[0,2],snare:[1,3],hat:[.5,1.5,2.5,3.5],clap:[0,1,2,3]},
    samba:{kick:[0,1.5,2.5],snare:[1,3],hat:[0,.5,1,1.5,2,2.5,3,3.5],clap:[]},
    salsa:{kick:[0,2.5],snare:[1,3],hat:[.5,1.5,2.5,3.5],clap:[1.5,3.5]},
    rock:{kick:[0,2],snare:[1,3],hat:[0,.5,1,1.5,2,2.5,3,3.5],clap:[]},
    blues:{kick:[0,2],snare:[1,3],hat:[0,1,2,3],clap:[]},
    reggae:{kick:[0,2],snare:[1,3],hat:[.5,1.5,2.5,3.5],clap:[]},
    jazz:{kick:[0,2],snare:[1,3],hat:[0,1,2,3],clap:[]},
    funk:{kick:[0,1.5,2.5],snare:[1,3],hat:[0,.5,1,1.5,2,2.5,3,3.5],clap:[]},
    electronic:{kick:[0,1,2,3],snare:[1,3],hat:[0,.5,1,1.5,2,2.5,3,3.5],clap:[]},
    bachata:{kick:[0,2],snare:[1,3],hat:[.5,1.5,2.5,3.5],clap:[1,3]},
    merengue:{kick:[0,2],snare:[1,3],hat:[0,.5,1,1.5,2,2.5,3,3.5],clap:[]},
    cumbia:{kick:[0,2],snare:[1,3],hat:[.5,1.5,2.5,3.5],clap:[]},
    country:{kick:[0,2],snare:[1,3],hat:[0,1,2,3],clap:[]},
    bolero:{kick:[0,2],snare:[1,3],hat:[1,3],clap:[]},
    tango:{kick:[0,2],snare:[1,3],hat:[],clap:[]},
    acoustic:{kick:[0,2],snare:[1,3],hat:[1,3],clap:[]},
    cinematic:{kick:[0,2],snare:[1,3],hat:[.5,1.5,2.5,3.5],clap:[]},
    pop:{kick:[0,2],snare:[1,3],hat:[0,.5,1,1.5,2,2.5,3,3.5],clap:[]}
   };
   const pat=patterns[groove]||patterns.pop;
   pat.kick.forEach(x=>add(tracks[4],36,t+x*beat,.12,18+e*18));
   pat.snare.forEach(x=>add(tracks[4],38,t+x*beat,.10,14+e*15));
   pat.hat.forEach(x=>add(tracks[4],42,t+x*beat,.055,9+e*10));
   pat.clap.forEach(x=>add(tracks[4],39,t+x*beat,.09,13+e*16));
  }
 }
 return {bpm,bars,duration,tracks,genre,fusion};
}
function renderPercussion(context,track){
 if(track.gain<=0)return;
 const length=Math.ceil(context.sampleRate*.22),noise=context.createBuffer(1,length,context.sampleRate),data=noise.getChannelData(0);let seed=9173;
 for(let i=0;i<length;i++){seed=(seed*16807)%2147483647;data[i]=(seed/1073741823.5)-1}
 const level=track.gain/.14;
 for(const n of track.notes){const at=n.s,velocity=n.v/127*level;
  if(n.p===36){const osc=context.createOscillator(),gain=context.createGain();osc.type="sine";osc.frequency.setValueAtTime(105,at);osc.frequency.exponentialRampToValueAtTime(42,at+.13);gain.gain.setValueAtTime(Math.max(.001,.42*velocity),at);gain.gain.exponentialRampToValueAtTime(.001,at+.16);osc.connect(gain);gain.connect(context.destination);osc.start(at);osc.stop(at+.17)}
  else{const src=context.createBufferSource(),filter=context.createBiquadFilter(),gain=context.createGain();src.buffer=noise;filter.type="highpass";filter.frequency.value=n.p===42?6500:1250;gain.gain.setValueAtTime(Math.max(.001,(n.p===42?.10:.24)*velocity),at);gain.gain.exponentialRampToValueAtTime(.001,at+(n.p===42?.045:.14));src.connect(filter);filter.connect(gain);gain.connect(context.destination);src.start(at);src.stop(at+(n.p===42?.05:.15))}
 }
}
function wav(buffer){
 const frames=buffer.length,channels=2,bytes=2,size=frames*channels*bytes,ab=new ArrayBuffer(44+size),v=new DataView(ab);
 const str=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))};
 str(0,"RIFF");v.setUint32(4,36+size,true);str(8,"WAVE");str(12,"fmt ");v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,2,true);v.setUint32(24,buffer.sampleRate,true);v.setUint32(28,buffer.sampleRate*4,true);v.setUint16(32,4,true);v.setUint16(34,16,true);str(36,"data");v.setUint32(40,size,true);
 const l=buffer.getChannelData(0),r=buffer.numberOfChannels>1?buffer.getChannelData(1):l;let p=44;
 for(let i=0;i<frames;i++){for(const x0 of [l[i],r[i]]){const x=Math.max(-1,Math.min(1,x0));v.setInt16(p,x<0?x*32768:x*32767,true);p+=2}}
 return new Blob([ab],{type:"audio/wav"});
}
function midiFile(a){
 const enc=new TextEncoder(),vlq=n=>{let x=Math.max(0,Math.floor(n)),o=[x&127];while((x>>=7)>0)o.unshift((x&127)|128);return o};
 const u32=n=>[(n>>>24)&255,(n>>>16)&255,(n>>>8)&255,n&255],chunk=(tag,d)=>[...enc.encode(tag),...u32(d.length),...d],tempo=Math.round(60000000/a.bpm),ppq=480;
 const tracks=a.tracks.map((t,i)=>{let ev=[];const add=(tick,data)=>ev.push({tick,data});const nm=enc.encode(t.name);add(0,[255,3,...vlq(nm.length),...nm]);if(i===0)add(0,[255,81,3,(tempo>>16)&255,(tempo>>8)&255,tempo&255]);const ch=i===4?9:i,program=[0,25,48,33][i];if(i!==4)add(0,[192|ch,program]);for(const n of t.notes){const on=Math.round(n.s/(60/a.bpm)*ppq),off=Math.round((n.s+n.d)/(60/a.bpm)*ppq);add(on,[144|ch,n.p,n.v]);add(Math.max(on+1,off),[128|ch,n.p,0])}ev.sort((x,y)=>x.tick-y.tick);let last=0,d=[];for(const x of ev){d.push(...vlq(x.tick-last),...x.data);last=x.tick}d.push(0,255,47,0);return chunk("MTrk",d)});
 return new Blob([new Uint8Array([...chunk("MThd",[0,1,0,tracks.length,1,224]),...tracks.flat()])],{type:"audio/midi"});
}
function link(box,label,blob,name){const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;a.textContent="Descargar "+label;a.style.cssText="display:block;margin:9px 0;color:#9fc0ff;font-weight:700";box.appendChild(a)}
async function mp3(buffer){
 const mod=await import("https://esm.sh/lamejs@1.2.1"),L=mod.default||mod,E=mod.Mp3Encoder||L.Mp3Encoder;if(!E)throw Error("Codificador MP3 no disponible");
 const enc=new E(2,buffer.sampleRate,320),l=buffer.getChannelData(0),r=buffer.getChannelData(1),parts=[];
 for(let i=0;i<buffer.length;i+=1152){const n=Math.min(1152,buffer.length-i),a=new Int16Array(n),b=new Int16Array(n);for(let j=0;j<n;j++){a[j]=Math.max(-32768,Math.min(32767,l[i+j]*32767));b[j]=Math.max(-32768,Math.min(32767,r[i+j]*32767))}const x=enc.encodeBuffer(a,b);if(x.length)parts.push(x)}
 const tail=enc.flush();if(tail.length)parts.push(tail);return new Blob(parts,{type:"audio/mpeg"});
}
$m("processLocalMusic")?.addEventListener("click",async()=>{
 const btn=$m("processLocalMusic"),status=$m("localMusicStatus"),out=$m("localMusicDownloads"),preview=$m("localMusicPreview"),file=$m("musicFile")?.files?.[0];
 btn.disabled=true;out.replaceChildren();preview.replaceChildren();
 try{
  if(!file)throw Error("Selecciona primero tu archivo de audio.");
  if(file.size>130*1024*1024)throw Error("El archivo supera el límite local de 130 MB.");
  status.textContent="Leyendo el audio en este dispositivo…";
  const decoder=new AudioContext({sampleRate:SR});let original;try{original=await decoder.decodeAudioData(await file.arrayBuffer())}finally{await decoder.close()}
  if(original.duration<10||original.duration>600)throw Error("La duración debe estar entre 10 segundos y 10 minutos.");
  const a=arrange(original.duration),{Soundfont,renderOffline}=await import("https://esm.sh/smplr@1.3.0");
  status.textContent="Cargando muestras de los cinco instrumentos…";
  const backingResult=await renderOffline(async context=>{
   const loaded=[];
   for(const t of a.tracks.slice(0,4)){
    if(t.gain<=0)continue;
    status.textContent="Cargando instrumentos: "+t.name;
    const notes=[...new Set(t.notes.map(n=>n.p))];
    const inst=Soundfont(context,{instrument:t.id,kit:"FluidR3_GM",volume:Math.round(t.gain*127),notesToLoad:{notes}});
    await inst.ready;loaded.push({t,inst});
   }
   for(const x of loaded)for(const n of x.t.notes)x.inst.start({note:n.p,time:n.s,duration:n.d,velocity:n.v});
   renderPercussion(context,a.tracks[4]);

  },{duration:original.duration,sampleRate:SR,channels:2});
  status.textContent="Renderizando instrumentos y batería… no cierres esta pestaña."
  const backing=backingResult.audioBuffer,mix=new OfflineAudioContext(2,Math.ceil(original.duration*SR),SR),src=mix.createBufferSource(),bed=mix.createBufferSource();
  src.buffer=original;bed.buffer=backing;const hp=mix.createBiquadFilter();hp.type="highpass";hp.frequency.value=55;
  const vg=mix.createGain();vg.gain.value=Number($m("studioOriginalGain")?.value??92)/100;const bg=mix.createGain();bg.gain.value=Number($m("studioMasterGain")?.value??62)/100;
  const comp=mix.createDynamicsCompressor();comp.threshold.value=-15;comp.knee.value=18;comp.ratio.value=2.2;comp.attack.value=.008;comp.release.value=.24;
  const low=mix.createBiquadFilter();low.type="lowshelf";low.frequency.value=160;low.gain.value=Number($m("studioLowEQ")?.value||0);
  const mid=mix.createBiquadFilter();mid.type="peaking";mid.frequency.value=1200;mid.Q.value=.85;mid.gain.value=Number($m("studioMidEQ")?.value||0);
  const high=mix.createBiquadFilter();high.type="highshelf";high.frequency.value=7200;high.gain.value=Number($m("studioHighEQ")?.value||0);
  const impulseLength=Math.floor(SR*2.1),impulse=mix.createBuffer(2,impulseLength,SR);
  for(let ch=0;ch<2;ch++){const data=impulse.getChannelData(ch);for(let i=0;i<impulseLength;i++){const decay=Math.pow(1-i/impulseLength,2.7);data[i]=(Math.random()*2-1)*decay}}
  const convolver=mix.createConvolver();convolver.buffer=impulse;const send=mix.createGain();send.gain.value=(Number($m("studioReverb")?.value??18)/100)*.42;
  const returnGain=mix.createGain();returnGain.gain.value=.72;
  src.connect(hp);hp.connect(vg);vg.connect(comp);bed.connect(bg);bg.connect(comp);bg.connect(send);send.connect(convolver);convolver.connect(returnGain);returnGain.connect(comp);
  comp.connect(low);low.connect(mid);mid.connect(high);high.connect(mix.destination);src.start(0);bed.start(0);
  status.textContent="Mezclando voz original e instrumentos…";
  const final=await mix.startRendering(),finalWav=wav(final),bedWav=wav(backing);
  link(out,"mezcla final WAV",finalWav,"nexora_mezcla_final_voz_original.wav");link(out,"acompañamiento instrumental WAV",bedWav,"nexora_acompanamiento.wav");link(out,"arreglo MIDI de cinco pistas",midiFile(a),"nexora_arreglo_5_pistas.mid");
  try{status.textContent="Codificando MP3 320 kbps…";link(out,"mezcla final MP3 320 kbps",await mp3(final),"nexora_mezcla_final_320kbps.mp3")}catch(e){status.textContent="WAV y MIDI listos; MP3 no disponible en este navegador: "+e.message}
  const credits="NEXORA · Créditos y licencias de audio\\n\\nMuestras instrumentales: FluidR3_GM pre-rendered soundfont samples, Benjamin Gleitzman, generadas a partir de FluidR3_GM.sf2. Licencia Creative Commons Attribution 3.0 (CC BY 3.0). Uso comercial permitido con atribución. Este proyecto adapta las muestras al programar un arreglo MIDI y mezclarlas con la grabación original.\\nFuente: https://github.com/gleitz/midi-js-soundfonts\\nLicencia: https://creativecommons.org/licenses/by/3.0/\\n\\nLibrería de reproducción: smplr 1.3.0, licencia MIT.\\nCódigo del motor local: Nexora.\\n\\nLa grabación original pertenece a quien ostente sus derechos. Esta atribución no concede derechos sobre la grabación de entrada.";
  link(out,"créditos y licencias",new Blob([credits],{type:"text/plain;charset=utf-8"}),"nexora_creditos_audio.txt");
  const audio=document.createElement("audio");audio.controls=true;audio.src=URL.createObjectURL(finalWav);audio.style.width="100%";preview.appendChild(audio);
  const note=document.createElement("p");note.className="muted";note.textContent="La mezcla conserva la grabación original completa (voz y guitarra juntas); no es una voz aislada. Progresión: "+($m("studioProgression")?.value||"Bm-G-D-A")+" · Tempo: "+a.bpm+" BPM. Todo el proceso se ejecuta en este navegador.";preview.appendChild(note);
  status.textContent="Proceso terminado. Descarga y escucha los archivos antes de dar la mezcla por final.";
 }catch(e){status.textContent="No se pudo completar: "+(e.message||String(e))}
 finally{btn.disabled=false}
});

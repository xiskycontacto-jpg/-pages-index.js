const $v = id => document.getElementById(id);
const state = { busy: false, previewUrl: null, downloadUrl: null };
const status = message => { const node = $v("videoStatus"); if (node) node.textContent = message; };
function drawFrame(ctx, width, height, time, duration, plan) {
  const progress = Math.max(0, Math.min(1, time / duration));
  const palettes = {
    cinematic: ["#050817", "#17244b", "#d9b8ff"],
    romantic: ["#100b20", "#48244d", "#ffd5dc"],
    dreamy: ["#07172a", "#234b68", "#c5e7ff"],
    dramatic: ["#100b17", "#38203f", "#ffcb91"]
  };
  const colors = palettes[plan.mood] || palettes.cinematic;
  const gradient = ctx.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, colors[0]); gradient.addColorStop(0.58, colors[1]); gradient.addColorStop(1, "#03050d");
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, width, height);
  const seed = i => { const x = Math.sin(i * 127.1 + 31.7) * 43758.5453; return x - Math.floor(x); };
  for (let i = 0; i < 95; i++) {
    const x = seed(i + 1) * width, y = seed(i + 151) * height * 0.73;
    const pulse = 0.35 + 0.65 * Math.abs(Math.sin(time * (0.5 + seed(i + 300)) + i));
    ctx.globalAlpha = pulse * 0.75; ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x, y, 1 + seed(i + 600) * 2.2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  const moonX = width * (0.5 + Math.sin(progress * Math.PI * 1.2) * 0.08);
  const moonY = height * (0.31 - Math.sin(progress * Math.PI) * 0.035);
  const moonR = width * 0.145;
  const glow = ctx.createRadialGradient(moonX, moonY, moonR * 0.5, moonX, moonY, moonR * 2.8);
  glow.addColorStop(0, colors[2] + "88"); glow.addColorStop(1, colors[2] + "00");
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(moonX, moonY, moonR * 2.8, 0, Math.PI * 2); ctx.fill();
  const moon = ctx.createRadialGradient(moonX - moonR * 0.35, moonY - moonR * 0.4, moonR * 0.08, moonX, moonY, moonR);
  moon.addColorStop(0, "#fffef5"); moon.addColorStop(0.7, "#e5dff2"); moon.addColorStop(1, "#a9a7c7");
  ctx.fillStyle = moon; ctx.beginPath(); ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 0.14;
  for (let i = 0; i < 5; i++) {
    const y = height * (0.67 + i * 0.045) + Math.sin(time * 0.7 + i) * 8;
    ctx.fillStyle = colors[2]; ctx.beginPath();
    ctx.ellipse(width * 0.5, y, width * (0.2 + i * 0.055), 3 + i, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  const sceneIndex = plan.scenes.reduce((n, scene, i) => time >= scene.at ? i : n, 0);
  const scene = plan.scenes[sceneIndex] || plan.scenes[0];
  const fadeIn = Math.min(1, Math.max(0, (time - scene.at) / 1.1));
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.shadowColor = "#000"; ctx.shadowBlur = 22;
  ctx.globalAlpha = 0.75;
  ctx.fillStyle = "#fff"; ctx.font = "600 24px system-ui, sans-serif";
  ctx.fillText(String(scene.overlay || plan.artist || "").toUpperCase(), width / 2, height * 0.72, width * 0.84);
  ctx.globalAlpha = fadeIn;
  ctx.font = "800 58px system-ui, sans-serif";
  wrapText(ctx, String(scene.caption || plan.title), width / 2, height * 0.79, width * 0.82, 72);
  ctx.globalAlpha = 0.72;
  ctx.font = "500 21px system-ui, sans-serif";
  ctx.fillText("NEXORA · VISUAL MUSIC", width / 2, height * 0.94);
  ctx.shadowBlur = 0; ctx.globalAlpha = 1;
}
function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(/\s+/); let line = "", lines = [];
  for (const word of words) {
    const test = line ? line + " " + word : word;
    if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = word; } else line = test;
  }
  if (line) lines.push(line);
  const visible = lines.slice(0, 3), start = y - ((visible.length - 1) * lineHeight) / 2;
  visible.forEach((value, i) => ctx.fillText(value, x, start + i * lineHeight, maxWidth));
}
async function requestPlan(title, artist, mood, duration, lyrics) {
  const response = await fetch("/api/video", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "storyboard", title, artist, mood, duration, lyrics }) });
  const data = await response.json();
  if (!response.ok || !data.ok) throw new Error(data.error || "No se pudo preparar el storyboard.");
  return data;
}
function setDownload(blob, filename) {
  if (state.previewUrl) URL.revokeObjectURL(state.previewUrl);
  if (state.downloadUrl) URL.revokeObjectURL(state.downloadUrl);
  state.previewUrl = URL.createObjectURL(blob); state.downloadUrl = state.previewUrl;
  const preview = $v("videoPreview"); preview.replaceChildren();
  const video = document.createElement("video"); video.controls = true; video.playsInline = true; video.src = state.previewUrl; video.style.width = "100%"; video.style.maxWidth = "340px"; video.style.borderRadius = "14px";
  preview.appendChild(video);
  const link = document.createElement("a"); link.href = state.downloadUrl; link.download = filename; link.textContent = "Descargar Reel MP4"; link.style.cssText = "display:inline-block;margin:12px 0;color:#9fc0ff;font-weight:800";
  $v("videoDownloads").replaceChildren(link);
}
async function loadFfmpeg() {
  const { FFmpeg } = await import("https://cdn.jsdelivr.net/npm/@ffmpeg/ffmpeg@0.12.15/dist/esm/index.js");
  const { fetchFile, toBlobURL } = await import("https://cdn.jsdelivr.net/npm/@ffmpeg/util@0.12.2/dist/esm/index.js");
  const ffmpeg = new FFmpeg();
  ffmpeg.on("log", ({ message }) => { if (message) status("Codificando MP4: " + message.slice(-110)); });
  const base = "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd";
  await ffmpeg.load({
    coreURL: await toBlobURL(base + "/ffmpeg-core.js", "text/javascript"),
    wasmURL: await toBlobURL(base + "/ffmpeg-core.wasm", "application/wasm")
  });
  return { ffmpeg, fetchFile };
}
async function render() {
  if (state.busy) return;
  const file = $v("videoAudio")?.files?.[0];
  if (!file) { status("Selecciona el archivo de audio de la canción. No necesitas grabar ni aportar un vídeo."); return; }
  if (file.size > 130 * 1024 * 1024) { status("El audio supera 130 MB. Usa un MP3 o WAV más ligero."); return; }
  const title = $v("videoTitle").value.trim();
  const artist = $v("videoArtist").value.trim();
  const mood = $v("videoMood").value;
  const duration = Number($v("videoDuration").value);
  const start = Math.max(0, Number($v("videoStart").value || 0));
  const lyrics = $v("videoLyrics").value;
  const button = $v("createVideo");
  state.busy = true; button.disabled = true; $v("videoDownloads").replaceChildren(); $v("videoPreview").replaceChildren();
  let audioContext, audioElement, recorder, mediaStream, raf;
  try {
    status("1/5 · Nexora está diseñando las escenas…");
    const planned = await requestPlan(title, artist, mood, duration, lyrics);
    const audioUrl = URL.createObjectURL(file);
    audioElement = new Audio(); audioElement.src = audioUrl; audioElement.preload = "auto";
    await new Promise((resolve, reject) => { audioElement.onloadedmetadata = resolve; audioElement.onerror = () => reject(new Error("No se pudo leer el audio.")); });
    if (start >= audioElement.duration) throw new Error("El punto de inicio está después del final de la canción.");
    const actualDuration = Math.min(duration, audioElement.duration - start);
    if (actualDuration < 5) throw new Error("El fragmento disponible es demasiado corto.");
    const canvas = $v("videoCanvas"), ctx = canvas.getContext("2d", { alpha: false });
    mediaStream = canvas.captureStream(30);
    audioContext = new AudioContext();
    const source = audioContext.createMediaElementSource(audioElement);
    const destination = audioContext.createMediaStreamDestination();
    source.connect(destination); source.connect(audioContext.destination);
    destination.stream.getAudioTracks().forEach(track => mediaStream.addTrack(track));
    const mime = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"].find(type => MediaRecorder.isTypeSupported(type));
    if (!mime) throw new Error("Este navegador no permite grabar vídeo WebM.");
    const chunks = [];
    recorder = new MediaRecorder(mediaStream, { mimeType: mime, videoBitsPerSecond: 5000000, audioBitsPerSecond: 192000 });
    recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
    const stopped = new Promise(resolve => { recorder.onstop = resolve; });
    const startedAt = performance.now();
    const frame = now => {
      const elapsed = Math.min(actualDuration, (now - startedAt) / 1000);
      drawFrame(ctx, canvas.width, canvas.height, elapsed, actualDuration, planned.plan);
      status("2/5 · Montando escenas y sincronizando audio… " + Math.floor(elapsed) + "/" + Math.ceil(actualDuration) + " s");
      if (elapsed < actualDuration && recorder.state === "recording") raf = requestAnimationFrame(frame);
      else if (recorder.state === "recording") recorder.stop();
    };
    status("2/5 · Preparando audio y animación…");
    audioElement.currentTime = start;
    await audioContext.resume();
    recorder.start(1000);
    raf = requestAnimationFrame(frame);
    await audioElement.play();
    await new Promise(resolve => setTimeout(resolve, actualDuration * 1000 + 300));
    if (recorder.state === "recording") recorder.stop();
    await stopped;
    cancelAnimationFrame(raf); audioElement.pause(); URL.revokeObjectURL(audioUrl);
    const webm = new Blob(chunks, { type: mime });
    if (!webm.size) throw new Error("El navegador no generó el vídeo temporal.");
    status("3/5 · Escenas montadas. Cargando codificador MP4 (primera vez puede tardar)…");
    const { ffmpeg, fetchFile } = await loadFfmpeg();
    status("4/5 · Convirtiendo a MP4 H.264/AAC. No cierres esta pestaña…");
    await ffmpeg.writeFile("nexora-input.webm", await fetchFile(webm));
    const code = await ffmpeg.exec(["-i", "nexora-input.webm", "-vf", "scale=720:1280:force_original_aspect_ratio=decrease,pad=720:1280:(ow-iw)/2:(oh-ih)/2,format=yuv420p", "-r", "30", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "24", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest", "nexora-reel.mp4"]);
    if (code !== 0) throw new Error("FFmpeg no pudo codificar el MP4.");
    const bytes = await ffmpeg.readFile("nexora-reel.mp4");
    const mp4 = new Blob([bytes], { type: "video/mp4" });
    if (mp4.size < 10000) throw new Error("El MP4 generado está vacío o incompleto.");
    setDownload(mp4, (title || "nexora-reel").toLowerCase().replace(/[^a-z0-9]+/g, "-") + ".mp4");
    status("5/5 · Reel MP4 exportado. Revisa el vídeo antes de enviarlo a aprobación.");
    try { await ffmpeg.deleteFile("nexora-input.webm"); await ffmpeg.deleteFile("nexora-reel.mp4"); ffmpeg.terminate(); } catch {}
  } catch (error) {
    status("No se pudo terminar el Reel: " + (error.message || String(error)));
  } finally {
    cancelAnimationFrame(raf);
    if (audioElement) { try { audioElement.pause(); } catch {} }
    if (recorder && recorder.state === "recording") { try { recorder.stop(); } catch {} }
    if (mediaStream) mediaStream.getTracks().forEach(track => { try { track.stop(); } catch {} });
    if (audioContext) { try { await audioContext.close(); } catch {} }
    state.busy = false; button.disabled = false;
  }
}
$v("createVideo")?.addEventListener("click", render);
$v("videoAudio")?.addEventListener("change", event => {
  const file = event.target.files?.[0];
  $v("videoFileInfo").textContent = file ? file.name + " · " + (file.size / 1048576).toFixed(1) + " MB" : "Ningún audio seleccionado.";
});
(async () => {
  try {
    const response = await fetch("/api/video");
    const data = await response.json();
    $v("videoEngineStatus").textContent = data.ok ? "Motor de vídeo · " + data.export.container.toUpperCase() + " " + data.export.aspect_ratio : "Motor de vídeo no disponible";
  } catch { $v("videoEngineStatus").textContent = "No se pudo consultar el motor de vídeo"; }
})();

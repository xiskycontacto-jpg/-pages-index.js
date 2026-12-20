const allowedDurations = new Set([15, 30, 45, 60]);
const moods = new Set(["cinematic", "romantic", "dreamy", "dramatic"]);
function json(res, status, body) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  return res.status(status).json(body);
}
export default async function handler(req, res) {
  if (req.method === "GET") {
    return json(res, 200, {
      ok: true,
      engine: "Nexora Video Studio",
      planning: "backend",
      rendering: "browser-local",
      server_render: false,
      export: { container: "mp4", video: "H.264", audio: "AAC", aspect_ratio: "9:16", resolution: "720x1280" },
      durations_seconds: [15, 30, 45, 60],
      requires: ["audio_file", "modern_browser", "network_for_ffmpeg_wasm_first_load"],
      costs: "No paid API or server rendering required. Browser downloads FFmpeg WebAssembly on first export."
    });
  }
  if (req.method !== "POST") return json(res, 405, { ok: false, error: "Método no permitido." });
  const body = req.body || {};
  if (body.action !== "storyboard") return json(res, 400, { ok: false, error: "Acción no válida." });
  const title = String(body.title || "").trim().slice(0, 90);
  const artist = String(body.artist || "").trim().slice(0, 90);
  const mood = String(body.mood || "cinematic");
  const duration = Number(body.duration || 30);
  const lyrics = String(body.lyrics || "").trim().slice(0, 2400);
  if (!title) return json(res, 400, { ok: false, error: "Falta el título de la canción." });
  if (!allowedDurations.has(duration)) return json(res, 400, { ok: false, error: "Duración no permitida." });
  if (!moods.has(mood)) return json(res, 400, { ok: false, error: "Estilo visual no permitido." });
  const lines = lyrics.split(/\r?\n/).map(x => x.trim()).filter(Boolean).slice(0, 12);
  const captions = lines.length ? lines : [title, artist || "Proyecto musical", "Una canción para mirar hacia dentro", title];
  const scenes = [
    { at: 0, visual: "starfield", overlay: artist || "PROYECTO MUSICAL", caption: captions[0] },
    { at: Math.round(duration * 0.22), visual: "moonrise", overlay: title.toUpperCase(), caption: captions[1 % captions.length] },
    { at: Math.round(duration * 0.48), visual: "moon-reflection", overlay: title, caption: captions[2 % captions.length] },
    { at: Math.round(duration * 0.74), visual: "lunar-glow", overlay: artist || "MÚSICA ORIGINAL", caption: captions[3 % captions.length] }
  ];
  return json(res, 200, {
    ok: true,
    plan: { title, artist, mood, duration, aspect_ratio: "9:16", resolution: "720x1280", scenes },
    render: { engine: "Canvas + MediaRecorder + FFmpeg WebAssembly", output: "MP4 H.264/AAC", local_only: true },
    notes: ["Las escenas son animación gráfica original generada por Nexora; no son metraje real ni vídeo generativo fotorrealista.", "Los subtítulos se muestran por bloques temporales, no por alineación fonética automática.", "El archivo de audio permanece en el dispositivo."]
  });
}

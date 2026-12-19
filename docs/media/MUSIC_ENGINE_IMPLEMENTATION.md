# Nexora Music Engine — estado e integración

## Código disponible
- API `/api/music`: creación y consulta de trabajos asíncronos; requiere Neon y worker configurados.
- Carga privada: `/api/music-upload`, Vercel Blob privado y clave de carga.
- Worker `src/worker/audio`: ingesta, validación, conversión, separación Demucs, arreglo MIDI de cinco pistas, render FluidSynth con guitarra acústica sampleada, mezcla vocal y exportación WAV/MP3.
- Conserva el original y entrega stems/MIDI cuando están disponibles.

## Etapas y límites reales
1. Ingesta/validación/conversión: implementada en worker; falta despliegue y prueba real.
2. Separación: Demucs `htdemucs`; el error de descarga/modelo no cancela el resto del trabajo. Falta validar la calidad con pesos descargados.
3. Arreglo: MIDI determinista con piano, guitarra acústica de acero, cuerdas, bajo y batería suave. La progresión de prueba es Bm–G–D–A a 72 BPM, ambos provisionales para esta canción.
4. Instrumentos audibles: FluidSynth renderiza MIDI usando FluidR3Mono_GM.sf3 (SoundFont muestreado MIT) incluido en la imagen Docker. El contenedor conserva el aviso de licencia en la entrega. Son instrumentos sampleados General MIDI, no músicos grabados ni instrumentos virtuales premium.
5. Mezcla: cuando Demucs entrega el stem vocals y FluidSynth renderiza el acompañamiento, el worker mezcla la voz original aislada con el arreglo. Si falta el stem vocal, solo crea una previsualización claramente identificada; no la presenta como mezcla vocal final.
6. Premaster: filtro pasa-altos, compresión moderada y loudness target -14 LUFS / -1 dBTP mediante FFmpeg. Es un premaster automático, no masterización profesional validada por escucha.
7. Entrega: original WAV, stems, arreglo MIDI, WAV master y MP3 320 kbps codificado desde el master cuando los pasos correspondientes hayan terminado.

## Variables requeridas
- `POSTGRES_URL` o `DATABASE_URL` para Neon.
- `NEXORA_UPLOAD_PASSWORD` para carga/descarga.
- `AUDIO_WORKER_URL` y `AUDIO_WORKER_TOKEN` para comunicación Nexora-worker.
- Credenciales de Vercel Blob privado.
- Opcional `NEXORA_SOUNDFONT_PATH`; por defecto se busca FluidR3Mono_GM.sf3 en la ruta Debian.

No guardar secretos en Git ni compartirlos en el chat.

## Licencias
El SoundFont FluidR3Mono_GM.sf3 del paquete Debian `fluidr3mono-gm-soundfont` se distribuye bajo MIT. Se adjunta el aviso de copyright del paquete a las entregas. Ver también `docs/media/OPEN_SOURCE_AUDIO_TECH_RESEARCH.md`. Revisar por separado las licencias de código, pesos Demucs, SoundFonts, samples, datasets y codecs.

## Bloqueos de activación
El worker no está desplegado en un host persistente y Neon no se ha confirmado conectado al proyecto. El código en GitHub no significa que el panel ya pueda ejecutar la producción. El Dockerfile incluye una prueba de humo para compilar, crear MIDI y renderizar WAV, pero no se ha confirmado una construcción ejecutada. Demucs necesita descargar sus pesos en el entorno de ejecución.

## Primera prueba local (19-12-2026)
El generador MIDI produjo y reabrió un arreglo de 4:29.9 con cuatro pistas. La prueba local de Demucs no pudo descargar pesos por falta de conectividad. El nuevo código prepara FluidSynth + FluidR3Mono, mezcla de stem vocal y exportación WAV/MP3; queda pendiente la prueba real en contenedor. Ver `MUSIC_ENGINE_TEST_REPORT_2026-12-19.md`.

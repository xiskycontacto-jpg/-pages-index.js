# Nexora Music Engine — estado e integración

## Código disponible
- API `/api/music`: creación y consulta de trabajos asíncronos, requiere Neon y worker configurados.
- Carga privada: `/api/music-upload`, Blob privado y clave de carga.
- Worker `src/worker/audio`: ingesta, validación, conversión, separación Demucs, arreglo MIDI por pistas, render opcional FluidSynth, mezcla preliminar de voz + arreglo y normalización de sonoridad.
- Original, stems y archivos MIDI/WAV se conservan como entregables separados.

## Etapas y límites reales
1. Ingesta/validación/conversión: implementada en worker; pendiente despliegue y prueba real.
2. Separación de stems: Demucs implementado; pendiente despliegue y validación de calidad.
3. Arreglo: generador MIDI determinista con piano, cuerdas, bajo y batería suave; plantilla de balada y progresión configurable. No es generación musical neuronal.
4. Síntesis: FluidSynth opcional. Requiere SoundFont configurado y autorizado; no se incluye banco de sonidos.
5. Mezcla: solo maqueta preliminar si se renderiza el SoundFont y existe stem vocal; conserva original. No es mezcla comercial final.
6. Masterización: normalización de sonoridad de referencia únicamente; no declarar mastering profesional.
7. Entrega: WAV y MIDI a través del worker una vez desplegado.

## Variables requeridas
- `POSTGRES_URL` o `DATABASE_URL` para Neon.
- `NEXORA_UPLOAD_PASSWORD` para carga/descarga.
- `AUDIO_WORKER_URL` y `AUDIO_WORKER_TOKEN` para comunicación Nexora-worker.
- Credenciales de Vercel Blob privado.
- Opcional `NEXORA_SOUNDFONT_PATH` en el contenedor worker, apuntando a un SoundFont cuyo uso comercial esté autorizado.

No guardar secretos en Git ni compartirlos en el chat.

## Investigación y licencias
Ver `docs/media/OPEN_SOURCE_AUDIO_TECH_RESEARCH.md`. Política: revisar por separado licencias de código, pesos, SoundFonts, samples, datasets y FFmpeg codecs. No integrar MusicGen weights CC-BY-NC, ni dependencias AGPL/GPL al runtime SaaS sin revisión legal.

## Bloqueo de activación
El worker no está desplegado y Neon no se ha confirmado conectado al proyecto. El código puede estar en GitHub sin que la función esté operativa en la web. No se han ejecutado pruebas end-to-end ni se ha procesado una canción con este worker todavía.

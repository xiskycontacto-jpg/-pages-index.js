# Prueba inicial del motor musical — 19-12-2026

## Archivo de entrada
- Fuente: `maqueta_audio_original.wav` (extraída de la grabación original compartida).
- Duración: 269.421 s (4:29.4).
- Formato: PCM 24-bit, 48 kHz, estéreo.
- El original se conserva intacto.

## Análisis exploratorio local
- Estimación de tempo por onset: 143.55 BPM. Para esta balada se probó provisionalmente el pulso half-time de 72 BPM; no es una detección musical validada.
- Perfil cromático: B minor y B major obtuvieron puntuaciones muy próximas. Se utilizó B minor solo como hipótesis de arreglo, no como tonalidad confirmada.
- Progresión experimental: Bm – G – D – A.

## Resultado de la prueba MIDI local
- Generado y reabierto correctamente con pretty_midi.
- Duración MIDI: 269.867 s, aproximadamente la duración de la grabación.
- Pistas de la prueba inicial: Piano (324 notas), Strings (123), Warm Bass (81), Soft Drums (972). La siguiente versión del motor añade una quinta pista de guitarra acústica sampleada; aún no se ha ejecutado la prueba de render del contenedor.
- MIDI: `arreglo_prueba_Bm_G_D_A.mid`.
- El nombre General MIDI del bajo se corrigió a `Electric Bass (finger)`.

## Cambios de motor registrados en GitHub
- El worker ahora intenta localizar FluidR3Mono_GM.sf3 automáticamente o usa `NEXORA_SOUNDFONT_PATH`.
- El Dockerfile instala FluidSynth y el paquete Debian `fluidr3mono-gm-soundfont`, cuyo banco Fluid R3 Mono se distribuye bajo MIT. El aviso de copyright del paquete se adjunta a la entrega cuando está disponible.
- El build de Docker incluye una prueba de humo que compila Python, genera MIDI y exige renderizar un WAV con FluidSynth.
- El worker conserva el original, continúa si Demucs falla, intenta generar cinco pistas muestreadas (piano, guitarra acústica, cuerdas, bajo y batería) y mezcla el stem vocal separado cuando existe.
- La salida prevista incluye WAV master, MP3 320 kbps codificado desde el master, MIDI, original y stems. La ruta de descarga de Nexora admite WAV, MIDI, MP3 y aviso de licencia.

## Límites que siguen pendientes de verificación
- No se ha construido aquí la imagen Docker ni ejecutado el worker en un host persistente; la prueba de humo está añadida al Dockerfile, pero no se declara pasada.
- Demucs no pudo descargar sus pesos en la prueba local por falta de conectividad; no hay stems reales generados en esa prueba.
- No se ha comprobado todavía el render FluidSynth en el contenedor final ni la calidad auditiva de la mezcla con la voz del usuario.
- La cadena actual es un premaster técnico con compresión y loudness objetivo; no equivale a una masterización profesional revisada por oído.
- El worker requiere un servicio de contenedor persistente con almacenamiento y variables seguras. Vercel serverless por sí solo no sustituye ese worker.

## Artefactos de la prueba inicial
- `partitura_guia_arreglo_prueba.pdf`: guía armónica por compases, pistas y advertencias; no es transcripción nota-por-nota de la voz.
- `arreglo_prueba_Bm_G_D_A.mid`: cuatro pistas MIDI editables.

## Conclusión
La prueba inicial confirma el generador MIDI multipista local. Los cambios de código preparan el render con instrumentos muestreados y la entrega vocal, pero todavía no confirman una producción final reproducible de extremo a extremo. No se ha contratado ningún servicio de pago.

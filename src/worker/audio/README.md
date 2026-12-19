# Nexora Audio Worker

Servicio asíncrono para preparación, separación de pistas y generación de arreglos MIDI.

## Funciones implementadas en el worker
- Descarga autenticada desde el endpoint privado de Nexora; validación con FFprobe y conversión WAV con FFmpeg.
- Separación de stems con Demucs `htdemucs` (voz, batería, bajo y acompañamiento).
- Generación de un arreglo MIDI editable con pistas separadas de piano, cuerdas, bajo y batería suave.
- Render opcional del MIDI a WAV mediante FluidSynth cuando se configura un SoundFont con licencia adecuada.
- Cuando hay render y stem vocal, crea una mezcla preliminar de voz + arreglo; conserva el original y los stems.
- Genera una referencia con normalización de sonoridad. No equivale a masterización comercial certificada.
- Registra trabajos en SQLite y entrega WAV/MIDI a través de rutas autenticadas.

## Variables
- `AUDIO_WORKER_TOKEN`: secreto compartido con Nexora.
- `WORKER_PUBLIC_URL`: URL HTTPS pública del worker.
- `DATA_DIR`: volumen persistente (por defecto `/data`).
- `NEXORA_SOUNDFONT_PATH`: ruta a un SoundFont SF2/SF3 que Nexora tenga derecho a usar. No se incluye ningún banco de sonidos por defecto.

## Límites importantes
- El arreglo actual es algorítmico y basado en progresiones de acordes; no es una interpretación humana ni un modelo generativo avanzado. La progresión por defecto es una plantilla de balada emotiva y puede enviarse como `chord_progression`.
- El MIDI se puede entregar aunque no haya SoundFont; en ese caso no se genera pista instrumental WAV.
- La mezcla automática es una maqueta preliminar y usa el stem vocal separado por Demucs. La separación puede introducir artefactos; se conserva siempre la fuente original.
- La masterización actual solo normaliza sonoridad; no sustituye EQ, compresión multibanda, limitación true-peak ni control de calidad auditivo.
- Demucs en CPU puede tardar; para producción conviene GPU y almacenamiento persistente.
- No usar un filesystem efímero si se necesita conservar trabajos tras reinicios.

## Despliegue
Construir este Dockerfile en un servicio de contenedores con volumen persistente. Configurar las variables anteriores y comprobar `GET /health`. No introducir secretos en el navegador.

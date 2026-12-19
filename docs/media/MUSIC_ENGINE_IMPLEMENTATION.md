# Nexora Music Engine — Integración del motor externo

## Implementado en este repositorio
- `/api/music` expone capacidades y crea trabajos musicales asíncronos.
- Los metadatos de trabajos se guardan en Neon en `nexora_music_jobs`.
- El endpoint no simula procesamiento: si el worker no está configurado, responde 503 y explica el bloqueo.
- Music & Video Producer tiene instrucciones explícitas para no declarar etapas no ejecutadas.

## Variables de entorno
Configurar en Vercel (Production y Preview según corresponda):
- `POSTGRES_URL` (o `DATABASE_URL`): conexión Neon ya utilizada por Nexora.
- `AUDIO_WORKER_URL`: URL HTTPS del servicio de procesamiento propio.
- `AUDIO_WORKER_TOKEN`: secreto compartido para autenticar llamadas Nexora → worker.
- Opcionales: `AUDIO_SEPARATION_ENGINE`, `AUDIO_GENERATION_ENGINE`, `AUDIO_MASTERING_ENGINE` para identificar adaptadores conectados.

No reutilizar ni exponer secretos en el navegador. No guardar tokens en Git.

## Contrato del worker
Nexora envía `POST {AUDIO_WORKER_URL}/jobs` con Bearer token y JSON:
```json
{
  "job_id": "uuid",
  "input_url": "https://...",
  "style": "balada emotiva",
  "preserve_original_voice": true,
  "arrangement": ["piano", "cuerdas", "bajo", "batería suave", "coros"],
  "output_formats": ["wav", "mp3"],
  "instructions": "..."
}
```
El worker debe devolver JSON con al menos `job_id` y opcionalmente `stage`. Debe ejecutar de forma asíncrona y mantener un registro del trabajo. Para que Nexora pueda mostrar progreso y entrega, el worker debe exponer un endpoint de estado compatible que se integrará en la siguiente iteración.

## Etapas que debe ejecutar el worker
1. Ingesta y validación de audio.
2. Extracción de audio de vídeo, cuando aplique.
3. Separación de voz/instrumental/stems mediante un modelo autorizado.
4. Generación o incorporación de arreglos instrumentales y coros como pistas independientes.
5. Mezcla no destructiva, manteniendo el original.
6. Masterización con mediciones registradas.
7. Exportación y almacenamiento seguro de WAV/MP3/stems y entrega de enlaces.

## Bloqueos actuales / honestidad operativa
- La carga directa desde el navegador y el almacenamiento de objetos todavía no están implementados.
- No hay un worker de audio desplegado ni se han configurado sus credenciales en este commit.
- No se ha conectado ningún motor de separación, generación musical o masterización.
- Por tanto, la API solo puede informar capacidades o rechazar el inicio de trabajos hasta configurar el worker y una URL HTTPS de entrada.
- No introducir APIs de pago sin aprobación. Evaluar primero opciones open source/autohospedadas y sus necesidades reales de CPU/GPU, licencia y almacenamiento.

## Próxima implementación
1. Desplegar worker reproducible con FFmpeg + Demucs u otro separador open source validado.
2. Configurar almacenamiento de objetos privado (R2/S3 compatible), URLs firmadas de entrada/salida y limpieza de temporales.
3. Añadir carga directa en Nexora con límites de tamaño y validación MIME real.
4. Implementar callback autenticado o consulta de estado del worker para progreso y entrega.
5. Añadir pruebas end-to-end con audio de prueba y verificar preservación de la voz original.

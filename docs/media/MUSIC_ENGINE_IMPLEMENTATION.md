# Nexora Music Engine — estado e integración

## Arquitectura actual en GitHub
- La API `/api/music` guarda el estado del trabajo como JSON privado en Vercel Blob y publica el encargo en Vercel Queues.
- La carga privada usa `/api/music-upload`; no necesita Neon ni una tabla SQL.
- El contenedor `src/worker/audio` está preparado como Vercel Daemon que consume la cola `nexora-music-jobs` en la región `fra1`.
- El daemon descarga el audio desde Blob privado, ejecuta el procesamiento y vuelve a subir todos los resultados a Blob privado. El panel consulta el manifiesto JSON y descarga los archivos a través de una API autenticada.
- La configuración del daemon está pausada con `instances.fra1 = 0`. La API rechaza trabajos mientras `NEXORA_AUDIO_DAEMON_ENABLED` no sea `true`; así no se quedan encargos fingiendo que están procesándose ni se genera consumo por un worker encendido.
- La cuenta Vercel vinculada al repositorio es plan Hobby. Es un plan de uso personal/no comercial; Nexora es un proyecto empresarial, por lo que no se debe arrancar el daemon en Hobby aunque existan cuotas gratuitas. No se ha aprobado ni realizado una actualización a Pro.

## Etapas del motor
1. Ingesta y validación: conserva el original, valida duración/formato y convierte a WAV PCM.
2. Separación: Demucs `htdemucs`; si falla la descarga del modelo o la separación, el trabajo continúa con el original y el arreglo, pero no afirma que exista una voz aislada.
3. Arreglo: MIDI de cinco pistas: piano, guitarra acústica de acero, cuerdas, bajo y batería suave. La progresión Bm–G–D–A a 72 BPM es una hipótesis de prueba, no una tonalidad/tempo confirmados de la canción.
4. Instrumentos audibles: FluidSynth renderiza el MIDI usando FluidR3Mono_GM.sf3, un SoundFont muestreado con licencia MIT. Son instrumentos sampleados General MIDI, no grabaciones de músicos ni instrumentos premium.
5. Mezcla: solo cuando existe un stem vocal de Demucs y un WAV instrumental, mezcla la voz original aislada con el acompañamiento. Si falta la voz separada, crea una previsualización etiquetada, nunca una falsa mezcla vocal final.
6. Premaster: cadena automática de filtro, compresión y loudness objetivo -14 LUFS / -1 dBTP. Requiere revisión auditiva antes de llamarlo masterización profesional.
7. Entrega: original WAV, stems, MIDI, WAV master y MP3 320 kbps; todos los archivos de salida se guardan en Blob privado.

## Variables / conexiones
- `BLOB_READ_WRITE_TOKEN`: ya aparece en el proyecto Vercel según la última inspección de nombres de variables. No se ha leído ni mostrado su valor.
- `NEXORA_UPLOAD_PASSWORD`: falta configurarla; el usuario debe elegir una clave privada para autorizar carga y descarga.
- Vercel Queues y Blob usan autenticación OIDC/token gestionada por Vercel cuando el entorno está conectado.
- `NEXORA_AUDIO_DAEMON_ENABLED=true`: solo debe activarse cuando el plan/uso y el coste estén autorizados.
- `NEXORA_SOUNDFONT_PATH`: opcional; la imagen incluye FluidR3Mono_GM.sf3 en la ruta Debian.

No se requieren `POSTGRES_URL`, `AUDIO_WORKER_URL` ni `AUDIO_WORKER_TOKEN` en la arquitectura nueva. No guardar secretos en Git ni compartirlos en el chat.

## Licencias y costes
El SoundFont FluidR3Mono_GM.sf3 del paquete Debian `fluidr3mono-gm-soundfont` se distribuye bajo MIT; se copia el aviso de licencia a la entrega cuando está disponible. Ver `docs/media/OPEN_SOURCE_AUDIO_TECH_RESEARCH.md`.
Vercel Queues y Blob se usan desde el proyecto. Vercel Daemons está en beta y tiene cuotas/cargos según el plan. En Hobby hay cuotas limitadas y el uso comercial no debe darse por permitido; en Pro el uso de CPU/memoria puede generar consumo facturable. Por eso el daemon está a cero instancias y no se ha activado ni autorizado gasto.

## Verificación pendiente
- La prueba de Docker se ejecuta en GitHub Actions y debe completarse antes de declarar el render con SoundFont probado.
- El daemon no se ha iniciado porque está pausado a cero instancias.
- No se ha ejecutado Demucs con pesos descargados ni se ha escuchado una mezcla final de la voz del usuario.
- La cadena de master es automática y necesita evaluación auditiva.
- Falta configurar `NEXORA_UPLOAD_PASSWORD` y confirmar el plan/uso permitido de Vercel Daemons.

## Prueba inicial local (19-12-2026)
El generador MIDI produjo y reabrió un arreglo de aproximadamente 4:29.9. La prueba local de Demucs no pudo descargar pesos por falta de conectividad. Ver `MUSIC_ENGINE_TEST_REPORT_2026-12-19.md`.

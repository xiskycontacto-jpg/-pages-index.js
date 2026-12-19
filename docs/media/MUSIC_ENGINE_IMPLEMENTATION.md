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


## Vía de producción gratuita en navegador (19-12-2026)
Se añade `src/public/music-local.js` y se conecta desde `src/public/index.html`. El procesamiento se ejecuta en el navegador del usuario con Web Audio OfflineAudioContext; no llama a la API de música, no necesita Vercel Daemons, no necesita Blob ni contraseñas y no sube la grabación. Exporta mezcla WAV, acompañamiento WAV, MIDI y MP3 320 kbps si el navegador puede cargar lamejs.
- Sintetizador / samples: `smplr` 1.3.0 (MIT; motor de samples y render offline) y muestras pre-renderizadas FluidR3_GM de Benjamin Gleitzman, CC BY 3.0. El uso comercial está permitido con atribución; se incluye la atribución en el panel y el resultado. No se distribuye el sample pack dentro del repositorio.
- Cinco instrumentos sampleados: piano, guitarra acústica de acero, cuerdas, bajo y percusión suave (patch GM synth drum).
- Mezcla: conserva la grabación original completa y la combina con el acompañamiento; aplica filtro pasa-altos y compresión moderada. No es separación vocal ni masterización profesional.
- La armonía Bm–G–D–A a 72 BPM sigue siendo un arreglo experimental que debe escucharse y ajustarse a la canción.
- Restricciones: audio de 10 s a 10 min, archivo máximo 130 MB; el procesamiento requiere memoria del dispositivo y conviene usar un ordenador para WAV grandes. No cerrar la pestaña mientras renderiza.
- La exportación WAV es PCM estéreo 16-bit / 44.1 kHz. MP3 depende de que lamejs cargue correctamente desde CDN; si falla, el WAV sigue disponible.
- El motor es una primera versión local. Debe probarse con la grabación real en el navegador objetivo antes de declararlo validado.

La arquitectura de Vercel Queues/Daemons permanece apagada y no es necesaria para esta ruta local.


## Estudio de grabación Nexora — interfaz de trabajo (19-12-2026)
- El panel de Music & Video Producer se ha convertido en una primera estación de trabajo: grabación de micrófono mediante MediaRecorder, importación local, visualización de forma de onda, tempo ajustable, cuatro progresiones armónicas seleccionables, tres caracteres de arreglo y mesa de mezclas con mute/ganancia independiente para piano, guitarra, cuerdas, bajo y batería.
- Los controles de volumen de la maqueta original y del acompañamiento afectan al render final. El motor local sigue generando WAV estéreo, WAV de acompañamiento, MIDI multipista, y MP3 si el codificador del navegador carga correctamente.
- Archivos: `src/public/music-studio-ui.js` (captura de micrófono y forma de onda), `src/public/music-local.js` (arreglo/render), `src/public/index.html` (estación de trabajo).
- La batería se sintetiza en Web Audio (bombo, caja y charles) y no requiere cargar un patch de batería de SoundFont.
- Estado: código integrado en la rama principal y CI ampliado para revisar sintaxis y cableado. Falta validar grabación/render en navegador real y desplegar en un alojamiento autorizado para uso comercial. No se debe considerar aún un estudio de producción profesional validado.
- Límites actuales: no hay grabación multipista simultánea, edición no destructiva, separación de voz, corrección de afinación, automatización de volumen, plugins VST/AU ni masterización auditiva profesional. La grabación de micrófono requiere permiso y HTTPS.

- Actualización adicional: la mesa incorpora ecualización de graves/medios/agudos en la mezcla final y reverb algorítmica aplicada al acompañamiento. Son controles básicos de mezcla, no sustituyen una cadena de mastering ni la escucha crítica.


## Inteligencia musical local — análisis inicial (19-12-2026)
- Nuevo módulo `src/public/music-analysis.js`, cargado desde el panel, que analiza el archivo en el navegador sin subirlo ni consumir API de pago.
- Estima tempo mediante autocorrelación de la envolvente de energía, tonalidad candidata mediante perfiles cromáticos y acordes aproximados por bloques temporales mediante energía espectral.
- El resultado se presenta como orientación, no como detección certificada: una grabación doméstica con voz y guitarra mezcladas, rasgueos, cambios de afinación, síncopas o acordes complejos puede confundir el análisis. El usuario debe escuchar y validar antes de fijar el arreglo.
- La herramienta propone el tempo en el control del estudio. No modifica la voz ni altera el archivo original.
- CI actualizado para revisar la sintaxis del nuevo módulo y comprobar su conexión con la interfaz. La ejecución real con el WAV de 4:29 y el rendimiento en móvil siguen pendientes; la verificación de CI no demuestra calidad musical.

## Objetivo de producción y límites de calidad
El flujo de producto se diseña para conservar la toma vocal original como referencia intocable y producir versiones derivadas. Próximas capacidades necesarias antes de prometer una producción comercial de nivel profesional: separación de stems con pesos y licencias comerciales verificadas; detección de tempo/compás/tonalidad y acordes más robusta; edición multipista no destructiva; afinación solo opcional y siempre sin sustituir el timbre; arreglos adaptativos por secciones; automatización y paneo; procesamiento dinámico/EQ/reverb por pista; limitación true-peak, medición LUFS y escucha de control; exportación WAV/MP3 y stems.
No se debe afirmar que un render automático equivale a una mezcla/master aprobada por un ingeniero. Todo resultado debe poder compararse A/B con el original y revisarse antes de publicarse.


## Director artístico / cazatalentos A&R (19-12-2026)
- El agente Music & Video Producer queda definido también como director artístico, cazatalentos A&R y productor ejecutivo. Debe emitir opiniones propias y argumentadas, no halagos automáticos; respetar la intención del autor y señalar discrepancias con razones.
- Nuevo informe local: tempo estimado, tonalidad candidata, acordes aproximados por bloques, repetición armónica y tres rutas de producción condicionadas por el tempo. Incluye brief del artista: elementos que quiere conservar, dirección de referencia y letra/título/frase opcional.
- El informe se envía al agente LLM music-video mediante /api/run para obtener una segunda opinión A&R sobre los datos y la letra aportada. El LLM no recibe el archivo de audio en esta integración; el informe lo dice expresamente y no puede fingir haber escuchado la interpretación ni calificar con rigor el gancho melódico sin escuchar/transcribir la melodía.
- Marco de criterio: equilibrio entre familiaridad y diferenciación, repetición/memorabilidad, contraste y claridad del motivo. No se copia repertorio ni se promete éxito. El artista mantiene la decisión final y la voz original queda protegida.
- Referencias de investigación consultadas: Askin & Mauskapf, análisis de más de 26.000 canciones de Billboard sobre diferenciación óptima (INSEAD/Columbia, 2017); investigación sobre repetición lírica y fluidez de procesamiento (Journal of Consumer Psychology, 2015); análisis de tendencias de más de 500.000 canciones británicas (Royal Society Open Science, 2018). Estas asociaciones históricas informan preguntas y criterios, no una fórmula determinista.
- Pendiente para una opinión verdaderamente auditiva: pipeline de análisis de audio y voz/melodía con licencias comerciales verificadas, segmentación de secciones, detección de motivos y validación humana A/B. No desplegado en Nexora live todavía.

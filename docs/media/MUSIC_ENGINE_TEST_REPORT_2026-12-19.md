# Prueba inicial del motor musical — 19-12-2026

## Archivo de entrada
- Fuente: `maqueta_audio_original.wav`.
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
- La prueba inicial tenía cuatro pistas (Piano 324 notas, Strings 123, Warm Bass 81, Soft Drums 972). La versión de motor actual añade una quinta pista de guitarra acústica sampleada.
- MIDI: `arreglo_prueba_Bm_G_D_A.mid`.
- El nombre General MIDI del bajo se corrigió a `Electric Bass (finger)`.

## Cambios añadidos al motor
- FluidSynth + FluidR3Mono_GM.sf3 para renderizar piano, guitarra acústica, cuerdas, bajo y batería desde MIDI.
- Dockerfile con prueba de humo que compila el worker, genera MIDI de cinco pistas y exige un WAV renderizado.
- Worker preparado como daemon de Vercel Queues; el job y el estado se guardan en Vercel Blob privado. Se elimina la dependencia de Neon y de un endpoint HTTP de worker.
- Los archivos finales se suben a Blob privado; el panel los consulta y descarga con su clave.
- La configuración del daemon está a cero instancias y la API rechaza nuevos trabajos hasta que se autorice su activación.

## Límites que siguen pendientes
- La primera construcción Docker terminó correctamente en GitHub Actions (run 50482270492): instaló FFmpeg/FluidSynth/FluidR3Mono, generó el MIDI de cinco pistas y renderizó el WAV de humo. Después se reforzó el Dockerfile para importar el daemon y se añadieron los SDK Python Blob/Queues; esa última variante aún necesita otra ejecución CI.
- Demucs no pudo descargar sus pesos en la prueba local por falta de conectividad; no hay stems reales generados en esa prueba.
- No se ha comprobado el render FluidSynth en el contenedor final ni la calidad auditiva de la mezcla con la voz del usuario.
- El código mezcla la voz original aislada solo si Demucs entrega el stem vocals. Si no, entrega una previsualización claramente identificada, no una falsa mezcla final.
- La cadena actual es un premaster automático, no masterización profesional revisada por oído.
- El daemon no se ha arrancado. La cuenta vinculada es Hobby, restringida a uso personal/no comercial. Nexora es un producto empresarial, así que no lo activamos bajo ese plan. Pro cuesta 20 USD/mes y su crédito incluido puede cubrir parte del uso, pero supondría una suscripción; no se ha aprobado ni realizado ese cambio.
- Falta que el usuario establezca `NEXORA_UPLOAD_PASSWORD`.
- El proyecto Vercel solo muestra `BLOB_READ_WRITE_TOKEN` entre las variables comprobadas; no se ha creado ni leído ningún secreto nuevo.

## Artefactos de la prueba inicial
- `partitura_guia_arreglo_prueba.pdf`: guía armónica por compases y pistas; no es transcripción nota-por-nota de la voz.
- `arreglo_prueba_Bm_G_D_A.mid`: cuatro pistas MIDI de la prueba inicial.

## Conclusión
La prueba inicial confirma el generador MIDI multipista local. El código actual prepara una cadena completa con instrumentos sampleados, cola duradera, separación vocal, mezcla y exportación privada. Todavía no confirma una producción final reproducible de extremo a extremo. No se ha contratado ningún servicio de pago ni se ha activado el worker.


## Nueva ruta gratuita local en navegador (19-12-2026)
- Se creó `src/public/music-local.js` y se conectó al panel musical de `src/public/index.html`.
- El motor usa Web Audio OfflineAudioContext y `smplr` para renderizar piano, guitarra acústica, cuerdas, bajo y percusión sampleada.
- Combina el audio original completo (voz y guitarra aún mezcladas) con el acompañamiento. No requiere upload, Vercel Blob, Vercel Queues, Daemons, servidor de CPU ni plan de pago.
- Exportaciones previstas: mezcla WAV PCM estéreo 16-bit/44.1 kHz, acompañamiento WAV, MIDI y MP3 320 kbps si el codificador CDN funciona.
- Licencias: smplr MIT; samples FluidR3_GM CC BY 3.0 con atribución. No se usan los pesos Demucs, cuya autorización comercial no está clara.
- El procesamiento del navegador aún no se ha ejecutado sobre la canción real. La sintaxis del archivo debe pasar CI y luego necesita prueba funcional en Chrome de escritorio y Android.
- Límite de entrada: 130 MB, 10 s–10 min. Para la grabación WAV de unos 77.6 MB, se recomienda ordenador por memoria disponible.
- Esta es una mezcla de acompañamiento, no una separación vocal; no genera coros cantados ni puede limpiar por separado la guitarra original.


## CI del motor local
- GitHub Actions run 50483025209 finalizó correctamente: Node 22 comprobó la sintaxis de `music-local.js` y verificó que el panel HTML carga el módulo y expone el control de producción local.
- Se actualizó posteriormente el motor a `smplr` 1.3.0 y se añadió el fichero de atribución descargable; la comprobación CI de la migración a smplr también finalizó correctamente (run 50483147289): sintaxis JS y conexión HTML del módulo verificadas. Este CI es una prueba de sintaxis/enganche UI, no una prueba de audio real.

 
## Actualización del estudio de grabación (19-12-2026)
- La interfaz se amplió con grabación local de micrófono (MediaRecorder), importación de archivos, forma de onda, selección de tempo, cuatro progresiones, carácter de arreglo y controles individuales de mute/ganancia para cinco pistas.
- Se añadió control del nivel de la grabación original y del acompañamiento. La batería se sintetiza en Web Audio con bombo, caja y charles.
- Módulo nuevo: `src/public/music-studio-ui.js`. Motor: `src/public/music-local.js`. Panel: `src/public/index.html`.
- El CI ampliado debe comprobar sintaxis de ambos módulos y presencia de los controles del estudio. Una comprobación CI no sustituye la prueba funcional de audio.
- Pendiente: probar captura de micrófono y render de la grabación real en Chrome de escritorio y Android; comprobar permisos, memoria, CORS y MP3. No se ha desplegado esta versión ni se declara validada la calidad de producción.
- Aún no ofrece multipista de grabación, edición no destructiva, aislamiento vocal, afinación automática, plugins de estudio ni masterización profesional revisada por oído.

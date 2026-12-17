# Nexora — decisión técnica de voz en tiempo real (ADR provisional)

Fecha: 2026-12-17  
Base revisada: `ce27be6162a3f18ae07725ae827ed41bcfec8c1a`  
Rama aislada: `nexora/voice-architecture-evaluation-2026-12`

## Estado

- **APROBADO como dirección técnica de prototipo:** evaluar Pipecat con SmallWebRTC para la conversación web.
- **NO implementado:** no existe todavía un servidor Pipecat integrado con Nexora.
- **NO validado:** no se han ejecutado llamadas de voz reales ni pruebas de navegador.
- **Sin cambios en producción:** esta decisión se documenta en una rama aislada.

## Evidencia del código Nexora actual

1. `src/public/conversa.html` utiliza `SpeechRecognition` / `webkitSpeechRecognition` para dictado por turnos y `SpeechSynthesisUtterance` para leer respuestas.
2. Durante `sendMessage`, la interfaz deshabilita el botón del micrófono. La respuesta se solicita mediante `POST /api/conversa` y `stream: false`; después se reproduce el audio completo.
3. `src/api/conversa.js` usa el modelo gratuito fijado `meta/muse-ember-1.1:free`, exige coste reportado exactamente cero y no permite fallback de pago. La demo pública se mantiene desactivada si `NEXORA_PUBLIC_CONVERSA_ENABLED` no es `true`.
4. `src/public/access.html` también utiliza reconocimiento del navegador para rellenar el campo de misión. El audio del resultado se genera con la síntesis del navegador; no hay una sesión de audio bidireccional continua.
5. El panel privado confirma expresamente el posible consumo de IA antes de ejecutar una misión. Esa protección no debe eliminarse ni mezclarse con el botón de iniciar una sesión de voz.

## Decisión de arquitectura

### Primera opción: Pipecat + SmallWebRTC

- Pipecat será el orquestador del pipeline de voz del prototipo.
- SmallWebRTC será el transporte inicial de navegador a servidor para desarrollo y pruebas sin contratar un proveedor de salas.
- La interfaz web usará el cliente JavaScript de Pipecat/RTVI; no dependerá de las APIs propietarias de reconocimiento de voz del navegador.
- El runtime de audio será un proceso Python persistente separado. **No se ejecutará dentro de funciones serverless de Vercel**.
- Vercel seguirá siendo la capa de autenticación, sesiones, misiones, memoria y APIs de negocio.
- Un endpoint autenticado de Nexora emitirá credenciales efímeras de sesión. Nunca se expondrán claves de proveedor ni secretos de servidor al navegador.
- El pipeline conectará STT, gestión de turnos/VAD, LLM y TTS mediante adaptadores sustituibles. Se probarán primero opciones gratuitas o locales; ninguna dependencia de pago se activará.
- La conversación web funcionará en escritorio, tablet y móvil. La capacidad real dependerá del navegador, permisos de micrófono, altavoces y conectividad.
- WhatsApp/telefonía serán transportes adicionales en una fase posterior. No condicionarán la conversación web inicial.

### Por qué no LiveKit Agents como primera implementación

LiveKit tiene un sistema sólido de turn detection e interrupciones y un framework de pruebas integrado. Sin embargo, su despliegue autogestionado requiere servidor de medios, red/UDP, TLS y operación de workers; su propia guía recomienda como punto de partida 4 vCPU y 8 GB por servidor de agentes. LiveKit Cloud simplifica la operación, pero no se presupone gratuito.

LiveKit se mantiene como alternativa si Pipecat/SmallWebRTC no supera las pruebas de estabilidad, latencia, interrupción o compatibilidad.

## Límites de coste y seguridad

- No crear cuentas de pago, activar trials, añadir tarjetas, comprar créditos ni desplegar infraestructura facturable.
- No usar proveedores de STT/TTS/LLM de pago como fallback.
- No transmitir credenciales del proveedor al cliente.
- No enviar datos de pacientes ni información sanitaria a la demo.
- Mantener la conversación de voz separada de la ejecución de misiones. Hablar no autoriza ejecutar.
- Si no hay proveedor gratuito/local disponible, el sistema debe informar de la limitación y conservar el modo texto; nunca simular voz funcional.
- Medir coste real y consumo de CPU/memoria antes de cualquier despliegue.

## Pruebas de aceptación obligatorias

### Pipeline y turnos
1. Usuario habla y el STT produce una transcripción coherente.
2. El agente responde con audio y texto sincronizados.
3. El usuario interrumpe la respuesta; el audio del agente se detiene y el turno nuevo se procesa.
4. Una pausa natural no se interpreta prematuramente como fin de turno.
5. Ruido breve/carraspeo no provoca interrupciones falsas repetidas.
6. Audio finalizado y contexto conversacional no contienen texto que el usuario no llegó a escuchar.

### Fallos y recuperación
7. Permiso de micrófono denegado: explicación clara y modo texto disponible.
8. Micrófono ausente/desconectado: fallo visible y recuperable.
9. Pérdida de red durante la sesión: aviso, cierre limpio y opción de reconectar.
10. El servidor de voz no disponible: no se muestra estado «conectado» falso.
11. TTS/STT falla: no se declara respuesta hablada completada.
12. Botón de detener termina captura y reproducción de audio.

### Compatibilidad
13. Chrome/Edge escritorio, Safari macOS/iOS y Chrome Android, con pruebas específicas según disponibilidad.
14. Diseño adaptable a móvil, tablet y escritorio.
15. Selección de idioma castellano/catalán; no prometer acento o voz concreta hasta medir voces disponibles.

### Seguridad y negocio
16. Sin sesión autenticada no se puede emitir token de voz.
17. Token efímero, alcance mínimo y caducidad breve.
18. No aparecen API keys en HTML, JavaScript, logs ni respuestas HTTP.
19. Iniciar voz no ejecuta misiones ni consume llamadas LLM hasta que exista una acción conversacional autorizada.
20. Las misiones siguen exigiendo confirmación expresa de consumo y las acciones externas su autorización correspondiente.

## Secuencia de implementación

1. Crear un prototipo Pipecat aislado con SmallWebRTC y respuestas simuladas (sin llamadas LLM).
2. Automatizar las pruebas de conexión, audio, interrupción, parada y reconexión con navegador controlado.
3. Medir compatibilidad y recursos en un entorno gratuito/local.
4. Conectar adaptadores STT/TTS gratuitos o locales tras comprobar licencia comercial, calidad en español y rendimiento CPU.
5. Conectar el LLM gratuito solo después de comprobar cuota y coste cero; no hacer inferencias de diagnóstico.
6. Integrar autenticación efímera desde Nexora y realizar prueba end-to-end.
7. Revisar resultados, seguridad y costes antes de decidir cualquier despliegue.

## Referencias oficiales

- Pipecat transport selection: https://docs.pipecat.ai/client/concepts/choosing-a-transport
- Pipecat transports: https://docs.pipecat.ai/learn/transports
- Pipecat runner: https://reference-server.pipecat.ai/en/stable/api/pipecat.runner.run.html
- LiveKit turn detection/interruption: https://docs.livekit.io/agents/logic/turns/
- LiveKit self-hosted agent deployment: https://docs.livekit.io/agents/ops/deployment/


## Estado de ejecución actualizado — 2026-12-17

Esta sección actualiza las líneas de estado iniciales de este ADR. La rama experimental ya contiene un prototipo independiente de audio loopback con Pipecat + SmallWebRTC. No es una integración con Nexora en producción.

- **CI automatizada:** superada en commit `ad98077727742a0fa856ec9c64aa230e4db12045`, workflow [50080076686](https://github.com/xiskycontacto-jpg/-pages-index.js/actions/runs/50080076686).
- **Validado en CI:** instalación de dependencias, importación/compilación Python, arranque del runner, compilación web, Chromium con micrófono simulado, pista de audio de retorno y desconexión/reconexión.
- **No validado:** Android físico, redes móviles reales, latencia percibida, cancelación de eco ni voz conversacional con STT/LLM/TTS.
- **Sin despliegue:** no se ha creado ni desplegado ningún recurso cloud; producción sigue sin cambios.
- **Alojamiento:** Northflank Sandbox no se considera aprobado para SmallWebRTC porque el UDP público requiere un balanceador L4 separado y no se ha verificado que esté incluido sin coste. Oracle Always Free puede reclamar máquinas inactivas; Koyeb Free duerme tras inactividad. Daily es una alternativa de transporte WebRTC administrado con 10.000 minutos de participante gratuitos al mes, pero factura el exceso sin límite duro publicado, por lo que no se adopta bajo la restricción de gasto cero.
- **Decisión vigente:** conservar SmallWebRTC como prototipo aislado y no contratar, añadir tarjetas, activar trials ni crear recursos facturables. El siguiente bloqueo real es encontrar un entorno de prueba que permita media WebRTC accesible desde Android sin gasto ni falsa garantía de disponibilidad.


## Siguiente fase decidida — pipeline conversacional local (2026-12-17)

### Objetivo de esta fase

Pasar del transporte de audio probado a una conversación de voz de laboratorio, sin conectar todavía Nexora de producción ni consumir inferencia de terceros. La primera entrega será una conversación acotada y determinista para demostrar captura, transcripción, respuesta y síntesis; no se presentará como agente comercial ni como IA generativa.

### Componentes seleccionados para la prueba

1. **Transporte:** conservar Pipecat + SmallWebRTC del POC actual.
2. **STT:** Whisper local mediante `WhisperSTTService`, ejecutado en CPU y con idioma español. Empezar con un modelo multilingüe pequeño; medir precisión/latencia antes de aumentar tamaño. No usar la configuración por defecto English-only.
3. **VAD/turnos:** Silero VAD local, con pruebas específicas de pausa, fin de turno e interrupción.
4. **TTS:** Kokoro local mediante `KokoroTTSService`, idioma español y voz femenina `ef_dora` como primera candidata. Es una candidata técnica, no una voz aprobada por calidad hasta escucharla y medirla.
5. **Respuesta temporal:** procesador determinista de diálogo con respuestas de prueba y contexto mínimo. No simular un LLM ni etiquetar esta etapa como conversación inteligente.
6. **LLM real:** se conectará solo después de certificar el circuito STT→respuesta→TTS y volver a verificar una opción gratuita con cuota disponible y coste cero. OpenRouter no se dará por disponible por el mero hecho de que el modelo tenga sufijo `:free`.

### Motivo de selección

La documentación actual de Pipecat confirma Whisper local sin API key y con CPU, con soporte multilingüe; Kokoro local sin llamadas externas y con idioma español; y Silero VAD local para detección de voz y turnos. Kokoro documenta `ef_dora` como voz española femenina. Estas piezas permiten probar reconocimiento y síntesis sin GPU ni proveedor facturable. La latencia en CPU y la calidad real de la voz aún deben medirse en ejecución.

### Entregas y puertas de aceptación

- **Fase 1A — STT:** audio real del navegador llega al servidor y Whisper devuelve transcripción española visible; pruebas con frases de control, ruido, silencios y nombres propios.
- **Fase 1B — respuesta:** el diálogo determinista responde a una pequeña batería de preguntas y conserva el contexto de la sesión sin ejecutar misiones.
- **Fase 1C — TTS:** Kokoro devuelve audio español y el navegador lo reproduce; medir tiempo hasta primer audio, inteligibilidad, pronunciación y volumen percibido.
- **Fase 1D — interrupciones:** hablar encima de la respuesta cancela el audio del agente y abre el turno del usuario; verificar que no quedan fragmentos antiguos reproduciéndose.
- **Fase 1E — estabilidad:** stop, permisos denegados, desconexión, reconexión y dos sesiones consecutivas sin estado falso.
- **Fase 1F — Android:** probar Chrome Android con HTTPS y servidor de señalización/media accesible desde red móvil y Wi-Fi.

### Límites que no se deben saltar

- No activar servicios de inferencia de LiveKit, Daily ni otros proveedores con cargo potencial.
- No añadir tarjetas, trials ni recursos cloud facturables.
- No usar datos de pacientes.
- No integrar todavía con /api/conversa, misiones, memoria ni producción.
- Si Whisper/Kokoro exceden memoria o latencia en CPU, medir y comparar Moonshine local u otra alternativa antes de contratar nada.
- El pipeline determinista certifica la ruta de voz, pero **no certifica un agente conversacional con IA**.

### LiveKit Build — conclusión de evaluación

La documentación oficial consultada confirma que Build cuesta 0 USD/mes y que las cuotas incluidas de sesiones de agente y WebRTC son límites duros; al agotarse, las nuevas operaciones fallan. También incluye 2,50 USD de créditos de inferencia, que no se utilizarán. LiveKit Cloud podría resolver hosting/media en una fase posterior, pero exige migrar el framework del agente y no es necesario para la primera prueba local de STT/TTS. Se mantiene como alternativa de infraestructura, no como cambio de arquitectura aprobado.

### Fuentes oficiales consultadas

- Pipecat Whisper STT: https://docs.pipecat.ai/api-reference/server/services/stt/whisper
- Pipecat Kokoro TTS: https://docs.pipecat.ai/api-reference/server/services/tts/kokoro
- Pipecat speech-to-text y VAD: https://docs.pipecat.ai/learn/speech-to-text
- LiveKit Build quotas: https://docs.livekit.io/deploy/admin/quotas-and-limits/
- LiveKit pricing: https://livekit.com/pricing

**Estado de esta fase:** diseño técnico seleccionado; implementación de pipeline conversacional, ejecución local con modelos, prueba Android y certificación de voz siguen pendientes. No se afirma que la conversación ya exista.


## Estado de implementación — 2026-12-17, actualización posterior

La fase de laboratorio ya no está solo diseñada: existe una primera implementación en `experiments/voice-poc/bot.py`, aislada de producción.

- Whisper Tiny multilingüe configurado con `Language.ES`, CPU e int8.
- Kokoro configurado con `Language.ES` y la voz candidata `ef_dora`.
- Silero VAD conectado mediante `LLMContextAggregatorPair` y `LLMUserAggregatorParams`; no se configura en `TransportParams` porque Pipecat 1.18 no expone ahí ese campo.
- El turno finalizado se recibe mediante el evento `on_user_turn_stopped` y se convierte en una respuesta determinista hablada con `TTSSpeakFrame`.
- Se mantiene un modo `loopback` separado para CI; no descarga modelos ni llama a servicios de IA.
- Se añadieron pruebas unitarias de las respuestas fijas, configuración de idioma/voz y construcción de los agregadores VAD.

**Evidencia CI:** commit `acf22346c933e3434cfdd4214022cd8b808ebf97`, ejecución [50082412965](https://github.com/xiskycontacto-jpg/-pages-index.js/actions/runs/50082412965), superada. El commit posterior `c23bcc60ebec7ea65f54c1f5fc821bb9e8c9a7ed` añade pruebas de construcción de VAD y configuración de modelos; su CI está en curso al redactar esta actualización.

**Límite:** el workflow CI valida importaciones, configuración, lógica determinista, arranque del runner y audio WebRTC simulado. No carga pesos Whisper/Kokoro, no procesa voz humana, no reproduce una respuesta TTS real, no prueba interrupciones acústicas y no prueba Android. Por tanto, la fase conversacional sigue sin certificación funcional.

**Bloqueo de despliegue:** Vercel Preview solo sirve la capa web; no ejecuta el proceso Python persistente de Pipecat. No existe aún un servidor público de voz HTTPS/ICE/TURN sin coste y con disponibilidad suficiente. No se ha creado infraestructura externa ni se ha tocado producción.


## Evidencia de modelos locales — 2026-12-17

**Prueba de ida y vuelta Kokoro → Whisper superada** en GitHub Actions, workflow [50083304101](https://github.com/xiskycontacto-jpg/-pages-index.js/actions/runs/50083304101), sin GPU y sin proveedor de inferencia:

- Kokoro `ef_dora`, idioma español, generó 2,67 segundos de audio en 1,69 segundos.
- Whisper Tiny detectó español con probabilidad 1,00.
- La primera transcripción sin sesgo confundió el nombre de marca con «Nektora».
- Se añadió `hotwords="Nexora"` y un `initial_prompt` de castellano en la configuración de Whisper.
- La repetición devolvió: «Hola soy Nexora, te escucho y puedo ayudarte».
- El workflow ejecutó modelos locales descargados desde sus repositorios públicos. No se usó GPU, LLM, API de inferencia, datos personales ni servicio de pago.

**Turnos e interrupciones:** Pipecat 1.18 crea por defecto estrategias de inicio VAD/transcripción y finalización con `LocalSmartTurnAnalyzerV3`. El agregador emite `InterruptionFrame` cuando el turno del usuario comienza con interrupciones habilitadas. El prototipo ya usa ese agregador. La interrupción durante audio TTS aún no se ha probado con micrófono real ni con navegador.

**Conclusión actual:** los motores locales STT y TTS funcionan por separado y superan una prueba cruzada de audio sintético. Sigue pendiente certificar el pipeline en vivo con voz humana, audio TTS transmitido por WebRTC, interrupción acústica, reconexión en sesión y Android. No se debe presentar la demo como conversación de IA certificada.


## Prueba integral WebRTC — 2026-12-17

**Primera E2E conversacional superada:** [workflow 50083780069](https://github.com/xiskycontacto-jpg/-pages-index.js/actions/runs/50083780069).

El workflow crea una frase de audio con Kokoro y la introduce en Chromium como micrófono simulado. La sesión de Pipecat procesa ese audio con Whisper, VAD/Smart Turn, respuesta determinista y Kokoro TTS; Chromium recibe el audio de vuelta por SmallWebRTC. La prueba Playwright comprobó que la pista de audio remota tenía señal no silenciosa.

Evidencia del log de servidor:
- Transcripción: `Hola soy Nexora, te escucho y puedo ayudarte.`
- Respuesta determinista: `Hola. Soy Nexora. Te escucho. ¿En qué puedo ayudarte?`
- Kokoro comenzó a generar TTS y el transporte registró que el bot empezó a hablar.
- La pista de audio de entrada se repitió mientras el bot hablaba. El agregador VAD registró `broadcasting interruption` y el transporte registró `Bot stopped speaking`.
- El segundo turno se transcribió y produjo una segunda respuesta TTS.

**Alcance de certificación alcanzado:** circuito STT → respuesta de prueba → TTS → WebRTC y barge-in con audio sintético en Chromium, en CPU. No equivale todavía a certificación de voz humana real, móvil Android, redes móviles o LLM conversacional.

**Pendiente de la prueba mejorada:** el workflow [50083828211](https://github.com/xiskycontacto-jpg/-pages-index.js/actions/runs/50083828211) añade comprobación explícita de reproducción del elemento de audio además de la señal de la pista; su ejecución seguía en curso al registrar esta nota.


## Certificación automatizada reforzada y diagnóstico Android — 2026-12-17

**Workflow E2E reforzado superado:** [50084750282](https://github.com/xiskycontacto-jpg/-pages-index.js/actions/runs/50084750282). Además de la prueba de navegador, el workflow comprueba en los logs del servidor:
- transcripción esperada `USER_TRANSCRIPT=Hola soy Nexora`;
- respuesta hablada determinista `SCRIPTED_REPLY=Hola. Soy Nexora.`;
- evento `broadcasting interruption`;
- evento `Bot stopped speaking`.

Resultado: Playwright 1/1 passed y las cuatro comprobaciones de log pasaron. Esta es evidencia repetible del pipeline local completo y de la interrupción con micrófono sintético.

**Corrección de CI:** la suite rápida de loopback estaba descubriendo por defecto el nuevo spec conversacional y fallaba al ejecutarlo sin fixture/modelos. Se separó explícitamente: `playwright.config.js` ejecuta solo `audio-loopback.spec.js`; `playwright.voice.config.js` ejecuta el E2E con modelos. La nueva ejecución rápida tras esta corrección está en curso.

**Diagnóstico de dispositivo:** se añadió `src/public/voice-check.html`, publicado únicamente en Vercel Preview y verificado HTTP 200:
`https://agencia-ia-agent-0-10m06d3be-francesc-s-projects.vercel.app/voice-check.html`.
Permite comprobar micrófono, SpeechRecognition y SpeechSynthesis del navegador en Android/escritorio con una respuesta fija. No utiliza Pipecat, modelos locales ni IA; el reconocimiento del navegador puede enviar audio a su proveedor. No debe usarse con datos sensibles.

**No confundir:** el diagnóstico de navegador facilita la prueba física, pero no certifica el pipeline Pipecat en Android. La prueba física en Chrome Android, red móvil/Wi-Fi y HTTPS sigue pendiente. El servidor Pipecat no se ha desplegado; producción permanece intacta y no se ha creado infraestructura facturable.


## Corrección de estado CI — 2026-12-17

La separación de las suites queda validada:
- CI rápido de transporte/compilación: [50085307749](https://github.com/xiskycontacto-jpg/-pages-index.js/actions/runs/50085307749) y [50085359075](https://github.com/xiskycontacto-jpg/-pages-index.js/actions/runs/50085359075), ambos `success`.
- E2E conversacional con modelos locales y aserciones de logs: [50084750282](https://github.com/xiskycontacto-jpg/-pages-index.js/actions/runs/50084750282), `success`.
- El test de conversación se ejecuta únicamente con `playwright.voice.config.js`; la suite rápida ejecuta únicamente `audio-loopback.spec.js`.

Una ejecución intermedia falló al añadir una comprobación de energía adicional en Web Audio; la ejecución posterior pasó con la sonda estable y las comprobaciones explícitas de transcripción, respuesta e interrupción. No se interpreta ese fallo de instrumentación como fallo del pipeline, porque la E2E reforzada posterior pasó.

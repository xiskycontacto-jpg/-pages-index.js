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

# Nexora IA — auditoría técnica y plan de lanzamiento gratuito

Fecha: 18 de diciembre de 2026
Rama: nexora/audit-and-free-launch
Base: rama main (sin modificar producción)

## Objetivo
Lanzar una primera versión funcional sin contratar servicios. Mantener el despliegue actual intacto y validar cada capacidad antes de anunciarla como operativa.

## Hallazgos confirmados por lectura del código

### P0 — Seguridad de API
- `src/api/run.js`, `src/api/orchestrate.js`, `src/api/image.js` y `src/api/tasks.js` no muestran autenticación ni autorización.
- `src/api/tasks.js` devuelve historial de misiones y respuestas.
- Antes de abrir el servicio a terceros, implementar autenticación, autorización por usuario/tenant, límites de uso y protección contra abuso. No almacenar claves privadas en el navegador.

### P0 — Estado de salud no equivale a prueba funcional
- `src/api/health.js` consulta los endpoints de catálogo de Groq/OpenRouter y Cloudflare; no prueba una generación de texto ni una generación de imagen.
- El indicador de estado debe diferenciar configuración, conectividad y prueba funcional real.
- El endpoint responde HTTP 200 incluso si la aplicación está degradada; el frontend debe interpretar el cuerpo y mostrar estados separados.

### P1 — Proveedores LLM y reintentos
- `src/api/run.js` hace reintentos ante HTTP 429 y puede esperar hasta 20 segundos por intento.
- Orquestación puede invocar planificación, hasta dos especialistas y síntesis final. La duración acumulada puede superar límites de ejecución del hosting.
- Añadir presupuesto de tiempo global, límites de reintento, cancelación, manejo de timeouts y registro por etapa.
- Verificar compatibilidad del parámetro `max_completion_tokens` y modelos configurados contra cada proveedor.
- La selección del modelo Groq contiene una normalización especial para dos IDs antiguos; debe verificarse frente a los modelos activos.

### P1 — Orquestación y estado de misión
- `src/api/orchestrate.js` selecciona como máximo dos especialistas aunque el catálogo contiene siete especialistas.
- Si al menos un especialista termina bien, la misión puede guardarse como completed aunque otro falle. Introducir estado parcial y desglose claro de resultados.
- La memoria de especialistas excluye interacciones recientes, pero las memorias durables todavía deben validarse por relevancia, fecha y alcance de cliente.
- Comprobar errores al guardar memoria y al finalizar la ejecución; no ocultar fallos de persistencia.

### P1 — Generación de imágenes
- `src/api/image.js` usa Cloudflare Workers AI con `@cf/black-forest-labs/flux-1-schnell`.
- Requiere `CLOUDFLARE_API_TOKEN` y `CLOUDFLARE_ACCOUNT_ID`; validar que el token pertenezca a la cuenta correcta y tenga permiso Workers AI adecuado.
- El endpoint de salud consulta búsqueda de modelos, no ejecuta FLUX. Crear prueba de generación controlada y comprobar respuesta de imagen.
- No registrar ni exponer token, account ID, ni datos sensibles en respuestas públicas.

### P2 — Voz natural
- En la revisión de los archivos API principales no se encontró una implementación de voz ni rutas de audio.
- Revisar frontend completo antes de concluir ausencia total.
- Para MVP gratuito, probar Web Speech API del navegador (SpeechRecognition cuando esté disponible y speechSynthesis como salida). La compatibilidad varía por navegador/dispositivo; ofrecer entrada de texto como alternativa.
- No afirmar que hay conversación por voz hasta probar micrófono, transcripción, respuesta y reproducción en el dispositivo objetivo.

## Los ocho agentes
El catálogo de `src/api/agents.js` enumera SUPREMA y siete especialistas. `src/api/run.js` define roles para los siete especialistas. Esto prueba que existen perfiles de agente, no que cada uno tenga herramientas autónomas externas.
- SUPREMA: planificación, delegación, síntesis y trazabilidad.
- Opportunity Hunter: investigación solo cuando disponga de fuente/herramienta verificable.
- Money & Growth: modelos de oferta, costes y precios con supuestos explícitos.
- Sales Copilot: propuestas y argumentarios.
- Social Media Manager: estrategia y calendario; publicación requiere integración y permiso.
- Content Factory: producción de borradores y activos.
- Music & Video Producer: guiones/conceptos; producción audiovisual real requiere herramientas.
- Automation Engineer: diseño de flujos; ejecución requiere integraciones, credenciales y aprobación.

## Plan de validación sin pagar
1. No tocar producción; mantener rama de trabajo y PR.
2. Obtener listado completo de archivos, dependencias, configuración de Vercel y frontend.
3. Ejecutar revisión estática, instalación y pruebas locales con dependencias gratuitas.
4. Probar health checks reales de LLM, Neon y FLUX sin revelar secretos.
5. Crear pruebas individuales para cada agente y prueba de delegación de SUPREMA.
6. Implementar seguridad antes de pruebas públicas.
7. Añadir voz de navegador como mejora progresiva, con fallback de texto.
8. Desplegar preview gratuito y probar en Android/Chrome y escritorio.
9. Solo promover a producción cuando todas las pruebas críticas estén verdes.

## Restricciones de coste
- No contratar planes, créditos, dominios, servicios ni upgrades sin autorización posterior.
- Aprovechar los free tiers existentes; comprobar límites y condiciones actuales antes de depender de ellos.
- No crear llamadas de prueba masivas que consuman cuotas. Usar pruebas pequeñas y controladas.
- La gratuidad no es garantía de disponibilidad: los proveedores gratuitos pueden imponer límites, colas, cuotas o cambios.

## Información aún necesaria para completar la auditoría
- Árbol completo del repositorio y frontend real.
- `package.json`, lockfile, configuración de Vercel y workflows CI.
- Estado de despliegue y logs recientes de Vercel.
- Resultado de health check y pruebas funcionales reales sin mostrar secretos.
- Confirmación de qué proveedor/modelo está seleccionado en producción.

## Criterio de lanzamiento
No marcar un agente como operativo por existir en el catálogo o responder texto. Cada agente debe superar una prueba repetible, producir un resultado verificable, registrar errores correctamente y respetar los permisos. La voz debe funcionar en el dispositivo de destino. La API debe estar protegida antes de aceptar datos de clientes.


## Implementación en la rama de trabajo (18-12-2026)

- Se añadió `src/lib/auth.js` con validación de clave privada mediante comparación de tiempo constante.
- Las rutas `/api/run`, `/api/orchestrate`, `/api/image`, `/api/tasks` y `/api/health` quedan protegidas por `requireApiKey`.
- En Vercel Preview se confía en la protección SSO de Vercel (confirmada activa para Preview en el proyecto); no se solicita una segunda clave de aplicación.
- En Production y en ejecución local se exige `NEXORA_API_SECRET` de al menos 32 caracteres; no se incluye ninguna clave privada en el frontend.
- Se añadió voz del navegador: dictado cuando SpeechRecognition está disponible y lectura en voz alta con speechSynthesis. Hay alternativa de escritura si el navegador no ofrece dictado.
- Se añadieron pruebas offline con respuestas simuladas para ejecutar de forma aislada los siete especialistas y comprobar la llamada de SUPREMA sin consumir créditos de IA.
- Se añadió GitHub Actions para ejecutar `npm test` en la rama/PR.
- Se corrigió el MIME de salida de FLUX.1 Schnell a JPEG. La documentación oficial confirma el identificador `@cf/black-forest-labs/flux-1-schnell` y la respuesta base64 de imagen. Esto confirma el nombre del modelo, pero no verifica las credenciales de la cuenta ni el saldo/cuota.
- **Preview de pruebas:** se apoya en el SSO de Vercel, sin añadir otra clave ni pedir acciones manuales al propietario. La protección SSO debe mantenerse activada en todos los Preview.
- **Producción:** antes de fusionar o promover el código, configurar `NEXORA_API_SECRET` (mínimo 32 caracteres) en Vercel Production. No pegar la clave en GitHub ni en el chat. La ruta de producción seguirá cerrada hasta que se configure.
- No se ha modificado `main`, no se ha fusionado la PR ni se ha desplegado producción.

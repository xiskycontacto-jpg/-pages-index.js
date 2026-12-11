# Nexora — investigación de soluciones comunitarias y aplicación técnica
Fecha: 10-12-2026

## Objetivo
Estabilizar el backend multiagente y certificar la separación de datos sin comprar créditos, recargar proveedores ni modificar producción.

## Hallazgos convergentes de practicantes

### 1. PostgreSQL real, no solo mocks
- Reddit, r/microsaas, 30 nov 2026: desarrolladores de SaaS multiempresa describen fugas de tenant y carreras que los mocks no detectan. Recomiendan una instancia PostgreSQL aislada en CI, datos sintéticos de dos organizaciones y pruebas de permisos/membresía en la capa de datos.
- Reddit, r/microsaas, 1 dic 2026: las sesiones de autenticación no sustituyen la comprobación de membership/role en el acceso a datos; añaden pruebas de integración y concurrencia contra PostgreSQL real.
- Aplicación Nexora: proyecto Neon Free independiente, rama `nexora-certification`, variable Vercel Preview branch-scoped `NEXORA_NONPROD_DATABASE_URL`, y política fail-closed para impedir que Preview/Development usen URLs de Production.

### 2. Orquestación determinista y handoffs validados
- Reddit, r/aiagents, 10 mar 2026: un operador de 12 agentes reporta que los handoffs necesitan validación de esquema y checkpoint; cuando una salida no cumple, se vuelve al último estado válido. Recomienda el modelo más pequeño que supere el umbral de calidad y revisión humana en pasos de riesgo.
- Reddit, r/ClaudeAI, 2 abr 2026: una experiencia de construcción de agentes describe routing no determinista, errores en cascada y coste de planificar con LLM; recomienda flujos deterministas para tareas previsibles.
- Reddit, r/LangChain, 19 jul 2026: recomienda cola durable, timeout, presupuesto limitado de reintentos, dead-letter queue, techo de gasto antes de cada llamada y eventos estructurados por paso.
- Microsoft Open Source Blog, Conductor, 14 may 2026: routing declarativo, sesiones aisladas por agente, salidas estructuradas y eventos; la topología declarada reduce llamadas de coordinación y facilita auditoría.
- Aplicación Nexora: conservar `src/api/orchestrate.js`; routing determinista para tareas de especialista único; validar el plan y cada resultado; reservar el planificador LLM para misiones ambiguas; límite de llamadas y preflight antes de delegar; resultado parcial si falla un especialista o la memoria.

### 3. Preview aislado y despliegues protegidos
- Documentación Neon/Vercel: la integración puede crear ramas Preview separadas y pasar credenciales específicas por despliegue. Si Preview Branching no está activado, Preview puede reutilizar la conexión común; variables branch-specific se inyectan en el deployment y no siempre aparecen en el panel de variables.
- Documentación Vercel: los despliegues Preview pueden estar protegidos por Vercel Authentication. Las pruebas automatizadas necesitan un contexto autorizado o el mecanismo oficial de bypass; no deben desactivar la protección de la aplicación.
- Aplicación Nexora: se configuró la variable de conexión aislada solo para Preview y la rama Git de certificación. Producción y sus variables no se modificaron.

## Cambios aplicados en Nexora
1. `src/lib/memory.js` exige `NEXORA_NONPROD_DATABASE_URL` fuera de Production y bloquea URLs que coincidan con host/base de datos productivos.
2. El comparador de ruta de base de datos usa `pathname.slice(1)`, evitando un fallo del extractor de funciones del test que trataba incorrectamente un literal regex.
3. Los filtros de memoria e historial incluyen `tenant_id`; la memoria comprueba además la pertenencia de las filas al tenant solicitado.
4. SUPREMA registra errores de lectura/escritura de memoria y degrada el resultado a parcial cuando corresponde.
5. El orquestador verifica el presupuesto de llamadas antes de delegar y separa resultados aceptados, rechazados y fallidos.
6. No se ha instalado un framework multiagente adicional: la arquitectura actual ya contiene orquestación controlada por código.

## Pruebas ejecutadas
- 42/42 comprobaciones locales de lógica/contratos extraídas del código actual: rutas de siete especialistas, ambigüedad, validación de plan, calidad, presupuesto, selección segura de URL, aislamiento por tenant y guardas de autenticación/consentimiento.
- Neon PostgreSQL real en la rama de certificación:
  - tenants sintéticos A y B;
  - lectura separada de dos memorias ficticias;
  - usuarios y memberships por tenant;
  - inserción y lectura de task runs y task steps;
  - revocación de membership de B verificada como inactiva.
- Deployment Preview commit `a5f4490549338ea9a26a7412f5dc9847a9f07ef9`: READY.
- La llamada externa a `/api/health` desde el fetcher devolvió 403 `Origen no autorizado`. La causa observada es que el fetcher no reproduce el header Origin ni la cookie de sesión que requiere la ruta; no es evidencia de fallo de PostgreSQL. El HTML de acceso responde 200.
- No se ejecutó una llamada de generación a Groq/OpenRouter ni se consumió saldo IA.

## Límites que siguen abiertos
- Las pruebas Neon son integración directa SQL con datos sintéticos. No certifican todavía el recorrido HTTP autenticado, RLS de PostgreSQL, roles DB ni todos los endpoints.
- 42/42 es una ejecución local del conjunto de contratos/lógica; el workflow CI más reciente no se ha vuelto a ejecutar después de los dos últimos commits. No afirmar CI verde para esos commits.
- No hay ejecución real de SUPREMA después de esta reparación. La ejecución previa por TinyFish terminó `auth_required` y el wallet quedó en saldo negativo; no recargarlo.
- No se ha certificado end-to-end cada uno de los ocho agentes.
- Imágenes siguen fuera de alcance temporalmente.
- No se han contactado clínicas ni publicado materiales.

## Fuentes consultadas
- Reddit r/microsaas (30 nov 2026): https://www.reddit.com/r/microsaas/comments/1y9cxbx/lessons_from_running_133_real_postgres_18_tests/
- Reddit r/microsaas (1 dic 2026): https://www.reddit.com/r/microsaas/comments/1ya2j74/why_i_stopped_trusting_mocked_db_tests_for/
- Reddit r/aiagents (10 mar 2026): https://www.reddit.com/r/aiagents/comments/1rpq0cy/lessons_from_running_a_12_agent_coordination/
- Reddit r/ClaudeAI (2 abr 2026): https://www.reddit.com/r/ClaudeAI/comments/1saxm4z/i_tried_letting_ai_orchestrate_ai_heres_why_i/
- Reddit r/LangChain (19 jul 2026): https://www.reddit.com/r/LangChain/comments/1v0z0xr/is_anyone_actually_orchestrating_multiagent/
- Microsoft Conductor (14 may 2026): https://opensource.microsoft.com/blog/2026/05/14/conductor-deterministic-orchestration-for-multi-agent-ai-workflows/
- Neon Vercel integration: https://neon.com/docs/guides/vercel-managed-integration
- Vercel deployment protection: https://vercel.com/docs/deployment-protection
- Vercel automation bypass: https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation

## Conclusión operativa
La vía de coste cero no es cambiar de framework ni abrir más cuentas a ciegas. Es mantener una única orquestación determinista, validar contratos sin llamadas IA, ejecutar pruebas SQL reales en una base aislada y reservar una llamada de proveedor solo cuando se confirme que el endpoint, sesión y cuota están disponibles. La certificación final exige una misión real controlada; los tests de código no la sustituyen.


## Contraste internacional adicional (China y Japón)
- Juejin, China, 21 oct 2026: un autor que describe un sistema de coordinación A2A propone dos rutas de ejecución, snapshots de estado, recuperación al último estado válido y circuit breakers. Es un artículo técnico comunitario, no una auditoría independiente; se toma como corroboración, no como prueba de producto.
- Juejin, China, 2026: un artículo de diseño multiagente insiste en definir contratos de entrada, estado y aceptación antes de implementar, y advierte que varios agentes sin reglas de handoff no constituyen una colaboración fiable.
- Qiita, Japón, publicado hace dos meses: un diseño de operación autónoma separa el monitor de salud del camino de producción, usa logs JSONL, aislamiento del agente degradado y pruebas de recuperación que no alimentan directamente la salida de producción.
- Qiita, Japón, abril 2026: un caso de cinco roles manager/developer/tester/security/UX utiliza documentación y artefactos como entregables para reducir el coste de revisión humana.
- Conclusión aplicada: mantener en Nexora los checkpoints y contratos por agente; añadir estados persistentes y revisión de cada handoff antes de permitir que el siguiente agente consuma el resultado. No ejecutar automáticamente acciones externas durante recuperación.

Fuentes adicionales:
- Juejin (China, 21 oct 2026): https://juejin.cn/post/7698923838285856802
- Juejin (China, contratos y colaboración): https://juejin.cn/post/7699688509493821455
- Qiita (Japón, aislamiento y recuperación): https://qiita.com/kougi/items/3660c6c137868d106597
- Qiita (Japón, cinco roles y documentación): https://qiita.com/OneKiloWatt/items/725a423d8526640dd7cc

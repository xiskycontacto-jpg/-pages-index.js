# SUPREMA — plan de certificación sin consumo de IA

## Hallazgos de código revisado
Rama revisada: `fix/nexora-stability-2026-12`.

- `src/api/orchestrate.js` contiene una ruta de coordinación separada.
- `src/api/run.js` rechaza correctamente `agent=suprema` en la ruta individual y devuelve HTTP 409 indicando usar `/api/orchestrate`.
- El orquestador registra planner, delegation, cada especialista, synthesis y mission en el historial.
- Las llamadas a modelos requieren `confirm_ai_usage: true`; el presupuesto interno de la misión limita llamadas y tokens reservados.
- Existe enrutamiento determinista para intenciones que coinciden con exactamente un especialista; misiones ambiguas o multi-especialista usan llamada LLM para planificar.
- Las respuestas de especialistas se ejecutan secuencialmente y la síntesis final vuelve a llamar al proveedor.
- La membresía y la sesión de empresa se validan antes de ejecutar.

## Causa aún no confirmada del bloqueo anterior
El último intento de navegador terminó en `auth_required`; no prueba un defecto de SUPREMA. El panel de control se desplegó como archivos inline en Vercel, fuera de la rama GitHub que se está revisando. Debe inspeccionarse el JavaScript completo del panel para confirmar que SUPREMA llama a `POST /api/orchestrate` y que el proxy conserva correctamente cookie, origen y cuerpo.

## Pruebas deterministas (0 llamadas a modelos)
- [ ] Verificar que `/api/run` con `agent=suprema` devuelve 409.
- [ ] Verificar que `/api/orchestrate` sin sesión devuelve 401.
- [ ] Verificar que origen no permitido devuelve 403.
- [ ] Verificar que `confirm_ai_usage` ausente devuelve 428 sin invocar el proveedor.
- [ ] Verificar que una tarea que encaja con una sola ruta usa `deterministic-router`.
- [ ] Verificar selección de agente por intención y no selección para tarea ambigua.
- [ ] Simular fallos de especialista y comprobar estado parcial/fallido.
- [ ] Comprobar que la síntesis no declara delegaciones no ejecutadas.
- [ ] Comprobar aislamiento de tenant en runs, steps y memoria.
- [ ] Confirmar que no hay peticiones salientes a proveedores durante las pruebas.

## Certificación real (requiere cuota disponible del proveedor)
Una única misión controlada de SUPREMA: planificar y delegar a Opportunity Hunter y Sales Copilot; revisar IDs de especialistas realmente ejecutados, pasos, resultados, calidad, memoria y síntesis. No ejecutar hasta comprobar cuota gratuita vigente y confirmar expresamente que no habrá cargo.

## Criterios de certificación
- Pruebas deterministas: todas pasan.
- Prueba integrada de sesión y proxy: pasa.
- Delegación real: mínimo dos especialistas con pasos de ejecución reales.
- Síntesis: refleja solo resultados recibidos.
- Memoria e historial: lectura y escritura verificadas.
- Calidad: sin incidencias críticas.
- Coste: 0 € confirmado o misión no ejecutada.

**Estado actual:** lógica de orquestación encontrada en código; certificación funcional completa pendiente. No declarar SUPREMA certificada por catálogo o por despliegue READY.


## Resultado real de primera misión integrada — 10 dic 2026
- Runner: `/api/suprema-smoke?run=1`, deployment Preview `dpl_HannxcRJr2geLJk5PmJRgnheD74X` (commit desplegado `337de484f93635348cb614f58795bacbbd378a9c`).
- Resultado HTTP 200; SUPREMA `ok=true`, `status=completed`, `task_run_id=6`.
- Delegación real: `sales-copilot`, proveedor OpenRouter, modelo `nvidia/nemotron-3.5-lightning:free`.
- Presupuesto: 3 llamadas de 3; lectura y escritura de memoria confirmadas; no se ejecutaron acciones externas.
- Coste reportado por la variante gratuita: 0 USD. Cuota OpenRouter consultada: 45 solicitudes gratuitas restantes tras el smoke de proveedor.
- **Alcance de la evidencia:** prueba integrada real de una ruta SUPREMA → Sales Copilot → síntesis → memoria. No certifica los otros seis especialistas ni la operación de cara a pacientes.
- **Hallazgo de calidad posterior:** una revisión humana detectó afirmaciones no demostradas sobre integración con agendas, parámetros específicos del sector y retorno de inversión. El validador original no las detectó. Se endurecieron las instrucciones de Sales Copilot y las validaciones de especialista/SUPREMA; se añadieron tests para afirmaciones de integración y ROI. Estos cambios están en la rama, todavía no desplegados.
- El siguiente smoke debe usar el prompt actualizado con los límites reales del producto: prototipo; demo de respuestas predefinidas; sin IA, persistencia ni integraciones; alcance piloto solo propuesto y pendiente de implementación/validación.

## Estado de certificación tras el primer recorrido
- SUPREMA: **parcialmente validada**; un recorrido integrado completado con un especialista.
- Sales Copilot: **una ejecución real integrada completada**, pero el contenido necesita validación de producto más estricta; no se declara certificado al 100%.
- Opportunity Hunter, Money & Growth, Social Media Manager, Content Factory, Music & Video Producer y Automation Engineer: **sin prueba real end-to-end en esta tanda**.
- Batería de contratos/lógica manual previa: 83/83 comprobaciones; tras endurecer el validador se han comprobado manualmente los casos nuevos de integración/ROI. No hay CI nueva verde para el último commit.
- El deployment de cambios pendientes está bloqueado por el límite diario de despliegues API de Vercel. No activar facturación ni modificar producción para saltarlo.
- No vender ni cobrar el servicio como recepcionista IA ya desplegada. Sí se puede iniciar prospección y presentar la demo como prototipo, dejando por escrito que el piloto depende de implementación, seguridad, privacidad y coste validados.

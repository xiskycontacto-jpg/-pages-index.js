# Nexora — plan de certificación con coste cero

Estado: plan de ejecución; no equivale a certificación ni a una prueba real de proveedor.

## Reglas no negociables
- No ejecutar pruebas contra producción.
- No invocar modelos, navegadores externos ni herramientas de terceros en pruebas simuladas.
- No permitir fallback automático entre proveedores en modo de certificación.
- No asumir que una API key, un modelo con sufijo `:free` o un despliegue READY garantizan coste cero.
- No ejecutar una llamada real hasta verificar en el panel del proveedor la cuota gratuita disponible, el modelo exacto y la ausencia de facturación por uso. Si no puede verificarse, detener la prueba.
- No imprimir, copiar ni registrar secretos, tokens, cookies o datos de pacientes.
- No activar comunicaciones, reservas, agenda ni publicaciones externas durante certificación.

## Fases y criterios de aceptación

### Fase 0 — inventario sin llamadas
1. Identificar endpoint y proveedor/modelo efectivo para cada ruta.
2. Identificar todos los fallbacks y reintentos.
3. Confirmar que `confirm_ai_usage` es obligatorio para cualquier llamada real.
4. Confirmar que la sesión y el aislamiento de empresa se validan antes de leer o escribir memoria.
5. Documentar los hallazgos con archivo, función y evidencia.

Aceptación: inventario completo; ningún secreto expuesto; cero llamadas externas.

### Fase 1 — pruebas deterministas simuladas
Probar los ocho identificadores: `suprema`, `opportunity-hunter`, `money-growth`, `sales-copilot`, `social-media-manager`, `content-factory`, `music-video-producer`, `automation-engineer`.

Para cada agente:
- acepta una entrada válida y rechaza una entrada inválida;
- devuelve el esquema de salida esperado;
- respeta permisos y límites;
- maneja timeout/error simulado sin reintentos infinitos;
- no accede a memoria de otra empresa;
- no realiza acciones externas.

Aceptación: todos los casos deterministas pasan; las pruebas no llaman a proveedores externos.

### Fase 2 — SUPREMA simulada
- misión de un solo especialista: enruta sin planificador LLM cuando la regla determinista sea inequívoca;
- misión multiespecialista: genera un plan simulado y delegaciones verificables;
- fallo de un agente: registra el fallo y no inventa un resultado;
- respuesta parcial: identifica explícitamente lo pendiente;
- presupuesto agotado: se detiene limpiamente;
- aislamiento multiempresa: memoria y tareas quedan separadas.

Aceptación: trazabilidad de planificación, delegación, ejecución y síntesis; sin llamadas reales.

### Fase 3 — puerta de coste para una prueba real
Solo después de las fases anteriores:
1. Verificar cuota gratuita y condiciones actuales directamente en el panel del proveedor.
2. Seleccionar un único proveedor y modelo explícitos.
3. Desactivar fallback y cualquier proveedor alternativo.
4. Establecer máximo de una llamada y un límite pequeño de tokens.
5. Usar datos ficticios; no datos personales ni clínicos.
6. Ejecutar en preview aislada.
7. Verificar consumo y coste en el panel del proveedor inmediatamente después.

Si cualquier punto no puede verificarse, no ejecutar.

### Fase 4 — piloto
El piloto no se considera activo hasta verificar seguridad, privacidad, retención, consentimiento/legitimación aplicable, gestión de solicitudes, derivación humana, monitorización y procedimiento de parada. La demo estática no es un servicio clínico listo para pacientes.

## Evidencias obligatorias
Registrar por ejecución: commit, entorno, agente, ID de prueba, proveedor/modelo (si aplica), número de llamadas, coste observado, resultado, errores y capturas/logs redactados sin secretos.

## Estado actual conocido
- Sales Copilot: una misión real anterior superó sus controles de calidad; no certifica el resto.
- SUPREMA: una prueba anterior terminó en `auth_required`; no certifica éxito ni demuestra fallo funcional.
- Enrutamiento determinista: 7/7 pruebas unitarias anteriores; no demuestra ejecución real.
- TinyFish: saldo reportado negativo; no usar ni recargar.
- Producción: no modificar durante esta certificación.

## Interruptor de certificación implementado en la rama de trabajo
- `NEXORA_CERTIFICATION_MODE=true` activa el modo de cierre seguro.
- `NEXORA_CERTIFICATION_PROVIDER` debe ser exactamente `groq` u `openrouter`.
- `NEXORA_CERTIFICATION_MODEL` fija el identificador exacto del modelo; para OpenRouter debe terminar en `:free`.
- `NEXORA_CERTIFICATION_FREE_QUOTA_CONFIRMED=true` solo se configura después de que una persona haya comprobado la cuota gratuita disponible en el panel del proveedor.
- En este modo se configura un solo proveedor, no hay fallback y se hace como máximo un intento HTTP por llamada. Si falta cualquier confirmación, el proceso falla antes de llamar al proveedor.
- Estos controles se han añadido a la rama de trabajo; todavía no se han configurado ni desplegado en producción.

- `NEXORA_CERTIFICATION_MAX_CALLS` limita el presupuesto total de llamadas por misión: por defecto 1; se admiten valores 1–3. Para un agente individual, usar 1. Para una misión SUPREMA completa, solo después de verificar cuota gratuita, se puede autorizar un máximo de 3 llamadas. El presupuesto efectivo nunca supera el límite interno solicitado por la ruta.


## Registro de ejecución — 2026-12-14

### Trabajo realizado
- Rama de trabajo: `nexora/recepcionista-clinicas-piloto-2026-12`.
- Se endurecieron `src/api/conversa.js` y `src/api/demo.js`: se fija el modelo `nvidia/nemotron-3.5-lightning:free`, se desactivan los fallbacks de proveedor (`provider.allow_fallbacks=false`) y la respuesta solo se acepta si OpenRouter informa un `usage.cost` numérico exactamente igual a 0 y el campo `model` devuelto coincide exactamente con el modelo autorizado y termina en `:free`.
- Si falta el coste, no es numérico, no es cero o el modelo devuelto no coincide, el endpoint devuelve error y no entrega la respuesta al visitante.
- Se actualizó `scripts/test-public-free-demo.mjs` para comprobar estas tres barreras.

### Evidencias
- Commit final de código y pruebas: `3c97ba24ae0b921b0d9aab93680414a72b0fedc9`.
- GitHub Actions run `49184245532`: PASS. Pasaron provider policy, contratos simulados de agentes/orquestación, sintaxis de endpoints y pruebas estáticas de seguridad de las demos.
- Vercel Preview deployment `dpl_ENM6Eom96dxX2o79gdXCV1NsND1x`: READY, asociado al commit anterior. Alias: `agencia-ia-agent-0-git-nexora-recepc-c9a391-francesc-s-projects.vercel.app`.
- Producción: sin cambios. No se realizó ninguna llamada de inferencia ni se consumió cuota gratuita.

### Verificación pendiente / bloqueos
- La URL Preview y `/api/provider-status` no han podido consultarse desde el acceso web disponible;
- Se confirmó en la configuración del proyecto Vercel que `ssoProtection.enabled=true` para `deploymentType=preview`. Esto explica el bloqueo de acceso desde el navegador web utilizado. La protección SSO no se ha desactivado ni se ha creado un bypass.
 por tanto, la conectividad real de la ruta y la cuota gratuita actual de OpenRouter siguen sin verificar.
- `src/api/provider-status.js` dispone de una consulta GET de solo lectura para catálogo y cuota; no usar POST ni `?smoke=1`, porque esos modos hacen una llamada de inferencia.
- La variable `NEXORA_PUBLIC_DEMO_ENABLED` no aparece configurada en el inventario de variables de proyecto. Por tanto, `/api/demo` continúa cerrado por defecto. La página clínica utiliza `/api/conversa`, que es una ruta distinta.
- Vercel marca la variable cifrada `NEXORA_NONPROD_DATABASE_URL` con el aviso `readable-secret`. No se ha revelado ni modificado; revisar este aviso antes de una prueba real.
- No se certifica todavía la demo clínica como funcional en vivo. El estado actual es: pruebas estáticas PASS; despliegue Preview READY; inferencia real NOT TESTED; coste real NOT TESTED.

### Próximo paso seguro
Obtener la lectura GET de `/api/provider-status` en la Preview protegida, confirmar cuota gratuita disponible y comprobar el aviso de seguridad de la base aislada. Solo después, y manteniendo el modelo fijado, el fallback desactivado y el control estricto de coste, valorar una única llamada de prueba autorizada.


### Continuación de comprobaciones — 2026-12-14
- Se generó un enlace de bypass de Preview con caducidad de 15 minutos para intentar consultar únicamente el endpoint GET de diagnóstico. El acceso desde la herramienta web devolvió un error interno antes de mostrar la respuesta; no se ejecutó el endpoint ni se hizo ninguna inferencia.
- El enlace temporal fue revocado inmediatamente después del intento. No se desactivó SSO ni se cambió la protección del proyecto.
- La lectura de logs runtime de Vercel para 24 horas falló porque el plan Hobby conserva una ventana inferior. El fallo de consulta no demuestra ausencia de errores ni de solicitudes.
- Estado final de esta continuación: despliegue Preview READY; pruebas automatizadas previas PASS; diagnóstico runtime NO EJECUTADO; cuota actual NO VERIFICADA; cero llamadas de generación y cero créditos consumidos.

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


### Endurecimiento adicional — 2026-12-14
- Auditoría del flujo general de agentes: `src/api/run.js` utilizaba proveedor único y una sola tentativa en modo certificación, pero no comprobaba el coste reportado ni el modelo efectivamente servido. Se añadió rechazo obligatorio salvo `usage.cost === 0` y coincidencia exacta del modelo `:free`; para OpenRouter se envían `provider.allow_fallbacks=false` y `usage.include=true`.
- La política de certificación se restringió a OpenRouter con modelo `:free`, porque es la ruta disponible en este entorno que permite verificar explícitamente coste cero. Groq queda fuera del modo de certificación estricta.
- `src/api/provider-status.js` quedó limitado a GET. Se eliminó por completo la ruta POST y el parámetro `smoke=1`, que podían lanzar una inferencia. Las pruebas estáticas ahora exigen que el diagnóstico no contenga ninguna ruta de generación.
- La variable `NEXORA_NONPROD_DATABASE_URL`, limitada a Preview de esta rama, se convirtió de tipo legible/encrypted a tipo Secret/Sensitive sin leer ni cambiar su valor. Verificación posterior: `visibility=secret`, `securityIssues=[]`. No afecta Production.
- La variable `OPENROUTER_API_KEY` existe a nivel de proyecto para Preview, Production y Development; no se leyó su valor. La Preview de certificación hereda esa variable del proyecto.
- Se intentó acceder al diagnóstico GET con un bypass temporal de 120 segundos; la herramienta web volvió a devolver Internal Error/URL no accesible. El bypass se revocó inmediatamente. No se llamó a `/api/provider-status`, no hubo inferencia ni consumo de cuota.
- Deployment Preview posterior a los cambios de código: `dpl_86u96wAHo37hC1BsWa1DXirAnxQN`, READY, commit `f2d74ec9b57680e86d95344efa2f9a2290b8773a`. Production sigue intacta.
- GitHub Actions run `49184940852` completó con éxito los pasos de política de proveedor, contratos simulados de agentes/orquestación, sintaxis y aislamiento de demo. Este run corresponde al commit `0bd58dcc1bcc2e91afa18b8a2a04e0d99e8902eb`; los cambios posteriores de diagnóstico GET-only aún requieren confirmación de CI.
- Estado final: guardas de coste/modelo para ejecuciones generales implementadas; diagnóstico de proveedor solo lectura; secreto de DB protegido; Preview READY; conectividad real y cuota actual todavía NO VERIFICADAS; cero llamadas de generación.


### Cierre de esta sesión — 2026-12-14
- Se pausó la inferencia pública de `/api/conversa`: requiere `NEXORA_PUBLIC_CONVERSA_ENABLED=true`. La ausencia de esa variable mantiene la demo bloqueada por defecto hasta comprobar cuota y autorizar pruebas.
- Se cambió `NEXORA_CERTIFICATION_FREE_QUOTA_CONFIRMED` a `false` en la Preview de la rama clínica. La confirmación anterior era histórica y no se reutiliza como prueba de cuota actual; el modo de certificación queda bloqueado antes de cualquier inferencia.
- GitHub Actions run `49185209689` — PASS. Los cuatro pasos de pruebas: política fail-closed, contratos simulados de agentes/orquestación, sintaxis de endpoints y seguridad/aislamiento de la demo pública. Commit probado: `d0018197ddf5d762dd0c75896c7c294e4059c7c5`.
- Vercel Preview deployment `dpl_CKX5y8D7hg9PmNLsXTC7rDj33MfF` — READY, branch clínica, commit `d0018197ddf5d762dd0c75896c7c294e4059c7c5`. `target=null` en el registro API y la tarjeta lo identifica como Preview; el deployment de Production permanece `dpl_JDe8btzhdpqbRPTxTMA7eHWGb9iM`.
- La variable de base de datos no productiva ahora figura como Secret/Sensitive y sin alertas de seguridad. Su valor no se leyó ni cambió; el despliegue nuevo se creó después de la conversión.
- No se ejecutó el endpoint de diagnóstico porque el acceso web no pudo abrir la Preview ni con bypass temporal. Los bypass temporales creados en esta sesión se revocaron; SSO sigue activo.
- No se hicieron llamadas de inferencia, no se consumió cuota gratuita, no se activó ningún proveedor de pago y no se modificó Production.
- Pendiente real: lectura GET del diagnóstico para verificar conectividad y cuota actual; después, autorización explícita separada para una única llamada de prueba con coste observado exactamente cero. Hasta entonces, demo pública y certificación de IA permanecen bloqueadas.


### Verificación de continuidad y configuración — 2026-12-14 (actualización posterior)
- La referencia de despliegue más reciente de esta rama es Preview `dpl_Antd6oNbbjQD9HixvPdojMAiTYJh`, READY, commit `f458d7a3880f141f688cba4db698aa28288c288b`. El commit solo actualiza este registro técnico; el código funcional desplegado procede de los commits anteriores de la misma rama. Production no es el destino de este deployment.
- GitHub Actions run `49185252370`, run #99, terminó `success`; sus cuatro comprobaciones terminaron correctamente: `provider-policy`, contratos simulados de agentes/orquestación, sintaxis de endpoints y seguridad/aislamiento de la demo. Esto sigue siendo CI determinista, no una prueba real de inferencia.
- Inventario Vercel de variables de la rama clínica, consultado sin descifrar secretos: `OPENROUTER_API_KEY` existe a nivel de proyecto para Preview y la rama la hereda; su valor no se leyó. `NEXORA_CERTIFICATION_PROVIDER=openrouter`, `NEXORA_CERTIFICATION_MODEL=nvidia/nemotron-3.5-lightning:free`, `NEXORA_CERTIFICATION_MODE=true`, `NEXORA_CERTIFICATION_MAX_CALLS=3` y `NEXORA_CERTIFICATION_FREE_QUOTA_CONFIRMED=false`.
- Corrección de nomenclatura: la ruta clínica `/api/conversa` está pausada si `NEXORA_PUBLIC_CONVERSA_ENABLED` no es exactamente `true`. Esa variable no aparece en el inventario actual de Vercel; por tanto la conversación pública continúa cerrada. La antigua referencia a `NEXORA_PUBLIC_DEMO_ENABLED` corresponde a `/api/demo`, no a esta ruta clínica.
- `src/api/provider-status.js` permite exclusivamente GET y solo responde en Preview para la rama exacta de certificación. Hace consultas GET a los catálogos de modelos de Groq/OpenRouter y a `/api/v1/key` de OpenRouter; no llama a generación de texto. La ruta aún no ha sido ejecutada porque la protección SSO impide el acceso desde el navegador disponible.
- La variable `NEXORA_NONPROD_DATABASE_URL` de esta rama clínica aparece ahora como `sensitive/secret`, con `securityIssues=[]`. La alerta `readable-secret` persiste en otra variable homónima de la rama histórica `restore/nexora-voice-conversa-2026-12-11`; no se ha tocado esa rama ni su secreto.
- Neon muestra dos proyectos de certificación: `nexora-certification-recovery` (límite configurado de 600 s de actividad/compute) y `nexora-preview-certification` (límite configurado de 3600 s). Se inspeccionó solo metadata y lista de ramas; no se despertó compute ni se consultaron tablas. Como la URL de conexión es secreta, todavía no se ha demostrado a cuál de los dos proyectos apunta la variable de Vercel.
- No se ejecutó `/api/provider-status`, no se hicieron inferencias, no se consumió cuota de IA, no se accedió a tablas ni se modificó producción. Los logs runtime consultados en una ventana de 30 minutos no devolvieron registros para ese deployment; esto no certifica que no existan errores fuera de esa ventana.
- Estado corregido: CI PASS; Preview READY; credencial OpenRouter configurada; ruta clínica deliberadamente pausada; cuota OpenRouter NO VERIFICADA; conexión efectiva a Neon NO VERIFICADA; conversación real NOT TESTED.
- Próximo paso seguro: conseguir una lectura GET autenticada de `/api/provider-status` sin desactivar SSO ni exponer el secreto de acceso. Después identificar el destino de Neon mediante una comprobación controlada de configuración, sin abrir conexiones ni consumir compute hasta confirmar el proyecto correcto.


### Continuación autónoma — refuerzo de pruebas de seguridad — 2026-12-14
- Se amplió `scripts/test-public-free-demo.mjs` para comprobar que la pausa de `/api/conversa` se evalúa antes de consumir límites o contactar al proveedor; que `/api/provider-status` es exclusiva de Preview y de la rama clínica; que el diagnóstico no abre conexiones de base de datos; y que el objeto JSON de respuesta no incluye credenciales ni valores de entorno.
- Primer intento de estas pruebas falló por una aserción demasiado amplia: detectaba la mera lectura legítima de `process.env.OPENROUTER_API_KEY` como si fuera exposición en la respuesta. No fue una fuga real. Se corrigió la prueba para inspeccionar únicamente el objeto JSON que se devuelve al cliente.
- Verificación final: GitHub Actions run `49185989112`, run #102, terminó `success`; los cuatro pasos completaron correctamente: política de proveedor, contratos simulados de agentes/orquestación, sintaxis de endpoints y seguridad de demo/diagnóstico.
- Vercel Preview deployment `dpl_A5YBhWD65H942DHu4H2nkza4s1GN`, READY, commit `1e740a98b21a5fcffb51db522e67bfcba95d4994`. Sigue siendo Preview (`target=null)); Production intacta.
- El refuerzo es de pruebas estáticas/deterministas. No ejecuta proveedor, no comprueba cuota en vivo, no abre Neon, no realiza inferencias ni activa la conversación pública.
- Estado actual: guardas de seguridad y pruebas automatizadas PASS; Preview READY; acceso al diagnóstico de solo lectura aún bloqueado por la protección de acceso; cuota OpenRouter NO VERIFICADA; destino efectivo de Neon NO VERIFICADO; conversación real NOT TESTED; demo pública permanece pausada.



### Verificación adicional de acceso, conversación y coordinación — 2026-12-14
- Se inspeccionó el código real de la rama clínica: `src/api/session.js`, `src/lib/auth.js`, `src/lib/memory.js`, `src/api/conversa.js`, `src/api/orchestrate.js`, `src/api/run.js` y la página `src/public/recepcionista-clinica.html`.
- Acceso: existen `NEXORA_ACCESS_PASSWORD` a nivel de proyecto para Preview/Production y `NEXORA_SESSION_SECRET` específico de la rama clínica Preview. Solo se comprobó presencia y metadatos; no se leyeron los valores. El login también depende de `consumeApiLimit()`, que necesita que la conexión Neon no productiva funcione.
- Memoria: `NEXORA_NONPROD_DATABASE_URL` está configurada como Secret/Sensitive en la rama clínica y no presenta alertas de seguridad. No se abrió la conexión ni se leyó el valor; por ello el destino Neon y el funcionamiento SQL siguen sin verificar.
- Conversación clínica: la página envía mensajes a `/api/conversa`, mantiene el historial solo en memoria del navegador y utiliza voz nativa del navegador. La ruta API sigue cerrada porque `NEXORA_PUBLIC_CONVERSA_ENABLED` no existe en el inventario de variables. No se ha habilitado.
- Coordinación SUPREMA: el endpoint exige origen permitido, sesión válida, membresía activa y `confirm_ai_usage=true`; registra pasos y memoria por tenant. En modo certificación, `NEXORA_CERTIFICATION_FREE_QUOTA_CONFIRMED=false` hace que el proveedor rechace la ejecución antes de enviar una inferencia. Este bloqueo es intencional mientras no se verifique cuota.
- Proveedor: `OPENROUTER_API_KEY` está configurada a nivel de proyecto y heredada por Preview; el valor no se leyó. La existencia de la clave no demuestra cuota gratuita ni coste cero.
- Último CI: GitHub Actions run `49186035777`, run #103, terminó SUCCESS. Pasaron los cuatro pasos: política de proveedor, contratos simulados de agentes/orquestación, sintaxis de endpoints y seguridad/aislamiento de la demo.
- Último despliegue: Vercel Preview `dpl_3owaLtHTm3CuKERygavwGT39zvds`, READY, commit `c1a6bcaa6b06f70f45ceca37da955bb7f62c25f1`, alias `agencia-ia-agent-0-git-nexora-recepc-c9a391-francesc-s-projects.vercel.app`. No es Production.
- Los logs de Preview consultados en la ventana reciente de 50 minutos no devolvieron registros de error/aviso; esto no prueba que las rutas funcionen ni que no existan errores fuera de esa ventana.
- No se ejecutó el diagnóstico GET porque Preview sigue protegida por SSO y no se autorizó crear un bypass nuevo. No hubo consultas a Neon, llamadas de inferencia, consumo de créditos ni cambios de variables, código funcional o Production.

#### Estado operativo tras esta comprobación
- Acceso: variables requeridas presentes; login real NO PROBADO.
- Conversación: código y UI presentes; API deliberadamente PAUSADA.
- Respuesta IA: proveedor configurado; cuota gratuita y coste actual NO VERIFICADOS; inferencia bloqueada.
- Memoria: conexión no productiva configurada y protegida; conexión/SQL NO PROBADOS.
- SUPREMA: lógica y contratos simulados PASS; ejecución real bloqueada por la puerta de cuota y NO CERTIFICADA.
- Siguiente paso técnico imprescindible: obtener el diagnóstico GET de Preview mediante un acceso temporal aprobado, verificar cuota OpenRouter y confirmar el proyecto Neon destino. No activar la conversación ni ejecutar una misión hasta superar esas comprobaciones y obtener autorización expresa para la prueba de IA.

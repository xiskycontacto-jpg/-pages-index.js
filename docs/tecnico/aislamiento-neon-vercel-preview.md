# Aislamiento de PostgreSQL entre Preview y Production

## Diagnóstico confirmado

En la configuración de Vercel del proyecto, las variables de conexión PostgreSQL (POSTGRES_URL, DATABASE_URL, POSTGRES_URL_NON_POOLING y otras equivalentes) están asignadas tanto a Preview como a Production. Por tanto, un deployment Preview puede acabar usando la misma base que producción.

No se deben ejecutar escrituras, migraciones ni pruebas de integración desde Preview hasta separar ambas conexiones.

## Solución aplicada en código

src/lib/memory.js resuelve la conexión según VERCEL_ENV:
- production: usa la conexión productiva ya configurada.
- preview o development: exige NEXORA_NONPROD_DATABASE_URL.
- Si falta esa variable, la operación falla cerrada.
- Si la URL no productiva apunta al mismo host y base de datos que cualquiera de las URLs productivas, aunque cambien usuario o parámetros SSL, la operación también falla. Se comparan los alias PostgreSQL de Vercel y los campos POSTGRES_HOST/POSTGRES_DATABASE.

Así, un deployment Preview no puede recurrir silenciosamente a POSTGRES_URL ni a DATABASE_URL de Production.

## Configuración pendiente en Neon/Vercel

1. En Neon, crear una rama Postgres independiente llamada nexora-preview-pr11.
2. Para no copiar datos potencialmente sensibles, crearla como schema-only branch si la opción está disponible. Si se necesita probar datos, insertar únicamente fixtures sintéticos y anonimizados.
3. Obtener la connection string de esa rama.
4. En Vercel → Project → Settings → Environment Variables, crear:
   - Key: NEXORA_NONPROD_DATABASE_URL
   - Value: connection string de nexora-preview-pr11
   - Target: Preview
   - Git branch: nexora/recepcionista-clinicas-piloto-2026-12
5. No cambiar POSTGRES_URL, DATABASE_URL ni ninguna variable de Production.
6. Crear un nuevo Preview deployment y verificar que el código selecciona la conexión no productiva.

La rama de Neon y la variable branch-scoped son recursos separados. No inventar ni reutilizar una URL productiva como valor de Preview.

## Pruebas que deben ejecutarse después

- Confirmar que Preview falla cerrado si se elimina NEXORA_NONPROD_DATABASE_URL.
- Confirmar que Preview rechaza una URL idéntica a producción.
- Ejecutar migraciones desde cero en la rama de prueba.
- Crear dos tenants sintéticos (A y B).
- Escribir una fila con A y verificar que B obtiene cero filas; repetir en sentido contrario.
- Revocar membership de A y verificar que sus consultas fallan.
- Comprobar task runs, task steps y memoria.
- Ejecutar los tests con el mismo rol de aplicación usado por la app, no con el rol administrador/migración.
- Eliminar la rama de prueba al cerrar el trabajo, si ya no se necesita.

## Coste y seguridad

Neon documenta branching copy-on-write y soporte de schema-only branching. El coste exacto depende del plan y uso; no activar servicios de pago ni ampliar planes. Confirmar que la rama está dentro de la cuota gratuita disponible antes de crearla. No copiar datos reales de pacientes ni secretos de producción.

## Referencias

- Neon: Database branching workflow primer — https://neon.com/docs/get-started/workflow-primer
- Neon: Vercel managed integration and automated preview branching — https://neon.com/docs/guides/vercel-managed-integration
- Neon: Multi-tenant apps with Row-Level Security — https://neon.com/docs/guides/rls-multi-tenant-apps
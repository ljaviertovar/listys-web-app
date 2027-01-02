# Proposal

## Why

Hoy la lectura de un recibo ocurre dentro de la petición web que sube las fotos. Eso tiene varias consecuencias:

- Las imágenes pasan por Next.js.
- Cada lectura retiene un request hasta 90 s.
- No hay cola que absorba picos.
- Un proveedor lento o caído se convierte directamente en un error para la persona.
- Las líneas se guardan con tres escrituras no atómicas: borrar, insertar y actualizar.

Para sostener picos de 100 personas por minuto sin perder recibos, sin duplicarlos y sin pasarse de cuotas ni de presupuesto, la lectura tiene que ser asíncrona, idempotente y observable. Se construirá sobre AWS: S3, SQS, Lambda y CDK.

## What Changes

- **Subida directa a S3.**
  - La persona sube de 1 a 3 fotos de un mismo recibo directamente a S3 privado, con presigned POST que impone tamaño y checksum.
  - Una barrera explícita (`uploads:complete`) encola un único trabajo por recibo.
  - Las imágenes dejan de atravesar Next.js.
- **BREAKING (producto):** el máximo de fotos por recibo baja de 5 a 3 y la posición de cada foto define su rol:
  - 1 foto: el recibo completo;
  - 2 fotos: inicio y final;
  - 3 fotos: inicio, medio y final.
- **Worker en Lambda.** Lee las páginas con un prompt por rol y las consolida en código:
  - la tienda sale del inicio o, si falta, del final;
  - la fecha sale de cualquier página, con desempate;
  - los totales salen del final;
  - las líneas solapadas se deduplican en el borde entre páginas.

  Después valida la coherencia (la suma de líneas frente al total, la moneda y la fecha) y guarda todo en una sola transacción.
- **Estados nuevos del recibo:** subida incompleta, en cola, en espera de cupo y necesita revisión, además de leyendo, leído y fallido. La pantalla se actualiza sola (Realtime) y la persona puede cerrar la app.
- **Lectura 100 % automática.** Nunca se cargan productos a mano. "Necesita revisión" dice el motivo y permite volver a leer o borrar; para cambiar las fotos se sube el recibo de nuevo.
- **Modelos.** Una cadena de modelos Gemini vía AI SDK: Hydrogen es el primario y 3.8 Flash y 3.5 Flash son los respaldos, en ese orden. OpenAI queda fuera de esta iteración. Hay un intento por modelo, circuit breaker y 3 reintentos automáticos de la cola. Después, la persona puede reintentar a mano hasta 3 veces.
- **Presupuesto de IA.** Hay una cuota por persona y día y un tope global mensual con reserva atómica antes de cada llamada. Al agotarse, el recibo queda en espera y se lee solo cuando vuelve a haber cupo.
- **Detecciones automáticas:**
  - las fotos que no son un recibo, o que contienen varios recibos, fallan con su motivo y sin gastar reintentos;
  - los posibles duplicados se marcan;
  - las fechas ambiguas quedan "por confirmar".
- **Edición acotada.** Fecha, tienda, grupo y "contar en gastos" solo se pueden editar cuando el recibo terminó de leerse correctamente.
- **Configuración por dueño.** Cada valor se define una vez, en `src/lib/config/ocr-pipeline.ts` (reglas que comparten app y worker), `workers/ocr/src/config.ts` (lectura: timeouts, modelos, reintentos y validación) y `infra/lib/ocr-settings.ts` (tamaños en AWS).
- **Migración sin cortes.** El flujo nuevo se prueba en staging, sin feature flag. La publicación a producción y la retirada del camino síncrono quedan fuera de este change. Las fotos existentes siguen en Supabase Storage.

## Capabilities

### New Capabilities
- `receipt-reading-pipeline`: lectura asíncrona de un recibo de 1–3 páginas. Cubre:
  - estados y su ciclo de vida;
  - entrega única con idempotencia;
  - roles de página y consolidación;
  - validación y motivos de revisión;
  - modelos con fallback y reintentos;
  - cuota y presupuesto;
  - recuperación de trabajos atascados;
  - detección de duplicados y de fotos que no son recibos.

### Modified Capabilities
- `receipt-scanning`:
  - el máximo baja de 5 a 3 fotos y cada una tiene un rol según su orden;
  - las fotos se pueden reordenar antes de subir;
  - la carga va directa al almacenamiento y una subida interrumpida se puede retomar.
- `store-extraction`: la tienda se busca en la primera foto y, si no está, en la última.
- `receipt-review`:
  - fecha, tienda, grupo y "contar en gastos" solo se pueden editar con el recibo leído correctamente;
  - una fecha ambigua se muestra como "por confirmar".
- `trip-receipts`: la tarjeta del recibo en el viaje representa los nuevos estados (en espera, necesita revisión, subida incompleta).

## Impact

- **API:**
  - `POST /api/v1/tickets` deja de aceptar multipart en el camino nuevo; crea el recibo y devuelve los presigned POST.
  - Nuevo `POST /api/v1/tickets/{id}/uploads:complete`.
  - `PATCH /api/v1/tickets/{id}` y `assign-group` responden 409 fuera de `completed`.
  - `retry-ocr` vuelve a encolar en lugar de leer en línea.
- **Datos:** todas las migraciones son aditivas y no borran registros.
  - Nuevos valores del enum `ocr_status`.
  - Columnas nuevas en `tickets`.
  - Tablas nuevas `ticket_pages`, `extraction_attempts`, `ocr_user_usage` y `ocr_budget_periods`.
  - RPCs de cuota, claim, presupuesto y completado transaccional.
- **Infraestructura nueva:**
  - `infra/` (AWS CDK): S3, SQS, DLQ, Lambda, EventBridge Scheduler, CloudWatch, y SSM Parameter Store (SecureString) para los secretos de las Lambdas.
  - `workers/ocr/` (Lambda Node.js/TypeScript).
  - Paquetes de un workspace pnpm.
  - Entornos staging y prod desplegados con GitHub Actions + OIDC, en la misma región que Supabase. La rama `staging` despliega staging y el merge a `main` despliega producción; staging tiene su propio proyecto de Supabase.
  - La app Next.js se despliega en Vercel: sus secretos son variables de entorno de Vercel por entorno y accede a AWS con Vercel OIDC y un rol de permisos mínimos.
- **Dependencias:** AI SDK (`ai`, `@ai-sdk/google`), AWS SDK v3 (S3, SQS, SSM), `@vercel/oidc-aws-credentials-provider` y `aws-cdk-lib`.
- **Código afectado:**
  - `src/lib/server/services/{ticket-ocr,tickets.service}.ts`;
  - `src/app/api/v1/tickets/**`;
  - `src/lib/config/{limits,ocr-pipeline}.ts`, `workers/ocr/src/config.ts` y `infra/lib/ocr-settings.ts`;
  - `supabase/functions/_shared/*`;
  - la UI de carga (`upload-ticket-form.tsx`, el escáner) y de recibo y viaje (estados y controles editables).
- **Fuera de este change:** la publicación a producción y la retirada del multipart de `POST /api/v1/tickets`, del camino síncrono de `requestTicketOcr` y de las Edge Functions `process-ticket-ocr*`.
- **Plan de referencia:** `docs/architecture/receipt-scanning-pipeline.md`.

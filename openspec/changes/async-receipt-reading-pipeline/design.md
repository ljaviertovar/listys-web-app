# Design

## Context

La motivación está en `proposal.md` (Why). Los requisitos están en los delta specs de este change. El plan de referencia, con diagramas y números de capacidad, es `docs/architecture/receipt-scanning-pipeline.md`.

Estado actual relevante:

- **Subida.** `POST /api/v1/tickets` recibe multipart, guarda en Supabase Storage (`tickets.image_paths`) y llama a `requestTicketOcr` en el mismo request: Gemini con fallback entre dos modelos (`supabase/functions/_shared/ocr-policy.ts`, `ocr-outcome.ts`).
- **Escritura no atómica.** Las líneas se guardan con `delete ticket_items` → `insert` → `update tickets`, en tres llamadas.
- **Estados.** El enum `ocr_status` solo tiene `pending | processing | completed | failed`. `expireTicketReads` marca como fallidas las lecturas viejas.
- **Estado en pantalla.** `useTicketStatus` (Realtime + polling) ya actualiza el estado en la pantalla del recibo y refresca al llegar a un estado terminal.
- **Lógica reutilizable** en `_shared`:
  - `receiptMetadataInstructions` y `RECEIPT_LINE_ITEM_INSTRUCTIONS` (prompts);
  - `parseOcrPayload` (parseo);
  - `agreeOnPurchaseDate` (consenso de fecha).

  Estos módulos no tienen dependencias y los usan Next.js y Deno.
- **Configuración.** Repartida según quién la usa en `src/lib/config/ocr-pipeline.ts` (reglas que comparten app y worker), `workers/ocr/src/config.ts` (lectura: timeouts, modelos, reintentos y validación) y `infra/lib/ocr-settings.ts` (tamaños en AWS); hoy la importa el stack de CDK.
- **Change en curso.** `edit-receipt-purchase-date` modifica `receipt-review` (corrección de fecha, `purchase_date_by_user`). Este change solo **añade** requisitos a `receipt-review` y reutiliza esa marca.

## Goals / Non-Goals

**Goals:**

- Que la lectura sobreviva a caídas de proveedores, del worker y a eventos duplicados, sin perder ni duplicar recibos.
- Concurrencia y gasto acotados y configurables desde un solo archivo.
- Una migración sin cortes y sin tocar los datos existentes.

**Non-Goals:**

- Bedrock, Step Functions, PDF, captura offline y separar varios recibos de una foto.
- Migrar las fotos existentes de Supabase Storage a S3.
- Cambiar la revisión de líneas contra la lista (`receipt-review` existente) ni el matching.

## Decisions

### 1. El recibo es la unidad de trabajo y hay una barrera explícita

El cliente crea el recibo declarando `page_count` y el `sha256` de cada foto. Después sube las páginas y llama a `POST /api/v1/tickets/{id}/uploads:complete`. La API hace `HeadObject` de cada página, pasa el recibo a `queued` y envía **un** mensaje SQS (`{ ticketId, extractorVersion }`).

- **Alternativa:** notificación S3 `ObjectCreated` → SQS por objeto. Se descarta como disparador porque llega una vez por página, puede repetirse y no sabe si faltan páginas. Habría que montar un contador en la base de datos.

### 2. SQS + Lambda, con fan-out de páginas dentro de la Lambda

Con 3 páginas como máximo, extraerlas en paralelo dentro de una invocación (`Promise.all`, `pageParallelism = 3`) basta y mantiene un solo punto de consolidación.

- **Alternativa:** Step Functions con un estado Map por página. Daría más visibilidad, pero con un fan-out tan pequeño solo añade coste y otro servicio. Queda documentado en un ADR como evolución si las páginas o los pasos crecen.

### 3. Presigned POST

S3 impone `content-length-range` (hasta `OCR_IMAGE.maxBytes`), la key exacta y el checksum SHA-256. La key es opaca: `tickets/{ticketId}/p{index}-{uploadId}.jpg`.

- **Alternativa:** un PUT presignado. No puede limitar el tamaño.

### 4. Extracción por página con prompt por rol, consolidación en código

Cada página se pide con un prompt según su rol (`full`, `start`, `middle` o `end`, de `OCR_PAGES.rolesByCount`), derivado de `receiptMetadataInstructions`. La consolidación es determinista y testeable:

- **Tienda:** de `start` o, si falta, de `end`.
- **Fecha:** candidatos de todas las páginas; desempate por la proximidad a la hora o al número de transacción; `agreeOnPurchaseDate` como consenso; marca `purchase_date_needs_confirmation`.
- **Totales:** de `end`.
- **Líneas:** deduplicación solo en el borde entre páginas consecutivas (`mergeOverlapWindowLines`).

- **Alternativa:** enviar las 3 imágenes en una sola llamada y que el modelo consolide. Sería una petición en vez de tres, pero la deduplicación quedaría opaca, un fallo obligaría a repetirlo todo y el fallback perdería granularidad.

### 5. Señal de orden dudoso

Hay orden dudoso **cuando el total aparece en una página que no es la última y la última no tiene total**. Que falte la tienda en la primera página **no** es una señal de orden: `store-extraction` exige que un recibo sin tienda se complete como "Unnamed Receipt". Esto corrige lo que decía el plan de referencia, que usaba "sin tienda en la página 1" como señal.

### 6. Persistencia: claim con lease + RPC transaccional

- `claim_ticket_extraction(ticket_id, lease_ms)` toma el recibo solo si está `queued`, o `processing` con `claimed_until` vencido.
- `complete_ticket_extraction(ticket_id, attempt_key, payload)` hace en una transacción:
  - comprueba el claim y que el recibo existe;
  - reemplaza `ticket_items`;
  - actualiza la cabecera respetando `purchase_date_by_user` y el `store_name` existente;
  - fija el estado y el motivo.
- **Clave de idempotencia:** `ticket_id + sha256 de las páginas + extractor_version`.
- El ACK a SQS ocurre solo después de la RPC.

La Lambda llama a las RPCs con supabase-js (REST/PostgREST) y un secreto de servicio limitado a las RPCs del worker.

- **Alternativa:** conexión Postgres directa por el pooler en modo transacción. Se descarta para no gestionar conexiones desde Lambdas concurrentes; si la latencia de REST resulta un problema, se reconsidera.

### 7. Reintentos y fallback

- Los modelos se piden en cadena (`OCR_MODELS`): `gemini-4-hydrogen`, `gemini-3.8-flash` y `gemini-3.5-flash`. Los Flash-Lite se descartaron: leen mal las fechas con el año al final (3.5) o devuelven JSON roto (3.1). Un intento por modelo y página, con el `attemptMs` de cada uno.
- El router pasa al siguiente modelo solo por timeout, 429, 5xx o salida inválida (`OCR_RETRIES.fallbackOn`), y se detiene al agotar `pageBudgetMs`. Nunca hay fallback por un archivo inválido o por credenciales.
- Un 503 o un 429 responden en cerca de un segundo y dejan pasar a los siguientes modelos; tras un timeout el presupuesto de la página casi nunca alcanza, y SQS reintenta el recibo.
- OpenAI queda fuera de esta iteración: su clave no tiene créditos y `gpt-4.1-mini` se retira el 14/01/2027. Todos los modelos son de Google, así que una caída total de Google no tiene segundo proveedor.
- **Alternativa:** Gemini → OpenAI. Daba diversidad de proveedor, pero se descartó por lo anterior; volver a ella exige una clave con créditos y un modelo vigente.
- Los SDK se configuran sin reintentos internos (`providerInlineRetries = 0`).
- SQS reintenta con `maxReceiveCount = 3`; la espera entre entregas es el tiempo de visibilidad fijo de la cola (no hay backoff creciente). Al agotarse, el mensaje va a la DLQ; un consumidor de la DLQ marca el recibo `failed` y dispara una alarma.
- El circuit breaker vive en memoria de cada instancia de Lambda.
  - **Alternativa:** un estado compartido en la base de datos. Más preciso entre instancias, pero añade escrituras en el camino caliente. Con concurrencia 20, la imprecisión es aceptable.
- Los fallos "no es un recibo" o "varios recibos" son terminales y no incrementan `ocr_attempts`.

### 8. Cuota y presupuesto en Postgres

- `consume_ocr_user_quota` se ejecuta al reclamar el recibo, no al crearlo. Así, un recibo sin cupo queda `paused_budget` y se lee al día siguiente sin que la persona haga nada.
- `reserve_ocr_budget(worst_case)` bloquea la fila del periodo (`SELECT … FOR UPDATE`) y rechaza si `actual + reserved + worst_case > limit`. El peor coste sale de `worstCasePageCostUsd` × páginas × modelos que podrían llamarse en el presupuesto de la página (el primario y su primer respaldo, no los tres).
- `settle_ocr_budget` concilia con los tokens reales de `extraction_attempts`.

### 9. Estados

`ALTER TYPE ocr_status ADD VALUE` para `pending_upload`, `queued`, `needs_review` y `paused_budget`. `pending` y `processing` se mantienen para el camino síncrono hasta su retirada.

- La UI amplía `TicketStatus` y `ticket-status-chip`.
- `useTicketStatus` trata `completed`, `needs_review` y `failed` como terminales.
- `expireTicketReads` deja de actuar sobre los recibos del camino nuevo: ahí la recuperación es del reconciliador.
- **Subidas abandonadas.** El plazo se cuenta desde `created_at` del recibo en `pending_upload`: a los 5 días (`OCR_UPLOAD.warnAfterMs`) la app muestra el aviso en su tarjeta y a los 7 (`OCR_UPLOAD.abandonAfterMs`) el reconciliador elimina las fotos de S3 y luego la fila del recibo. Las dos constantes viven en `src/lib/config/ocr-pipeline.ts` para que la app y el worker usen el mismo valor. Las fotos se borran primero: si S3 falla, el recibo se conserva y se reintenta en la siguiente pasada, así que nunca queda una foto sin dueño. Solo se borran recibos en `pending_upload` de la nueva ruta (`image_storage = s3`), que no tienen líneas ni total; los demás estados no se tocan. El reconciliador necesita `s3:DeleteObject` sobre `tickets/*`. Una persona puede tener como máximo 3 recibos en `pending_upload` (`OCR_UPLOAD.maxPendingPerUser`); un cuarto se rechaza con `409 LIMIT_EXCEEDED`. Los enlaces de subida duran 5 minutos: `POST /api/v1/tickets/{id}/uploads` devuelve otros nuevos solo para las páginas que faltan o llegaron dañadas.

### 10. Guard de edición

`updateTicket` y `assignTicketToGroup` añaden `.eq('ocr_status', 'completed')` y, si la actualización no afecta filas porque el recibo existe en otro estado, responden 409 `CONFLICT`. Es el mismo patrón de actualización condicional que ya usa el servicio. La UI deshabilita los controles según el estado.

### 11. Código compartido y empaquetado

- `pnpm-workspace.yaml` gana `packages: ['infra', 'workers/*']`.
- El worker importa `supabase/functions/_shared/*` y `src/lib/config/ocr-pipeline.ts` con rutas relativas y se empaqueta con esbuild (`NodejsFunction` de CDK). Por eso esos módulos deben seguir sin dependencias, válidos para Deno y para Node.
- La lógica de consolidación y validación vive en `_shared` (p. ej. `receipt-consolidation.ts`) para que la usen tanto el worker como el modo sombra.
- **CDK deriva de `infra/lib/ocr-settings.ts` y `workers/ocr/src/config.ts`** el timeout de la Lambda, el visibility timeout, `maxReceiveCount`, la concurrencia máxima del event source mapping y el schedule del reconciliador.

### 12. Fotos y orígenes

- `tickets.image_storage` (`supabase` | `s3`, por defecto `supabase`).
- `getTicketImageUrls` firma URLs de Supabase Storage o de S3 (GET presignado corto) según el origen.
- Borrar un recibo borra sus objetos S3. Borrar la cuenta hace lo mismo en cascada mediante el prefijo del recibo.

### 13. Publicación

- No hay feature flag ni rollout gradual: el flujo nuevo se prueba en staging y, confirmado, se publica de una vez a producción con el merge de `staging` a `main`.
- Revertir es revertir el merge. Los recibos que ya se crearon en S3 siguen leyéndose por la cola.

### 14. Estrategia de tests (gate de AGENTS.md, una capa por regla)

| Regla | Consecuencia del gate | Capa |
|---|---|---|
| Claim, idempotencia y completado atómico (no duplicar ni dejar líneas parciales) | 3 (idempotencia) y 1 (corrupción) | Integración contra Postgres local de las RPCs: entrega doble y fallo a mitad |
| Reserva de presupuesto concurrente (nunca pasar el tope) | 2 (dinero) y 3 (concurrencia) | La misma integración de RPCs: reservas en paralelo |
| Consolidación y validación de la suma frente al total | 2 (totales mal calculados) | Unitario en `_shared` |
| Subida: tamaño, checksum y propiedad del recibo en presigned POST / `uploads:complete` | 1 (datos y subidas) | Unitario del servicio |
| Edición solo en `completed` (409) | 1 (corrupción por edición concurrente) | Unitario del servicio |
| Subir un recibo de 3 fotos y verlo leído | 5 (journey de recibo) | 1 E2E Playwright contra staging o local |

- Presupuesto del change: 1 E2E/integración y 3 unitarios por capacidad.
- No se testean copy, estados visuales, etiquetas Start, Middle y End ni lectura de configuración.
- `infra/lib/tests/ocr-settings.test.ts`, creado antes de este change, se recorta al invariante de la cadena de timeouts (consecuencia 3: el visibility timeout tiene que superar al worker para que SQS no reentregue trabajo vivo). Se eliminan los casos que solo leen valores de configuración y se añade su línea `// Protects:`.

### 15. Secretos y acceso a AWS

**Lambdas (worker, consumidor de la DLQ y reconciliador):**

- Las API keys de Gemini y la key del worker de Supabase son parámetros **SSM Parameter Store `SecureString`** (tier Standard, key KMS `alias/aws/ssm`) bajo `/listys/{env}/ocr/*`.
- Se crean a mano por entorno, fuera de CDK, para que el valor nunca pase por el despliegue ni quede en la plantilla. CDK solo concede a cada Lambda `ssm:GetParameter` sobre su prefijo.
- Cada Lambda lee sus parámetros en el cold start y los guarda en memoria.
- **Alternativa:** Secrets Manager. Se descarta porque cobra por secreto y su ventaja (la rotación automática) no aplica a API keys de terceros.
- **Alternativa:** variables de entorno de la Lambda. Se descarta porque el valor viajaría por el despliegue y quedaría visible en la consola y en la plantilla.

**App Next.js (Vercel):**

- Los secretos de la app son variables de entorno de Vercel: Preview corresponde a staging y Production a prod.
- El acceso a AWS usa **Vercel OIDC** (`@vercel/oidc-aws-credentials-provider`): un identity provider IAM `https://oidc.vercel.com/<team>` y un rol por entorno cuya confianza se restringe al proyecto y al entorno de Vercel.
- El rol tiene permisos mínimos:
  - `s3:PutObject` sobre `tickets/*`, para firmar el presigned POST;
  - `s3:GetObject`, para `HeadObject` y el GET firmado de las fotos;
  - `s3:DeleteObject` y `s3:ListBucket` limitado al prefijo `tickets/`, para borrar un recibo o una cuenta;
  - `sqs:SendMessage` sobre la cola.
- La región, el ARN del rol, el bucket y la URL de la cola no son secretos: son variables de Vercel que salen de los outputs de CDK.
- Un presigned POST firmado con credenciales temporales deja de valer cuando expira la sesión, así que la duración de la sesión del rol debe superar `OCR_UPLOAD.presignTtlMs`.
- **Alternativa:** un usuario IAM con access key guardada en Vercel. Se descarta por ser una clave de larga duración.

### 16. Ambientes y flujo de despliegue

Un solo repositorio y un solo código. Lo que separa los ambientes es la rama que dispara el despliegue y la configuración de cada uno.

| | Staging | Producción |
|---|---|---|
| Rama | `staging` | `main` |
| App (Vercel) | Preview de la rama `staging`, con dominio propio | Production |
| Infra y Lambdas (GitHub Actions) | `cdk deploy -c env=staging` al hacer push | `cdk deploy -c env=prod` al hacer merge |
| Cuenta de AWS, parámetros y roles | Propios | Propios |
| Proyecto de Supabase | Propio | El actual |

- Flujo: rama de trabajo → `staging` (probar) → `main` (publicar).
- Staging usa **su propio proyecto de Supabase alojado**. Con una sola base de datos, el worker de staging escribiría sobre datos reales y las migraciones no se podrían probar antes.
- Supabase local sigue siendo el entorno de desarrollo. No sirve como staging porque ni las Lambdas ni Vercel pueden llegar a él.
- Vercel y GitHub Actions despliegan al mismo tiempo y sin orden garantizado, así que cada cambio entre la app y las Lambdas debe ser compatible con la versión anterior.
- Las migraciones se aplican a mano en producción antes del merge, tras revisar que no borran registros.
- El despliegue automático a producción no pide aprobación: el control es el merge a `main`.
- **Alternativa:** dos repositorios. Se descarta porque el código divergiría y lo probado no sería lo publicado.

## Risks / Trade-offs

- [Cuotas y latencia de los proveedores: son el cuello de botella real] → Concurrencia acotada (20), fallback, circuit breaker, alarma por la edad del mensaje más antiguo; ajustar con k6 (el cálculo estima ~25 workers en el pico).
- [Latencia Lambda → Supabase] → Misma región que Supabase; pocas llamadas por recibo (claim, reserva, completar, conciliar).
- [Circuit breaker por instancia, no global] → Aceptado con concurrencia baja; se revisa si la tasa de fallback lo pide.
- [Dos orígenes de fotos durante un tiempo] → Se resuelve con `image_storage`; no hay migración de datos.
- [jscanify y OpenCV.js pesan varios MB] → Carga diferida; si no se detectan bordes, se usa la foto original reducida.
- [Coste de tres modelos con precios distintos] → Presupuesto con reserva sobre el peor caso; precios en la configuración y verificados antes de prod. Los Gemini 3.x Flash y Hydrogen usan la tarifa estándar (1,50 / 7,50 USD por millón de tokens), no la promocional que vence el 31/12/2026.
- [Sin reintento de calidad] → Una lectura dudosa va directo a `NEEDS_REVIEW`, sin segunda llamada al modelo. Se reevalúa con el conjunto de oro, cuando se sepa cuántas lecturas son dudosas y cuánto costaría reintentarlas.
- [Todos los modelos son del mismo proveedor] → Un fallo general de Google deja los recibos en reintento de SQS y luego en la DLQ; se acepta en esta iteración.
- [Change `edit-receipt-purchase-date` todavía sin archivar] → Este change solo añade requisitos a `receipt-review`; se archiva después de aquel, o se rebasa el delta si cambia.
- [Prompt injection en el texto del recibo] → Salida validada con Zod y sin tools.
- [Romper el flujo actual durante la migración] → Prueba completa en staging antes de publicar; migraciones aditivas; retirada del camino síncrono solo tras confirmar el flujo nuevo en producción.

## Migration Plan

1. Migraciones aditivas: valores de enum, columnas, tablas, RPCs y RLS. Se revisa explícitamente que no borren registros.
2. Crear a mano los parámetros `SecureString` del entorno. Desplegar `infra/` en staging (S3, SQS, DLQ, Lambdas, Scheduler, alarmas, rol de Vercel OIDC) con GitHub Actions + OIDC. Configurar en Vercel las variables del entorno con los outputs del stack.
3. Endpoints nuevos y worker en staging; probar de punta a punta ahí, incluida la comparación con el golden set (precisión, latencia, coste).
4. Publicar: merge de `staging` a `main`, con las migraciones ya aplicadas a mano en producción. El flujo nuevo queda activo para todos; vigilar los SLO y la tasa de `needs_review`.
5. Retirar el multipart, el camino síncrono y las Edge Functions `process-ticket-ocr*`. Actualizar `docs/architecture/architecture.md`, `docs/reference/api-v1.md` y `docs/reference/limits.md`.

**Rollback:** revertir el merge. Las migraciones aditivas no se revierten. Los recibos ya encolados terminan por la cola.

## Open Questions

- La región exacta del proyecto de Supabase (se confirma en el dashboard antes del primer despliegue).
- El precio de `gemini-3.5-flash`, que no figura en la página de precios de Google, y el volver o no a incluir OpenAI.
- El ajuste de los umbrales (confianza, tolerancia, concurrencia, SLO) con los evals y la prueba de carga.

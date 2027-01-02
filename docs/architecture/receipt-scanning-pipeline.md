# Plan: lectura asíncrona de recibos sobre AWS

**Fecha:** 4 de diciembre de 2026 · **Estado:** plan aprobado, no implementado · **Sustituye a:** "Plan de implementación: Receipt Scanning de Listys" (borrador del 4/12/2026)

Este documento describe un cambio planificado. No describe el comportamiento actual: ese vive en
[architecture.md](architecture.md) y en la [referencia de implementación](../reference/implementation-status.md).

---

## 1. Contexto y objetivo

Hoy la lectura de recibos es **síncrona dentro de Next.js**:

- Las fotos llegan en multipart a `POST /api/v1/tickets` (`maxDuration = 120`) y se guardan en Supabase Storage.
- `requestTicketOcr` (`src/lib/server/services/ticket-ocr.ts`) llama a Gemini dentro de ese mismo request.

Esto tiene límites:

- Una petición web retiene cada lectura hasta 90 s.
- Las imágenes atraviesan el servidor web.
- No hay cola que absorba picos.
- Un fallo del proveedor se convierte en un error para el usuario.
- Los resultados se guardan en tres escrituras no atómicas (borrar líneas → insertar → actualizar el ticket).

**Objetivo:** un pipeline **asíncrono, idempotente, observable y con coste acotado** sobre AWS, en el que:

- el usuario sube de 1 a 3 fotos de un recibo, puede cerrar la app y ve el resultado al volver;
- la carga pico de 100 usuarios/min se absorbe sin perder trabajos ni exceder cuotas o presupuesto;
- toda la extracción es automática con IA.

Además, es un proyecto demostrable de diseño de sistemas: colas, idempotencia, backpressure, recuperación, coste y migración sin downtime.

## 2. Principios y alcance

1. **Un ticket = un recibo, de 1 a 3 fotos ordenadas.** La posición de la foto define su rol.
2. **100 % automático.** No hay carga manual de productos en ningún caso. Si algo es dudoso, el usuario hace una acción que dispara otra lectura automática (reordenar, añadir o reemplazar una foto, volver a leer) o confirma un dato marcado.
3. **Las imágenes nunca atraviesan Next.js.** El cliente sube directo a S3.
4. **Persistir antes de confirmar.** Un mensaje de la cola solo se confirma (ACK) cuando el estado final está guardado.
5. **Duplicar un evento nunca duplica un recibo.** El worker y la persistencia son idempotentes.
6. **Cada valor de configuración se define una vez:** `src/lib/config/ocr-pipeline.ts` (reglas que comparten app y worker), `workers/ocr/src/config.ts` (lectura: timeouts, proveedores, reintentos y validación) y `infra/lib/ocr-settings.ts` (tamaños en AWS).

**Fuera del MVP:** PDF, captura offline (IndexedDB), separar varios recibos de una misma foto, Bedrock y migrar las fotos existentes.

## 3. Decisiones

| Tema | Decisión | Por qué |
|---|---|---|
| Unidad de trabajo | Ticket de 1–3 páginas; **un mensaje SQS por ticket** | Las páginas solo tienen sentido juntas (cabecera, líneas, totales). Procesarlas sueltas rompería la consolidación. |
| Disparador | El cliente llama a `uploads:complete`; la API verifica las páginas en S3 y encola | Es una barrera explícita de "todas subidas". El evento S3 llega por objeto y no sabe si faltan páginas. |
| Subida | **Presigned POST** con `content-length-range` y checksum SHA-256 | Un PUT presignado no puede imponer el tamaño máximo. |
| Modelos | **Gemini 4 Hydrogen (primario) → 3.8 Flash → 3.5 Flash**, vía AI SDK | Hydrogen fue el único que leyó bien todas las fechas de los recibos de prueba. Los respaldos van del más exacto al menos exacto; los Flash-Lite se descartaron porque leen mal las fechas con el año al final. OpenAI queda fuera de esta iteración (su clave no tiene créditos y `gpt-4.1-mini` se retira en enero de 2027). Bedrock queda fuera por ahora (Gemini no está en Bedrock). |
| Reintentos | SQS es dueño de los reintentos; los proveedores no reintentan internamente | Un SDK que reintenta solo paga dos veces la misma página. |
| Presupuesto | Cuota por usuario/día + tope global mensual (USD 10) | El riesgo real es el abuso de un solo usuario; el tope global es un kill-switch. |
| Estado al cliente | Supabase Realtime sobre `tickets`, con polling como fallback | Ya está en el stack y evita hacer polling continuo. |
| Fotos existentes | Se quedan en Supabase Storage; los tickets nuevos usan S3 (`image_storage`) | No hace falta migrar datos ni asumir ese riesgo. |
| Código | `infra/` (CDK) y `workers/ocr/` (Lambda) en este repo, como paquetes del workspace de pnpm | Comparten la configuración y los esquemas sin publicar paquetes. |
| Región | La misma que el proyecto de Supabase | Menor latencia de Lambda a la base de datos. |
| Entornos | Staging (rama `staging`) + prod (`main`), cada uno con su cuenta de AWS y su proyecto de Supabase; la infra se despliega con GitHub Actions + OIDC y la app en Vercel, que accede a AWS con Vercel OIDC | No hay claves de larga duración; la carga se prueba en staging sin tocar datos reales. |

## 4. Arquitectura

```mermaid
flowchart LR
  subgraph Client["Cliente Next.js (móvil)"]
    C[Cámara / galería] --> S[jscanify + OpenCV.js<br/>carga diferida]
    S --> O[Web Worker:<br/>resize 2000px, JPEG 0.8,<br/>quita EXIF/GPS]
  end
  API[Next.js Route Handlers<br/>/api/v1/tickets]
  DB[(Supabase Postgres<br/>RLS + RPCs)]
  RT[Supabase Realtime]
  S3[(S3 privado<br/>cifrado, lifecycle)]
  Q[SQS Standard] --> L[Lambda worker<br/>concurrencia acotada]
  Q -. 3 entregas fallidas .-> DLQ[SQS DLQ + alarma]
  SCH[EventBridge Scheduler] --> REC[Lambda reconciliador]
  L --> R[Router: cadena de modelos Gemini<br/>circuit breaker + budget]
  R --> G[Gemini API]
  O -->|1 crear ticket| API
  API -->|presigned POST x N| O
  O -->|2 POST directo| S3
  O -->|3 uploads:complete| API
  API -->|HeadObject| S3
  API -->|1 msg/ticket| Q
  API --> DB
  L -->|GetObject| S3
  L -->|claim / RPC transaccional| DB
  REC --> DB
  REC --> Q
  DB --> RT --> Client
```

| Componente | Responsabilidad |
|---|---|
| Cliente | Captura, recorte, reducción, orden de páginas (miniaturas Inicio / Medio / Final), subida directa y estado en vivo |
| Next.js API | Auth, validación Zod, cuota de usuario, creación del ticket, presigned POST, barrera `uploads:complete`, lectura de estado |
| S3 | Fotos privadas con keys opacas (`tickets/{ticketId}/p{index}-{uploadId}.jpg`), sin PII en la key |
| SQS + DLQ | Buffer durable; solo lleva IDs, nunca binarios |
| Lambda worker | Claim, extracción por página, consolidación, validación y persistencia atómica |
| Reconciliador | Reenvía a la cola los recibos atascados (duplicar un mensaje es inofensivo: el claim lo ignora), reanuda `PAUSED_BUDGET` solo mientras el presupuesto del mes tenga hueco y elimina las subidas que llevan 7 días en `PENDING_UPLOAD` (primero las fotos de S3, después el recibo). Solo toca recibos de la nueva ruta (`image_storage = s3`) |
| Consumidor de la DLQ | Marca como fallido el recibo con un mensaje aprobado y libera su reserva de presupuesto; si él mismo falla, el mensaje se queda en la DLQ |
| Supabase | Fuente de verdad del estado, RLS por `user_id`, RPCs transaccionales y Realtime |

## 5. Flujo

```mermaid
sequenceDiagram
  actor U as Usuario
  participant C as Cliente
  participant API as Next.js API
  participant DB as Supabase
  participant S3 as S3
  participant Q as SQS
  participant L as Lambda
  participant AI as Gemini
  U->>C: 1–3 fotos ordenadas
  C->>C: Recorte, resize, sin EXIF, hash
  C->>API: POST /api/v1/tickets {page_count, sha256[]}
  API->>DB: Cuota de usuario + ticket PENDING_UPLOAD + ticket_pages
  API-->>C: ticket_id + N presigned POST
  par por página
    C->>S3: POST directo (tamaño y checksum)
  end
  C->>API: POST /api/v1/tickets/{id}/uploads:complete
  API->>S3: HeadObject x N
  API->>DB: QUEUED
  API->>Q: {ticket_id, extractor_version}
  C-->>U: "Subido. Leyendo…" (puede cerrar la app)
  Q->>L: Mensaje
  L->>DB: claim_ticket_extraction (lease)
  L->>DB: reserve_ocr_budget
  par por página
    L->>S3: GetObject
    L->>AI: Extracción por rol
  end
  L->>L: Zod + consolidación + reglas
  L->>DB: complete_ticket_extraction (1 transacción)
  L->>DB: settle_ocr_budget
  L-->>Q: ACK
  DB-->>C: Realtime: COMPLETED / NEEDS_REVIEW / FAILED
```

## 6. Lectura del recibo

### 6.1 Roles de página

| Fotos | Página 1 | Página 2 | Página 3 |
|---|---|---|---|
| 1 | completo | — | — |
| 2 | inicio | final | — |
| 3 | inicio | medio | final |

Qué se pide en cada rol (prompts versionados en `OCR_EXTRACTOR.promptVersion`):

- **Inicio:** comercio, fecha (si aparece) y líneas.
- **Medio:** solo líneas.
- **Final:** líneas, subtotal, impuestos, descuentos, total y fecha (si aparece).
- **En todas:** la fecha con su texto de evidencia, la moneda ISO 4217 y un indicador de "no es un recibo" o "hay varios recibos". Todas las páginas devuelven además un total **solo si está impreso en esa foto**: así la consolidación detecta un total en una página que no es la última (orden dudoso). Si una sola página marca "no es un recibo" o "hay varios recibos", el recibo completo falla con ese motivo.

Los prompts están en `supabase/functions/_shared/receipt-page-prompts.ts` y la consolidación en `receipt-consolidation.ts`. Los prompts piden devolver solo productos, tienda, fecha y montos (subtotal, impuesto, descuentos, total) con la moneda, y nunca números de tarjeta, cuenta o fidelidad, teléfonos ni direcciones. El país se pasa como código ISO de dos letras; cualquier otro texto se ignora para que un dato del perfil no pueda colar instrucciones en el prompt.

Se le pasa al modelo el país del usuario como pista para interpretar números (`1.234,56` frente a `1,234.56`) y fechas (DD/MM frente a MM/DD).

### 6.2 Consolidación (en código, no en el LLM)

- **Comercio:** de la página 1; si no aparece, de la última.
- **Fecha:** se juntan los candidatos de todas las páginas y se concilian con `agreeOnPurchaseDate`.
  - Si coinciden, o solo hay uno, se usa.
  - Si hay varias fechas, gana la que está junto a la hora o al número de transacción. Si sigue siendo ambigua, se guarda la mejor candidata con `purchase_date_needs_confirmation = true` y el ticket queda `COMPLETED`.
  - Sin candidatos, la fecha queda `null`. Nunca se usa la fecha de subida.
  - Se respeta `purchase_date_by_user`.
- **Totales:** de la última página.
- **Líneas:** se concatenan en orden de página. Solo se deduplican en el borde entre páginas consecutivas (`mergeOverlapWindowLines`), comparando nombre normalizado y precio.

### 6.3 Validación

| Regla | Si falla |
|---|---|
| El esquema Zod versionado se cumple (ilegible = `null`; nunca se inventa ni se confunde cero con ausencia) | `NEEDS_REVIEW` (no hay reintento de calidad en esta iteración) |
| Suma de líneas ± descuentos e impuestos ≈ total (`max(0.02, 1 %)`) | `NEEDS_REVIEW` "faltan líneas entre fotos" |
| La página 1 tiene comercio y la última tiene total (señal de orden; la fecha no cuenta) | `NEEDS_REVIEW` "orden de fotos dudoso" |
| La fecha no es futura (+1 día de margen) ni tiene más de 365 días | La fecha queda marcada para confirmar |
| Moneda coherente con el país o el comercio | `NEEDS_REVIEW` |
| Confianza ≥ 0.7 | `NEEDS_REVIEW` |
| "No es un recibo" o "varios recibos" | `FAILED` con motivo; **no consume** reintentos del usuario |
| Mismo hash de foto, o mismo comercio + fecha + total que otro ticket | Se completa y se marca `possible_duplicate_of`; el usuario decide |

## 7. Estados

```mermaid
stateDiagram-v2
  [*] --> PENDING_UPLOAD
  PENDING_UPLOAD --> QUEUED: uploads:complete verificado
  PENDING_UPLOAD --> [*]: abandonado 7 días (se eliminan fotos y recibo)
  QUEUED --> PROCESSING: claim
  PROCESSING --> COMPLETED: válido y persistido
  PROCESSING --> NEEDS_REVIEW: dudoso o incoherente
  PROCESSING --> QUEUED: fallo temporal (reintento SQS)
  PROCESSING --> PAUSED_BUDGET: sin cuota o presupuesto
  PAUSED_BUDGET --> QUEUED: hay cupo (reconciliador)
  PROCESSING --> FAILED: no es recibo / reintentos agotados
  NEEDS_REVIEW --> QUEUED: reordenar, añadir foto o volver a leer
  FAILED --> QUEUED: reintento manual (máx. 3)
```

| Estado | Lo que ve el usuario | Editable (fecha, tienda, grupo, gastos) |
|---|---|---|
| `PENDING_UPLOAD` | "Subida incompleta", con botón para reintentar las páginas que faltan. Desde el día 5 avisa de que se eliminará en 48 horas | No |
| `QUEUED` / `PROCESSING` | "Leyendo…"; solo lectura, con opción de cancelar | No |
| `PAUSED_BUDGET` | "En espera, se leerá automáticamente" | No |
| `NEEDS_REVIEW` | Motivo + acción (reordenar, añadir foto, volver a leer) | No |
| `FAILED` | Motivo; reintento manual si quedan intentos | No |
| `COMPLETED` | Resultado; avisos de fecha por confirmar o posible duplicado | **Sí** |

- Los productos, los precios y el total nunca son editables.
- La DLQ es un estado operacional, no del usuario. Un mensaje que llega a la DLQ deja el ticket en `FAILED` y dispara una alarma.
- `RETRY_WAIT` no se guarda en la base de datos: lo gestiona SQS.

## 8. Datos

Todos los cambios son aditivos. No se borra ni se reescribe ningún registro existente.

| Cambio | Detalle |
|---|---|
| Enum `ocr_status` | `ADD VALUE` `pending_upload`, `queued`, `needs_review`, `paused_budget` (los valores actuales se conservan) |
| `tickets` (columnas nuevas) | `image_storage` (`supabase` \| `s3`, por defecto `supabase`), `page_count`, `review_reason`, `purchase_date_needs_confirmation`, `possible_duplicate_of`, `currency`, `extractor_version`, `claimed_until` |
| `ticket_pages` | `ticket_id`, `page_index` (1–3), `role`, `object_key` (único), `size_bytes`, `sha256`, `uploaded_at`; `UNIQUE(ticket_id, page_index)` |
| `extraction_attempts` | `ticket_id`, `provider`, `model`, `outcome`, `input_tokens`, `output_tokens`, `cost_usd`, `latency_ms`, `created_at` |
| `ocr_user_usage` | `user_id`, `day`, `tickets`; `UNIQUE(user_id, day)` |
| `ocr_budget_periods` | `period`, `reserved_usd`, `actual_usd`, `limit_usd` |

RPCs (`SECURITY DEFINER` con permisos mínimos; solo el rol del worker puede ejecutar las de proceso):

- `consume_ocr_user_quota(user_id)`: cuenta de forma atómica contra `ticketsPerUserPerDay`.
- `claim_ticket_extraction(ticket_id, lease_ms)`: solo reclama un ticket en `QUEUED`, o en `PROCESSING` con el lease vencido.
- `reserve_ocr_budget(cost)` / `settle_ocr_budget(reserved, actual)`: bloqueo por fila del periodo; nunca permiten que lo gastado más lo reservado supere el límite.
- `complete_ticket_extraction(ticket_id, attempt_key, payload)`: en una sola transacción comprueba el claim y que el ticket exista, reemplaza las líneas, actualiza la cabecera sin pisar los campos del usuario y fija el estado.

**Clave de idempotencia:** `ticket_id + sha256 de las páginas + extractor_version (prompt + esquema)`.

- RLS: el usuario solo lee lo suyo.
- El worker usa un secreto de backend con alcance mínimo y se conecta mediante el pooler de Supabase en modo transacción (o REST), nunca con conexiones directas sin pool.

## 9. Proveedores, reintentos y fallback

```mermaid
flowchart TD
  A[Mensaje SQS] --> B{¿claim posible?}
  B -->|No: ya hecho o en curso| ACK[ACK]
  B -->|Sí| V[Validar objetos: tamaño, magic bytes, sha256]
  V -->|Inválido| F[FAILED] --> ACK
  V --> BU{¿reserva de presupuesto?}
  BU -->|No| P[PAUSED_BUDGET] --> ACK
  BU -->|Sí| G[Modelo 1 (Hydrogen): 1 intento]
  G -->|timeout / 429 / 5xx / JSON inválido| CB{¿queda otro modelo,<br/>presupuesto de página, circuito cerrado y financiado?}
  CB -->|Sí| O[Siguiente modelo de la cadena: 1 intento]
  CB -->|No| RT[Error: SQS reentrega tras el tiempo de visibilidad]
  G -->|OK| Z[Zod + consolidación + reglas]
  O -->|OK| Z
  O -->|Falla| RT
  Z -->|Válido| C[COMPLETED] --> ACK
  Z -->|Dudoso| NR[NEEDS_REVIEW] --> ACK
  RT -->|3 entregas| DLQ[DLQ → FAILED + alarma]
```

- Un intento por modelo y por página, con el límite `attemptMs` de cada uno; nunca llamadas en paralelo al mismo modelo para la misma página. El router se detiene al agotar `pageBudgetMs` (70 s): un 503 o 429 responde en un segundo y deja pasar a los siguientes modelos; tras un timeout, el resto lo reintenta SQS.
- **Nunca hay fallback** por un error de permisos, una API key inválida o un archivo inválido.
- Circuit breaker por modelo: tras 5 fallos seguidos, se abre durante 60 s.
- Si la Lambda recibe varios mensajes a la vez, usa partial batch response (aunque el tamaño de lote es 1).
- Fallo definitivo: 3 entregas automáticas y después `FAILED`; el usuario puede reintentar manualmente hasta 3 veces.

## 10. Presupuesto y cuotas

- **Antes de cada llamada:** se reserva de forma atómica el **peor coste** de la página (`worstCasePageCostUsd`). Después se concilia con los tokens reales.
- **Cuota por usuario:** 20 tickets/día; se comprueba al crear el ticket.
- **Tope global:** USD 10/mes, con alertas al 50, 80 y 100 %. Al agotarse, los tickets pasan a `PAUSED_BUDGET` y se leen solos en el siguiente periodo.
- Los precios por modelo viven en la configuración y **se verifican antes de producción**: los de Gemini 3.6 y 3.8 Flash son promocionales hasta el 31/12/2026 y pasan al doble (1,50 / 7,50 USD) el 1/1/2027; la configuración ya usa la tarifa estándar.

## 11. Capacidad

| Magnitud | Valor |
|---|---|
| Pico de llegada | 100 usuarios/min = **1,67 tickets/s** en la cola |
| Imágenes en el peor caso | 300/min = 5 img/s |
| Entrada a S3 tras la reducción (~300–800 KB por foto) | ≈ 2–4 MB/s (10 MB es el tope de validación, no el tamaño de diseño) |
| Concurrencia para igualar las llegadas (≈ tickets/s × duración) | 1,67 × ~15 s ≈ **25 workers** antes de margen |
| Concurrencia configurada | `workerMaxConcurrency = 20`; se ajusta con la cuota del proveedor y la prueba de carga |

- SQS amortigua ráfagas, pero **no aumenta el throughput**. Para que la cola no crezca, el ritmo de procesamiento μ tiene que superar el ritmo sostenido de llegada λ.
- Limitar la concurrencia protege las cuotas de los proveedores y el coste, a cambio de más espera en los picos.
- El cuello de botella real es la cuota y la latencia del proveedor de IA, no S3.

## 12. Seguridad y privacidad

- **S3:** bucket privado, cifrado SSE-S3 o SSE-KMS, solo TLS, CORS limitado al origen de la app, Block Public Access activado.
- **Subida:** presigned POST con 5 min de vida, rango de tamaño, prefijo de key fijo y checksum. El worker vuelve a validar los magic bytes; nunca confía en el MIME declarado.
- **Datos personales:** el cliente quita EXIF/GPS antes de subir. Las keys son opacas, sin nombres ni PII.
- **Logs:** nunca fotos, URLs firmadas, tokens ni texto del recibo. Solo `ticket_id` y métricas.
- **Salida del modelo:** se trata como no confiable (prompt injection dentro del recibo). Se valida con Zod y el modelo no tiene acceso a tools.
- **IAM:** permisos mínimos por función. Las API keys de las Lambdas (Gemini, OpenAI y la key del worker de Supabase) están en SSM Parameter Store (`SecureString`); los secretos de la app, en variables de entorno de Vercel.
- **Retención:** las fotos se conservan mientras exista el ticket. Borrar el ticket o la cuenta borra las fotos en cascada. Una subida que se queda en `PENDING_UPLOAD` se avisa a los 5 días y se elimina a los 7: el reconciliador borra primero las fotos de S3 y después el recibo.
- **Edición:** el servidor solo acepta cambios de fecha, tienda, grupo y gastos si el ticket está `COMPLETED` (si no, responde 409), además de RLS.

## 13. Observabilidad y SLO

| SLO / alarma | Objetivo |
|---|---|
| p95 de tiempo hasta el resultado (`uploads:complete` → estado final) | ≤ 30 s |
| Edad del mensaje más antiguo en SQS | ≤ 2 min |
| Mensajes en la DLQ | 0; alarma con 1 o más |
| Tasa de `NEEDS_REVIEW` | Se mide contra el golden set; alarma si se dispara |
| Tasa de fallback entre modelos / circuito abierto | Alarma si es sostenida |
| Gasto del periodo | Alertas al 50, 80 y 100 % |
| Errores y throttles de la Lambda, tickets atascados | Alarma |

- `ticket_id` sirve de correlation id en la API, la metadata de S3, el mensaje de SQS y los logs estructurados de la Lambda.
- Métricas con CloudWatch EMF, trazas con X-Ray y un dashboard por entorno.
- Namespace `Listys/Ocr` (`workers/ocr/src/metrics.ts`): `ReceiptsCompleted`, `ReceiptsNeedsReview`, `ReceiptsFailed`, `ReceiptsPaused`, `ReceiptsRetried`, `TimeToResultMs` (desde que el mensaje entra en la cola), `PagesRead`, `PagesWithFallback`, `ReceiptCostUsd`, `CircuitOpened` (también por `Model`) y `BudgetUsedPercent`, que mide el reconciliador cada 5 minutos porque solo la base de datos suma el mes. Las líneas no llevan fotos, enlaces firmados ni texto del recibo.
- Alarmas añadidas a las de la DLQ, la cola, los errores y los throttles: `CircuitOpen` y `Budget50Percent`, `Budget80Percent` y `Budget100Percent` (umbrales de `OCR_BUDGET.alertThresholds`). La tasa de `NEEDS_REVIEW` y la de fallback solo se muestran en el dashboard hasta fijar su umbral con el golden set.
- Runbooks: DLQ y redrive, proveedor caído, presupuesto agotado, tickets atascados.

## 14. Configuración

Los valores están repartidos según quién los usa. Las importaciones van en un solo sentido (`infra` → `workers` → `src`):

- [`src/lib/config/ocr-pipeline.ts`](../../src/lib/config/ocr-pipeline.ts): `OCR_PAGES`, `OCR_IMAGE`, `OCR_UPLOAD`, `OCR_USER_RETRIES`, `OCR_BUDGET`.
- [`workers/ocr/src/config.ts`](../../workers/ocr/src/config.ts): `OCR_TIMEOUTS`, `OCR_MODELS`, `OCR_EXTRACTOR`, `OCR_RETRIES`, `OCR_CIRCUIT_BREAKER`, `OCR_PROCESSING`, `OCR_VALIDATION`.
- [`infra/lib/ocr-settings.ts`](../../infra/lib/ocr-settings.ts): `OCR_QUEUE` (visibility timeout = 6 × el timeout del worker), `OCR_CAPACITY`, `OCR_RECONCILE`, `OCR_SLO`.

`assertOcrConfig()` comprueba que la configuración sea coherente (por ejemplo, la cadena de timeouts) y lo ejecutan el stack de CDK y su test; el worker usará `assertOcrWorkerConfig()` al arrancar. CDK deriva de estos archivos el timeout de la Lambda, el visibility timeout, `maxReceiveCount` y la concurrencia.

Pendiente de la fase 1: el camino síncrono todavía lee `ocr-policy.ts` y `limits.ts` (5 fotos).

## 15. Edge cases

| Caso | Comportamiento |
|---|---|
| Fotos en orden incorrecto | Antes de subir, las miniaturas Inicio / Medio / Final se pueden reordenar. En el worker, la señal de orden es comercio en la página 1 y total en la última; si falla, `NEEDS_REVIEW`, el usuario reordena y se vuelve a leer. Nunca se reordena a ciegas. |
| Hueco entre fotos o recibo más largo que 3 fotos | La suma no cuadra: `NEEDS_REVIEW` con la sugerencia de añadir la foto del medio |
| Solape entre fotos | Se deduplica solo en el borde entre páginas consecutivas |
| Fecha solo al final o varias fechas | Candidatos por página, desempate por hora o número de transacción y "por confirmar" |
| Formato local de número, fecha o impuestos (IVA incluido frente a añadido) | El país del usuario sirve como pista; moneda ISO; reglas de coherencia |
| No es un recibo o hay varios recibos | `FAILED` con motivo, sin consumir reintentos |
| Captura de pantalla de un e-ticket | Se acepta como imagen. PDF: no |
| Ticket térmico desvanecido o escritura a mano | Campos ilegibles = `null`. Baja confianza: `NEEDS_REVIEW` y el usuario reemplaza la foto |
| Líneas negativas, artículos por peso, propina, redondeo | Contemplados en el esquema y en las reglas de suma |
| Recibo duplicado | Se completa y se marca `possible_duplicate_of`; el usuario decide |
| Misma foto dos veces en un ticket | El cliente la rechaza antes de subir (hash) |
| HEIC, orientación EXIF | Se convierte y orienta en el cliente; el worker valida los magic bytes |
| OpenCV no detecta bordes | Se usa la foto original reducida |
| La URL presignada caduca o la red es lenta | Se pide una nueva por página y se reintenta |
| Se cierra la app a mitad de la subida | "Subida incompleta" al volver; a los 5 días avisa y, si no se retoma, se elimina a los 7 |
| Editar o borrar mientras se lee | Solo lectura mientras se procesa; el borrado cancela, el worker comprueba que el ticket existe y descarta |
| Evento duplicado o desordenado, Lambda interrumpida | Claim con lease + clave de idempotencia; el reconciliador recupera los leases vencidos |
| Redrive de la DLQ con una versión vieja del extractor | `extractor_version` en la clave; se reprocesa con la versión actual |
| Cuota o presupuesto agotado | `PAUSED_BUDGET` y lectura automática cuando hay cupo |
| Proveedor caído | Fallback, circuit breaker, después reintentos de SQS y, al final, DLQ con alarma |
| Prompt injection en el texto del recibo | Salida validada con Zod y sin tools |
| Ráfaga de conexiones a Postgres | Pooler en modo transacción y concurrencia acotada |
| Borrado de cuenta | Cascada a tickets, páginas, intentos y objetos S3 |

## 16. Publicación y retirada

1. **Sin feature flag ni rollout gradual.** El flujo nuevo se prueba de punta a punta en staging y, cuando todo funciona, se publica de una vez a producción con el merge de `staging` a `main`.
2. **Qué se vigila al publicar:** los SLO, la tasa de `NEEDS_REVIEW` y el gasto del mes frente al presupuesto.
3. **Reversión:** revertir el merge. Los recibos ya encolados terminan por la cola y las migraciones aditivas no se deshacen.
4. **Retirada:** se retiran el multipart de `POST /api/v1/tickets`, el camino síncrono de `requestTicketOcr` y las Edge Functions `process-ticket-ocr*`. Las fotos existentes siguen en Supabase Storage (`image_storage = 'supabase'`).

### Ambientes y ramas

Un solo repositorio. La rama decide a dónde se despliega y cada ambiente tiene su propia configuración.

| | Local | Staging | Producción |
|---|---|---|---|
| Rama | de trabajo | `staging` | `main` |
| App | `pnpm dev` | Vercel Preview de `staging`, con dominio propio | Vercel Production |
| Infra y Lambdas | no se despliegan | GitHub Actions al hacer push | GitHub Actions al hacer merge |
| AWS | no aplica | cuenta, parámetros y roles propios | cuenta, parámetros y roles propios |
| Supabase | local | proyecto alojado propio | proyecto actual |

- Flujo: rama de trabajo → `staging` (probar) → `main` (publicar).
- Supabase local sirve para desarrollar. No sirve como staging: ni las Lambdas ni Vercel pueden llegar a él.
- La key `supabase-worker-key` de cada ambiente pertenece al proyecto de Supabase de ese ambiente.
- Las migraciones se prueban en local y en staging, y se aplican a mano en producción antes del merge, tras revisar que no borran registros.
- Vercel y GitHub Actions despliegan sin orden garantizado: cada cambio entre la app y las Lambdas debe ser compatible con la versión anterior.
- El merge a `main` despliega producción sin aprobación previa.

### Preparación de la plataforma

Pasos manuales, una vez por ambiente. Los identificadores de cuenta y los ARN no se guardan en el repositorio.

1. Cuenta de AWS propia, con acceso por IAM Identity Center y permiso `AdministratorAccess` para quien hace el bootstrap (`PowerUserAccess` no puede crear los roles).
2. `npx aws-cdk@latest bootstrap aws://<ACCOUNT_ID>/<REGION> --profile <PERFIL>`. Antes, comprobar la cuenta y el rol con `aws sts get-caller-identity`.
3. Parámetros `SecureString` en `/listys/{env}/ocr/`: `gemini-api-key`, `supabase-url` y `supabase-worker-key` (el worker los lee al arrancar; `openai-api-key` ya no se usa en esta iteración).
4. Proveedor OIDC de GitHub y un rol por ambiente que solo confíe en su environment (`repo:<OWNER>/<REPO>:environment:<ENV>`) y pueda asumir `cdk-hnb659fds-*`. Los environments de GitHub en repositorios privados requieren un plan de pago; sin ellos, la confianza se limita por rama.
5. Proveedor OIDC de Vercel; el rol de la app lo crea CDK.
6. Variables en GitHub (`AWS_ROLE_ARN`, `AWS_REGION`) y en Vercel (`AWS_REGION`, `AWS_ROLE_ARN`, `OCR_RECEIPTS_BUCKET`, `OCR_READ_QUEUE_URL`; Preview limitado a la rama `staging`, y Production).

**Estado al 14 de diciembre de 2026 (staging, `us-east-1`):** hechos el bootstrap, los tres parámetros, el proveedor OIDC de GitHub, el rol de despliegue (limitado al environment y a la rama `staging`) el environment `staging` de GitHub y el proyecto de Supabase de staging con las migraciones aplicadas, la función de OCR actual desplegada, sus secretos y la key del worker actualizada en Parameter Store. La rama `staging` se creó el 11 de diciembre y en Vercel se asignó el dominio de staging y se separaron las variables de Supabase por entorno (Production usa el proyecto actual; Preview y Development, el de staging). Al cambiarlas, usar una entrada por entorno: editar una compartida cambia también producción. Las URLs de Auth y el proveedor de Google de staging están configurados. El inicio de sesión y la lectura de un recibo con el camino actual se probaron a mano en staging. El proveedor OIDC de Vercel está registrado en la cuenta de staging. La infraestructura de `infra/` está desplegada en staging con Lambdas de relleno; producción no se ha desplegado y la app todavía no la usa. Sin verificar: el primer despliegue con ese rol, el proveedor de Vercel, las variables en GitHub y Vercel y la preparación de producción.

## 17. Fases

| Fase | Trabajo | Criterio de aceptación |
|---|---|---|
| 0 | Golden set (50–100 recibos reales anotados), script de evals, ADRs (unidad ticket, SQS frente a Step Functions, presigned POST, proveedores, presupuesto) y región confirmada | Precisión base por campo del camino actual medida |
| 1 | Workspace pnpm (`infra/`, `workers/ocr/`); CDK con bucket, SQS, DLQ y Lambda en staging; migraciones aditivas; presigned POST + `uploads:complete`; worker con Gemini y `complete_ticket_extraction`; conectar `ocr-pipeline.ts` (3 fotos); **guard de edición solo en `COMPLETED`** con tests de ruta (409) | Un ticket de punta a punta en staging; las imágenes no pasan por Next.js; escritura atómica |
| 2 | Claim con lease, idempotencia, reconciliador, partial batch, alarmas de DLQ y runbooks | Eventos duplicados no duplican resultados; un lease vencido se recupera; la DLQ alerta |
| 3 | Router con cadena de modelos Gemini, circuit breaker, cuota por usuario, presupuesto global con reserva | Fallback probado con 429, 5xx y timeout; una prueba concurrente no excede el tope |
| 4 | Cliente: jscanify, Web Worker, miniaturas ordenables, Realtime, estados y acciones de `NEEDS_REVIEW` | El usuario cierra la app y ve el resultado al volver; los controles se bloquean fuera de `COMPLETED` |
| 5 | Evals en CI y publicación a producción (merge de `staging` a `main`) | Paridad o mejora frente al camino actual en el golden set, medida en staging |
| 6 | Prueba de carga (k6) en staging; retirada del camino síncrono | μ > λ sostenido 30–60 min; SLO cumplidos con el proveedor caído o devolviendo 429 |

## 18. Verificación

- **Unitarias (Vitest):** roles y consolidación de páginas, deduplicación de bordes, reglas de suma, fecha y moneda, máquina de estados, clasificación de errores, router y circuit breaker, reserva de presupuesto concurrente, `assertOcrConfig`.
- **Integración** (staging o LocalStack): auth → ticket → presigned POST, RLS, subidas válidas e inválidas (tamaño, checksum, magic bytes), eventos repetidos, desordenados o perdidos, lease vencido, borrado durante el proceso, partial batch, DLQ y redrive, proveedor con éxito, JSON inválido, 429, 5xx o timeout, presupuesto agotado, 409 al editar fuera de `COMPLETED`.
- **Evals:** golden set en CI con umbrales de precisión por campo, tasa de `NEEDS_REVIEW` y coste por recibo.
- **E2E (Playwright):** móvil; recibos de 1, 2 y 3 fotos; orden incorrecto; app cerrada a mitad de la subida.
- **Carga (k6):** pico de 100 usuarios/min con tickets de 1 y 3 fotos; perfil sostenido de 30–60 min; repetir con el proveedor caído o devolviendo 429 y con el presupuesto agotado; medir el drenaje de la cola y el coste por recibo.

## 19. Pendientes no bloqueantes

- Confirmar la región del proyecto de Supabase (dashboard) antes de la fase 1.
- Verificar los precios vigentes de Gemini (en especial `gemini-3.5-flash`, que no aparece en la página de precios). Para volver a usar OpenAI hace falta una clave con créditos y un modelo vigente.
- Ajustar los timeouts, la concurrencia, el umbral de confianza y los SLO con los evals y la prueba de carga.

## Referencias

- [AI SDK: proveedores y modelos](https://ai-sdk.dev/docs/foundations/providers-and-models)
- [AI SDK: salida estructurada](https://ai-sdk.dev/docs/ai-sdk-core/generating-structured-data)
- [S3: eventos, duplicados y orden](https://docs.aws.amazon.com/AmazonS3/latest/userguide/notification-how-to-event-types-and-destinations.html)
- [Lambda: configuración de SQS](https://docs.aws.amazon.com/lambda/latest/dg/services-sqs-configure.html)
- [Lambda: escalado con SQS](https://docs.aws.amazon.com/lambda/latest/dg/services-sqs-scaling.html)
- [Lambda: errores y respuestas parciales](https://docs.aws.amazon.com/lambda/latest/dg/services-sqs-errorhandling.html)
- [Veryfi: pipeline de extracción asíncrono](https://www.veryfi.com/ai-insights/fast-receipt-extraction-pipeline-veryfi-api-3-seconds)
- [Precios de la API de Gemini](https://ai.google.dev/gemini-api/docs/pricing)

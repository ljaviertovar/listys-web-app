# Cómo se carga y se lee un recibo en Listys

El navegador prepara las fotos. Next.js autentica la carga, guarda las imágenes en Supabase Storage y da de alta el recibo en PostgreSQL. Después de responder, Next.js pide a Gemini que extraiga los datos y persiste el resultado. La interfaz sigue el estado hasta que puede mostrar los productos para revisión o indicar que la lectura falló.

Este recorrido describe el código de la copia de trabajo. La [arquitectura general](docs/architecture/architecture.md#receipt-ocr-flow) conserva la descripción de la ruta mediante Supabase Edge Functions. Esa ruta también existe en el repositorio y se explica al final.

## 1. De la foto a la revisión

```mermaid
sequenceDiagram
    actor U as Persona
    participant W as Navegador
    participant N as API Next.js
    participant S as Supabase Storage
    participant D as PostgreSQL
    participant O as OCR en Next.js
    participant G as Gemini

    U->>W: Elige, arrastra o captura fotos
    W->>W: Valida y muestra vistas previas
    U->>W: Confirma la carga
    W->>N: POST /api/v1/tickets con fotos y viaje opcional
    N->>N: Autentica y valida fotos
    opt Se incluyó un viaje
        N->>D: Verifica que el viaje pertenece a la persona
    end
    N->>S: Guarda las fotos en el bucket privado tickets
    N->>D: Crea el ticket en pending con las rutas ordenadas
    N->>S: Genera URLs firmadas de una hora
    N-->>W: HTTP 202 con data.ticketId
    W->>W: Abre el recibo o permanece en el viaje
    par Lectura en segundo plano
        N->>O: Ejecuta requestTicketOcr mediante after()
        O->>D: Reclama el intento y cambia a processing
        O->>S: Descarga las fotos con las URLs firmadas
        O->>G: Envía una solicitud por foto en paralelo
        G-->>O: Devuelve la extracción como JSON
        alt Extracción con productos
            O->>D: Reemplaza ticket_items
            O->>D: Guarda metadatos y marca completed
        else Fallo o sin productos
            O->>D: Marca failed y registra un mensaje de error
        end
    and Seguimiento desde la interfaz
        W->>W: Se suscribe a cambios del ticket en Realtime
        W->>N: Consulta el estado cada 3 segundos como respaldo
        N->>D: Expira intentos antiguos y consulta el estado
        N-->>W: Devuelve ocr_status
    end
    W->>W: Recarga los datos al detectar el estado final
    W-->>U: Muestra la revisión o las opciones de recuperación
```

El diagrama muestra una carga con al menos una URL firmada válida. Si ninguna URL se puede firmar, la API marca el recibo como `failed` antes de devolver el mismo `202` con su identificador. En ambos casos, el `202` indica que el recibo ya existe y la interfaz puede consultar su estado.

## 2. Qué hace cada capa

| Capa | Responsabilidad | Implementación |
| --- | --- | --- |
| Navegador | Prepara las fotos y muestra la carga. En cámara, detecta las esquinas y corrige la perspectiva localmente con OpenCV. La persona puede aceptar el recorte, ajustar las esquinas o usar la captura original. La imagen elegida se exporta como JPEG. | [Formulario](src/components/features/tickets/upload/upload-ticket-form.tsx) · [Escáner](src/components/features/tickets/upload/scanner/receipt-camera-scanner.tsx) · [Motor](src/components/features/tickets/upload/scanner/receipt-scanner-engine.ts) |
| API de carga | El formulario usa `POST /api/v1/tickets` y recibe `202` con `data.ticketId`. `POST /api/upload-ticket` se conserva como alias de compatibilidad. El multipart contiene un campo `files` por imagen y, cuando corresponde, `shopping_session_id`. | [Ruta versionada](src/app/api/v1/tickets/route.ts) · [Servicio](src/lib/server/services/tickets.service.ts) |
| Supabase Auth y Storage | La API valida la sesión. El bucket privado `tickets` guarda las fotos bajo un prefijo con el ID del usuario. Las políticas de Storage restringen el acceso por ese prefijo y el servidor genera URLs temporales para descargarlas. | [Autenticación](src/lib/api/auth.ts) · [Políticas del bucket](supabase/migrations/20260109000001_storage_setup.sql) |
| PostgreSQL | `tickets` contiene el propietario, las rutas de imágenes, el origen, el estado, el total y otros metadatos. `ticket_items` contiene las líneas extraídas, relacionadas por `ticket_id`. RLS restringe el acceso a las líneas según el propietario del recibo. | [Esquema inicial](supabase/migrations/20260109000000_initial_schema.sql) · [Fecha de compra](supabase/migrations/20261119180000_add_receipt_purchase_date.sql) |
| OCR en Next.js | Descarga las imágenes, envía sus bytes codificados en base64 a Gemini con la clave del servidor, interpreta el JSON y guarda los resultados. Conserva el orden de las fotos al combinar las respuestas. | [Servicio OCR](src/lib/server/services/ticket-ocr.ts) |
| Interfaz de revisión | Sigue cambios en `tickets` con Supabase Realtime y consulta `GET /api/v1/tickets/{ticketId}/status` cada tres segundos como respaldo. Al llegar a un estado final, vuelve a cargar la vista para obtener el resultado. | [Seguimiento de estado](src/components/features/tickets/receipt/hooks/use-ticket-status.ts) · [Seguimiento desde el viaje](src/components/features/shopping-sessions/trip-receipt-reading-listener.tsx) |

El selector del navegador comprueba que cada foto se pueda abrir y muestra una vista previa de las aceptadas. En el servidor se aceptan de una a cinco fotos JPG o PNG de hasta 10 MB cada una. Se comprueban los primeros bytes del archivo, el tipo declarado cuando viene informado y la pertenencia del viaje antes de escribir en Storage. Si falla una subida o la creación del ticket, el servicio intenta retirar las fotos que ya guardó. [Selector de fotos](src/components/features/tickets/upload/hooks/use-photo-picker.ts) · [Límites](src/lib/config/limits.ts) · [Servicio de carga](src/lib/server/services/tickets.service.ts)

## 3. Cómo se interpreta un recibo de varias fotos

Las fotos deben ir de arriba abajo. Para dos fotos, la primera solicitud pide tienda, fecha y líneas de la parte superior. La segunda pide total impreso, fecha y líneas de la parte inferior. Si hay una sola foto, esa solicitud pide todos los campos. Las posiciones se calculan sobre las URLs que se pudieron firmar, por lo que perder la primera o la última foto en esa etapa puede afectar los metadatos leídos.

| Dato | Cómo se obtiene y se guarda |
| --- | --- |
| Productos | Gemini recibe instrucciones para devolver una línea por cada fila impresa, con nombre, cantidad, unidad, precio y categoría. El servidor concatena las líneas de las fotos en orden y conserva filas repetidas. Si dos fotos se solapan, sus líneas pueden aparecer duplicadas. |
| Tienda | Se toma el nombre bruto de la primera respuesta si el ticket aún carece de `store_name`. Al consultar el recibo, la app puede sugerir una tienda registrada a partir de ese nombre. La asignación se confirma en la revisión. |
| Total | Se toma el total final impreso de la última respuesta. Si falta o es inválido, `total_amount` queda en `null`. La suma de líneas y el total impreso representan valores distintos. |
| Fecha de compra | Se aceptan fechas válidas con formato `YYYY-MM-DD`. Si todas las fechas válidas coinciden, se guarda ese día. Si hay fechas contradictorias o ninguna válida, el intento deja la fecha existente tal como estaba. También se conserva la fecha marcada como manual. |

Gemini devuelve JSON por imagen. La ruta usa `Promise.all`, así que un error de descarga, de Gemini o de parseo rechaza la lectura completa. Una foto que devuelve JSON válido con cero productos puede coexistir con otra que sí aporta líneas. El total de líneas combinadas debe ser mayor que cero para completar el recibo. [Procesamiento y persistencia](src/lib/server/services/ticket-ocr.ts) · [Reglas de metadatos](supabase/functions/_shared/receipt-store.ts) · [Reglas de líneas](supabase/functions/_shared/receipt-items.ts)

## 4. Estados, tiempos y reintentos

```mermaid
stateDiagram-v2
    [*] --> pending: La API crea el ticket
    pending --> processing: Next.js reclama el intento
    pending --> failed: Sin URLs válidas, servicio no disponible o intento vencido
    processing --> completed: Se guardan líneas y metadatos
    processing --> failed: Falla la lectura, no hay líneas o vence el intento
    failed --> pending: La persona pide leer de nuevo
    completed --> pending: La API admite un nuevo intento
```

- **Identidad del intento.** Mientras se lee, `processed_at` contiene la hora de inicio. El servicio la usa junto con el propietario y el estado para reclamar el intento y condicionar la escritura final. `ocr_attempts` sube al pasar a `processing`. El registro de éxito y el de expiración escriben su hora de cierre en `processed_at`.
- **Tiempo de lectura.** `after()` ejecuta el OCR tras enviar la respuesta, dentro del ciclo de ejecución de Next.js. Las rutas de carga y de reintento declaran un máximo de 120 segundos. El OCR solicita abortar las operaciones de imagen y proveedor a los 90 segundos. La consulta de estado, el detalle y el listado marcan como fallido un intento que lleva más de tres minutos en `pending` o `processing`. Este seguimiento permite recuperar la interfaz si el proceso se corta antes de guardar un resultado. El trabajo en `after()` depende de la ejecución de Next.js y carece de una cola persistente en esta ruta.
- **Modelo de respaldo y reintento de Gemini.** Por foto, `generateWithModelFallback` pregunta primero a `gemini-3.8-flash` con un presupuesto de 45 segundos. Si ese modelo responde `408`, `429`, `5xx` o `404`, pierde la conexión o agota su presupuesto, la foto pasa a `gemini-3.5-flash` dentro del mismo plazo. Solo el último modelo hace un reintento, con una espera de 1,5 segundos. Ambos modelos usan `thinkingLevel: low`. Un `400` o un error de clave no cambia de modelo. El servidor registra el motivo de cada cambio y de cada fallo; la interfaz solo recibe mensajes aprobados. [Modelos](supabase/functions/_shared/ocr-policy.ts) · [Helper](supabase/functions/_shared/ocr-outcome.ts)
- **Relectura del recibo.** `POST /api/v1/tickets/{ticketId}/retry-ocr` admite recibos propios en `failed` o `completed` y responde `409` si hay una lectura en curso. Reinicia el estado y los totales, borra las líneas previas, firma de nuevo las fotos guardadas y programa otra lectura. Si la persona quiere usar fotos más claras, puede iniciar una carga nueva.
- **Escrituras separadas.** El borrado e inserción de líneas y el cambio final del ticket ocurren en operaciones separadas. Si la ejecución se corta entre ellas, pueden quedar líneas de un intento sin su estado final o desaparecer las líneas anteriores durante una relectura fallida.

[Servicio OCR](src/lib/server/services/ticket-ocr.ts) · [Servicio de tickets](src/lib/server/services/tickets.service.ts) · [Política de tiempos](supabase/functions/_shared/ocr-policy.ts) · [Reintentos del proveedor](supabase/functions/_shared/ocr-outcome.ts)

## 5. Qué cambia cuando la foto se sube desde un viaje

Una carga independiente abre `/tickets/{ticketId}`. Desde un viaje, la persona permanece en `/shopping/{sessionId}` y el recibo queda asociado a ese origen mediante `uploaded_from_session_id`. Ambos visores solicitan `GET /api/v1/tickets/{ticketId}/image-urls` con el ID del recibo. La API firma las rutas del propietario durante una hora y devuelve las URLs en el orden guardado. La lectura habilita la revisión de las coincidencias entre las líneas del recibo y los artículos del viaje. La confirmación usa la operación de adjuntar, que llama a `attach_receipt_to_session` para guardar el vínculo efectivo y conciliar los artículos. El recibo subido desde un viaje solo se puede adjuntar a ese viaje. [Navegación tras la carga](src/components/features/tickets/upload/helpers/upload-success.ts) · [Revisión desde el viaje](src/components/features/shopping-sessions/trip-receipt-review.tsx) · [Servicio de adjuntos](src/lib/server/services/tickets.service.ts)

## Ruta conservada mediante Edge Functions

El repositorio también incluye funciones OCR de Supabase para Gemini y OpenAI. La Server Action de relectura en `src/actions/tickets.ts` usa `getOCRFunctionURL()`, que selecciona una función con `PROCESS_TICKET_OCR_PROVIDER`. El botón de relectura de la web llama al endpoint versionado, que usa Gemini directamente desde el servicio de Next.js, igual que la carga. Ese servicio y la Edge Function de Gemini comparten la lista `OCR_MODELS`: `gemini-3.8-flash` y, como respaldo, `gemini-3.5-flash`. El código local permite distinguir estas rutas. La configuración y la versión desplegadas quedan fuera de este recorrido. [Server Action](src/actions/tickets.ts) · [Selector de Edge Function](src/lib/config/ocr.ts) · [Botón de relectura](src/components/features/tickets/receipt/ticket-actions.tsx) · [Servicio OCR](src/lib/server/services/ticket-ocr.ts)

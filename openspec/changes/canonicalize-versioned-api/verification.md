# Paridad web y API

La matriz registra las conexiones comprobadas en código. Los recorridos autenticados y las respuestas observadas con datos sintéticos se registran en las secciones siguientes.

| Entrada web | API o servicio canónico | Contrato y permisos |
| --- | --- | --- |
| Carga desde Recibos o desde un viaje | POST /api/v1/tickets | Multipart con uno o más campos files. 202 con data.ticketId. El viaje y el grupo, cuando se envían, deben pertenecer al usuario. |
| Progreso, detalle, relectura y adjunto | GET /api/v1/tickets/{id}/status, GET /api/v1/tickets/{id}, POST .../retry-ocr y POST .../attach-to-session | Se conservan las entradas v1 y el procesamiento asíncrono. |
| Fotos en detalle de recibo y en el viaje | GET /api/v1/tickets/{id}/image-urls | data.urls en orden de almacenamiento, una hora de vigencia y consulta por propietario. |
| Contadores de navegación | GET /api/v1/navigation-summary | data.listsCount para listas propias y data.receiptsWaiting para recibos propios completados sin lista. |
| Selector de viajes | GET /api/v1/shopping-sessions?status=active&view=summary | Hasta 100 viajes visibles por RLS, incluidos los compartidos. La consulta sin view conserva objeto o null. |
| Edición de lista y detalle del viaje | getBaseList y getShoppingSession | Las páginas y sus GET v1 usan los mismos servicios. RLS conserva el acceso de colaboradores. |
| Aceptar una invitación | POST /api/v1/invites/{token}/accept | Navegación al viaje activo devuelto o a la lista. |
| Guardar un artículo de viaje | PATCH /api/v2/shopping-session-items/{id} | Se conserva el control de concurrencia existente. |

## Límites de la paridad

Los nuevos GET proyectan los campos de su contrato. Los GET existentes de detalle de lista y viaje y la variante singular de viaje activo siguen expandiendo filas y relaciones; su proyección completa requeriría verificar todos los campos consumidos bajo el contrato vigente. Las páginas ahora comparten estos servicios con la API.

## Compatibilidad

Cada alias anuncia Deprecation, Link al sucesor y Sunset. La fecha anunciada en el código es el 4 de diciembre de 2026 a las 23:59:59 UTC−6 (5 de diciembre a las 05:59:59 UTC). API_LEGACY_SUNSET permite ajustar la fecha en el despliegue.

| Alias | Sucesor |
| --- | --- |
| POST /api/upload-ticket | POST /api/v1/tickets |
| GET /api/tickets/{id}/status | GET /api/v1/tickets/{id}/status |
| GET /api/v1/shopping-sessions/active | GET /api/v1/shopping-sessions?status=active |
| POST /api/v1/shopping-sessions/{id}/cancel | DELETE /api/v1/shopping-sessions/{id} |
| POST /api/v1/tickets/{id}/assign-group | PATCH /api/v1/tickets/{id} con group_id |

El evento api.legacy_request registra la plantilla y el estado HTTP. Para el retiro se necesita la fecha anunciada y 30 días consecutivos sin llamadas reales tras distinguir las comprobaciones sintéticas en la observabilidad del despliegue. Cada llamada real reinicia la ventana del alias.

## Dependencias operativas

- El esquema REST remoto no expone get_orphaned_storage_images ni cleanup_orphaned_storage_images, en línea con la migración 20260215000002. Se retiraron los handlers y helpers sin consumidores.
- El esquema REST remoto expone mark_stuck_tickets_as_failed. Se retiró su handler HTTP y se conserva scripts/cleanup-stuck-tickets.mjs, que invoca la RPC directamente.
- La web elige process-ticket-ocr-gemini o process-ticket-ocr-openai con PROCESS_TICKET_OCR_PROVIDER. Los scripts reprocess-tickets y retry-specific-ticket llaman a Gemini de forma directa.
- process-ticket-ocr es la función histórica. Su retiro requiere comprobar dependencias y tráfico del despliegue.

## Verificación automatizada

Vitest pasó las suites afectadas. Las pruebas ejercitan el contrato multipart con dos fotos y la denegación de fotos ajenas antes de firmar sus rutas. TypeScript y el lint de los archivos modificados pasaron. El lint general reportó errores en el archivo de OpenCV distribuido en public/vendor/receipt-scanner.

## Prueba autenticada del 2 de diciembre de 2026

- Playwright en localhost:3000 con Supabase remoto. La carga desde Recibos con test-receipt-1.jpg y test-receipt-2.jpg devolvió 202 y navegó al detalle. Estado, detalle y URLs firmadas devolvieron 200. La respuesta de fotos tuvo dos entradas. El archivo inválido se rechazó con 400 y request_id.
- La lista, su artículo y el viaje de prueba se crearon por v1 con 201. Las dos páginas cargaron con 200. Los contadores y las variantes singular y resumida de viajes respondieron 200; la colección reconoció el viaje como propio.
- La carga desde el viaje con test-receipt-3.jpg devolvió 202, conservó la pantalla del viaje y registró su ID como origen.
- La carga pasó a processing y luego a failed. La relectura devolvió 503 y un adjunto de recibo fallido se rechazó con 409. Una comprobación independiente de generateContent con el tercer recibo confirmó 503 UNAVAILABLE de Gemini. Queda pendiente el adjunto exitoso y la verificación entre dos cuentas.
- Los alias de estado y viaje activo conservaron sus respuestas y anunciaron Sunset. Estas solicitudes fueron sintéticas y no constituyen evidencia de ausencia de tráfico real.
- Los dos visores abrieron desde sus entradas normales. La petición de URLs firmadas sin sesión devolvió 401. La prueba entre dos usuarios autenticados queda pendiente.
- Se volvió a ejecutar el retry canónico con la sesión autenticada tanto para el recibo de dos fotos como para el recibo del viaje. Ambos devolvieron 503 y quedaron en failed. El recibo independiente siguió con cero líneas. El adjunto exitoso y el cierre del viaje siguen pendientes.

## Synthetic alias HTTP check (2026-12-03)

Unauthenticated requests to all five aliases on `localhost:3000` returned `401` with `Deprecation: true`, the expected successor `Link`, and the configured `Sunset`. These synthetic local requests did not access remote user data and do not count as production traffic or evidence for the 30-day retirement window.

Se repitió el chequeo el 3 de diciembre con cuerpos POST sintácticamente válidos y sin sesión. Los cinco alias devolvieron 401 con `Deprecation: true`; todos anunciaron `Sunset: Sat, 05 Dec 2026 05:59:59 GMT`, equivalente al 4 de diciembre a las 23:59:59 UTC−6 indicado por el usuario. Estas comprobaciones tampoco cuentan como tráfico de producción.

## Reintento del 3 de diciembre de 2026

El retry fue satisfactorio, pero el recorrido de adjunto no lo fue: la solicitud autenticada envió `complete_session: true` con el total y sin `links` ni `added_item_ids`. Respondió `completed_now: true` y cerró el viaje con 0 artículos comprados. Esto reveló que se podía guardar el total de un recibo como viaje completado sin compras.

Se agregó una guardia de base de datos y se deshabilitó completar un viaje vacío desde la confirmación. La migración aún no está aplicada al proyecto remoto. El detalle del recibo de viaje ahora muestra el selector de tienda y las líneas extraídas; el cambio de tienda y el adjunto con artículos seleccionados siguen pendientes de validar con sesión autenticada.

El `Sunset` está anunciado para el 4 de diciembre de 2026 a las 23:59:59 UTC−6. La primera fecha posible para retirar cada alias es el 3 de enero de 2027 a las 23:59:59 UTC−6, si entonces existen 30 días consecutivos de telemetría de producción sin llamadas reales. Las solicitudes sintéticas no cuentan como tráfico real ni como prueba de ausencia de tráfico.

Con Gemini 3.8 Flash, el botón Try Again del recibo del viaje devolvió 200. El estado pasó a `completed` y el detalle devolvió 21 líneas. El adjunto autenticado devolvió 200 con `completed_now: true`, pero la solicitud no incluyó artículos seleccionados y por eso el viaje terminó con cero compras. El apartado anterior registra la falla y la guardia agregada después.

## Playwright autenticado en localhost:3000 (2026-12-03, segunda cuenta)

- La cuenta inició sesión en el navegador Playwright visible. `/tickets`, `/trips`, `/shopping-lists` y el detalle de la lista cargaron. Las llamadas autenticadas a `GET /api/v1/navigation-summary`, `GET /api/v1/shopping-sessions?status=active&view=summary` y a las URLs de imagen del recibo devolvieron 200.
- `test-receipt-1.jpg` se cargó desde Recibos: `POST /api/v1/tickets` devolvió 202 y abrió el detalle. El estado primero fue `Reading` y luego `Failed`; las consultas de estado devolvieron 200. El mensaje de error fue que la lectura tardó demasiado.
- Se ejecutó `Try Again` en ese recibo. `POST /api/v1/tickets/{id}/retry-ocr` devolvió 503 con `INTERNAL_ERROR` y el mensaje `The reading service could not be reached or is temporarily unavailable. Please try again in a few minutes.` Tras recargar, el detalle mostró el mismo error. La lectura, la relectura y el adjunto exitosos quedan bloqueados por la disponibilidad del servicio OCR.
- El selector de carga rechazó `OCR-flow.md` con `Format not supported`; no se envió como recibo.
- Se comprobó el flujo de completar un viaje sin compras: la hoja mostró `No purchased items yet`, exigió seleccionar un artículo y dejó deshabilitado `Complete Shopping`. `Cancel Shopping` sí se pudo confirmar y terminó el viaje. La guardia de base de datos no se verificó en remoto porque su migración aún no está aplicada.
- Se creó un artículo sintético temporal para abrir y cancelar el viaje, y se eliminó al acabar. No queda un viaje activo. Se conserva el recibo fallido para que se pueda inspeccionar desde Recibos.
- En esa primera ejecución aún no se había probado el acceso de colaboradores. La prueba multipart de dos fotos y el rechazo HTTP 400 del archivo inválido constan en la prueba autenticada del 2 de diciembre; el adjunto exitoso sigue pendiente por OCR.

## Continuación del recorrido desde Trips (2026-12-04)

- Desde Pantry se creó un artículo sintético, se marcó como comprado y `Save and Scan Receipt` completó el viaje con 1 artículo. La lista Trips mostró el viaje completado con `1 purchased item`; no se reprodujo el caso de viaje completado sin artículos.
- Se cargó `test-receipt-2.jpg` desde la pantalla abierta por `Save and Scan Receipt`. `POST /api/v1/tickets` devolvió 202 y el detalle del viaje listó el recibo pendiente. Las consultas de estado devolvieron 200 con `processing`, luego `failed` tras el timeout del OCR.
- Desde `Review Receipt` se repitió `Try Again`; `POST /api/v1/tickets/{id}/retry-ocr` devolvió 503 con el mismo error de servicio no disponible. Sin extracción no se pudo confirmar tienda ni probar adjunto de líneas compradas. El viaje muestra una compra válida y la lista de recibos muestra el intento fallido; el resumen indica que todavía no hay recibo adjunto.
- El viaje y el artículo sintético se conservan para inspección en la cuenta de prueba. La segunda ejecución confirma que la carga desde un viaje entra al contrato v1, pero no completa OCR ni adjunto por el 503 del servicio.

## Invitación y permisos entre dos cuentas (2026-12-04)

- Desde la cuenta propietaria se creó un enlace privado de invitación para la lista de prueba; `POST /api/v1/base-lists/{id}/invites` devolvió 201. La segunda cuenta aceptó la invitación y `POST /api/v1/invites/{token}/accept` devolvió 200. Sin guardar ni registrar el enlace, la cuenta colaboradora pudo abrir la lista y el detalle del viaje.
- Con la colaboración activa, `GET /api/v1/shopping-sessions?status=active&view=summary` incluyó un viaje activo compartido y la segunda cuenta pudo abrirlo en el navegador. Tras cancelar el viaje desde la propietaria, el resumen dejó de incluirlo.
- La cuenta colaboradora recibió `404 NOT_FOUND` al solicitar las URLs de imagen y el estado de un recibo privado de la propietaria; la página de detalle del recibo también devolvió 404.
- Se revocó el enlace y se eliminó la colaboración de prueba. Después, la segunda cuenta recibió 404 tanto para la lista como para el viaje compartido. El artículo sintético, el viaje completado con 1 compra y los recibos fallidos quedan en la cuenta propietaria para inspección; no queda viaje activo ni acceso compartido.

## Reintento final de OCR desde Recibos (2026-12-03, UTC−6)

- Se abrió el detalle del recibo sintético fallido desde `/tickets` y se pulsó `Try Again`. `POST /api/v1/tickets/{id}/retry-ocr` devolvió `503 Service Unavailable` con `INTERNAL_ERROR` y el mensaje de servicio de lectura temporalmente no disponible. La interfaz volvió a `Failed`; no se extrajeron líneas y no fue posible continuar al adjunto con selecciones.
- Las listas, Trips y el detalle del recibo cargaron sin errores de consola antes del reintento. Trips mostró el viaje QA completado con 1 artículo comprado; la consulta autenticada de viajes activos resumidos devolvió 200. No queda ningún viaje activo.
- La sesión Playwright destinada a la cuenta colaboradora redirigió a `/auth/signin`; por eso no se repitió su validación con el recibo sintético previamente procesado. La prueba anterior de permisos entre dos cuentas permanece registrada arriba.
- En ese punto quedaron pendientes 3.2 y 3.3 mientras el OCR fallaba y no se podía completar un adjunto con línea seleccionada; la prueba exitosa posterior consta en la sección siguiente. La tarea 2.1 sigue abierta: el retiro requiere esperar hasta el 3 de enero de 2027 a las 23:59:59 UTC−6 y comprobar 30 días consecutivos sin tráfico real por alias.

## Adjunto autenticado con línea seleccionada (2026-12-03, UTC−6)

- En la segunda sesión Playwright, la cuenta colaboradora volvió a iniciar sesión. Se usó únicamente el recibo sintético `d407054b-4610-4d16-9eed-258f07413827` (21 líneas, procesado y sin viaje previo) y la lista `QA canonical API 2026-12-02`.
- Se confirmó Walmart desde el detalle del recibo, se inició un viaje de prueba y se comprobó que `GET /api/v1/shopping-sessions/{id}/available-receipts` devolviera 200 y ofreciera el recibo suelto. Con `fetch` autenticado por la sesión del navegador se envió `POST /api/v1/tickets/{id}/attach-to-session` con `added_item_ids` limitado a la línea `TAKIS FUEGO`, `total_amount: 88.93` y `complete_session: true`. La respuesta fue 200: `completed_now: true`, `added_count: 1`, `priced_count: 1`, `over_limit_count: 0`.
- El GET v1 del recibo y del viaje devolvió 200. El recibo quedó asociado al viaje y conserva el total adjunto de $88.93; el viaje quedó `completed` con exactamente 1 artículo comprado (`TAKIS FUEGO`, $1.68) y 1 recibo. Trips mostró Walmart, el total de $88.93 y el artículo comprado. No quedó viaje activo.
- Se abrió el visor de fotos desde el detalle del viaje y desde el detalle normal del recibo. Ambos mostraron la foto; el recibo indicó Walmart confirmado. No se registraron cookies ni URLs firmadas.
- Con esta comprobación quedan cubiertos el adjunto con selección y el recorrido visible. La evidencia anterior registra la carga independiente y desde un viaje, estado, detalle, relectura, listas, viajes, invitaciones, permisos, contadores, rechazo de archivo y aislamiento entre usuarios. Los retries fallidos recientes también quedaron registrados como respuesta 503 del servicio OCR.

## Aplicación de migración remota (2026-12-03)

- El proyecto remoto activo `listys` tenía una única migración pendiente: `20261203192224_prevent_empty_trip_completion.sql`. El `--dry-run` confirmó que no se aplicarían otras migraciones, seeds ni roles.
- Se aplicó con `supabase db push --linked --skip-vault`. El listado local/remoto quedó alineado en `20261203192224`.
- Una consulta de solo lectura confirmó que `private.reject_empty_trip_completion()` existe y que el trigger `reject_empty_trip_completion` está habilitado sobre `public.shopping_sessions`. La migración crea la función y el trigger y no borra ni modifica filas existentes.

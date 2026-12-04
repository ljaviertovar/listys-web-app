## Context

El formulario usa `/api/upload-ticket` aunque `/api/v1/tickets` ya acepta multipart. La web ya consulta el estado OCR en v1. Los despliegues y clientes externos requieren verificación antes de retirar rutas. El endpoint de viajes activos devuelve un objeto o null. El selector web necesita una colección visible para propietarios y colaboradores.

## Goals / Non-Goals

**Goals.** Dar a las operaciones de negocio afectadas un contrato HTTP canónico y preservar el comportamiento de sus consumidores. Centralizar la lógica en servicios reutilizables y mantener los detalles de sesión y ejecución en sus entradas existentes.

**Non-Goals.** Bearer, cola persistente, worker independiente, aumento de versión mayor y cambios al algoritmo o a los tiempos del OCR.

## Decisions

- Usar `POST /api/v1/tickets` con multipart, un campo `files` por foto, `shopping_session_id` opcional y respuesta `202` con `data.ticketId`. Aplicar validación y autorización antes de guardar fotos, incluidos campos opcionales como `group_id` cuando se envía.
- Agregar `GET /api/v1/navigation-summary` con `data.listsCount` y `data.receiptsWaiting` preservando los filtros actuales. Agregar `GET /api/v1/shopping-sessions?status=active&view=summary` con una colección de hasta 100 viajes visibles y campos `id`, `name`, `base_list_id`, `store_id`, `started_at` e `isOwned`. El contrato sin `view` conserva su respuesta singular.
- Agregar `GET /api/v1/tickets/{id}/image-urls` con `data.urls`, en el orden de las imágenes disponibles. Verificar propietario y firmar rutas guardadas con vigencia de una hora. Usar el ID de recibo desde ambos visores.
- Usar los servicios canónicos desde las dos páginas de lectura en servidor. Consumir `POST /api/v1/invites/{token}/accept` desde el formulario, preservando destinos y permisos. Mantener cookies, autorización y RLS.
- Mantener el flujo OCR actual. Gemini Edge sigue disponible mientras los scripts operativos la necesiten. Comprobar tráfico y dependencias de las variantes OCR antes de plantear su retiro. Conservar el protocolo OAuth, Realtime, `GET /api/health` y el control de concurrencia del PATCH v2.

## Risks / Trade-offs

Los alias pueden tener consumidores fuera del repo. Preservar métodos, códigos y cuerpos, anunciar sucesores y fecha, y medir tráfico por plantilla sin datos sensibles. Retirar después de la fecha anunciada y 30 días seguidos sin tráfico real. Reiniciar la ventana si reaparece tráfico. Verificar las RPC de mantenimiento en el despliegue y las automatizaciones antes de retirar sus rutas. El retiro de código no borra imágenes ni registros.

La comprobación interactiva requiere abrir un navegador para que el usuario inicie sesión. Después, usar datos de prueba y registrar qué flujos se verificaron. Aplicar la puerta y el presupuesto de pruebas de AGENTS.md. Los resultados observados determinan la actualización de la documentación.

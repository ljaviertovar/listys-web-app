## ADDED Requirements

### Requirement: Contratos canónicos de producto

La aplicación SHALL exponer las operaciones de producto afectadas por HTTP versionado, con validación de entradas, autorización por usuario y RLS. Las respuestas SHALL seguir el contrato publicado, con `{ data }` para datos, `204` sin cuerpo donde corresponda y errores estándar con `request_id`.

#### Scenario: Carga multipart y ciclo del recibo

- **WHEN** una persona autenticada envía fotos válidas en campos `files` a `POST /api/v1/tickets`
- **THEN** recibe `202` con `data.ticketId` y puede consultar estado y detalle, pedir relectura y adjuntar un recibo elegible mediante rutas versionadas
- **AND** un archivo inválido se rechaza antes de guardar y otro usuario carece de acceso al recibo y sus fotos

#### Scenario: Consultas de navegación y fotos

- **WHEN** la interfaz consulta contadores, viajes activos resumidos o fotos del recibo
- **THEN** obtiene estos datos mediante la API v1, con los permisos actuales y URLs de fotos de vigencia limitada
- **AND** el filtro de activo sin la vista resumida conserva el objeto singular o null

#### Scenario: Invitación y acceso compartido

- **WHEN** una persona acepta una invitación desde la web
- **THEN** el formulario usa la operación v1 y navega al viaje activo o a la lista según la respuesta
- **AND** las lecturas canónicas preservan el acceso de los colaboradores autorizados

### Requirement: Compatibilidad durante la migración

Los alias SHALL conservar su contrato publicado durante la transición. Cada retiro SHALL contar con sucesor documentado, fecha anunciada y 30 días consecutivos sin tráfico real al momento del retiro.

#### Scenario: Clientes migrados y antiguos

- **WHEN** se despliega la migración de consumidores
- **THEN** las rutas anteriores de carga, estado, consulta de viaje activo, cancelación y asignación de grupo conservan su comportamiento y anuncian el sucesor
- **AND** el guardado con concurrencia sigue usando el PATCH v2 mientras el PATCH v1 conserva su respuesta de actualización requerida

### Requirement: Validación antes del cierre

El cambio SHALL verificarse con pruebas automatizadas pertinentes, un navegador autenticado por el usuario y una comprobación HTTP con sesión válida. La documentación SHALL actualizarse después de confirmar el comportamiento real.

#### Scenario: Verificación de flujos modificados

- **WHEN** el implementador abre un navegador y el usuario completa el inicio de sesión
- **THEN** el implementador prueba los flujos web afectados y comprueba por HTTP multipart, estado, detalle, relectura y adjunto con datos de prueba
- **AND** corrige y repite los recorridos con fallos antes de actualizar la referencia API, la arquitectura y el documento de OCR

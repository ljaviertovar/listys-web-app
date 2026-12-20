# receipt-reading-pipeline Specification

## Purpose
Que un recibo de una a tres fotos se lea en segundo plano como un solo recibo, sin duplicar ni perder su resultado, aunque fallen el modelo, el worker o la conexión.

## Requirements

### Requirement: A receipt is read from one to three ordered pages

Un recibo SHALL tener de 1 a 3 fotos y su orden SHALL definir el rol de cada una: con 1 foto, el recibo completo; con 2, inicio y final; con 3, inicio, medio y final. Todas las fotos de un recibo SHALL leerse y guardarse como un único recibo, nunca como recibos separados.

#### Scenario: Three photos of a long receipt

- **WHEN** la persona sube tres fotos de un mismo recibo largo
- **THEN** se crea un solo recibo cuya primera foto es el inicio, la segunda el medio y la tercera el final

#### Scenario: Two photos

- **WHEN** la persona sube dos fotos
- **THEN** la primera se lee como inicio y la segunda como final del mismo recibo

#### Scenario: More than three photos

- **WHEN** una petición declara cuatro fotos para un recibo
- **THEN** la API la rechaza con un error de validación y no crea el recibo

### Requirement: Reading starts only after every page is uploaded

La lectura de un recibo SHALL empezar solo cuando la persona confirma la subida y el servidor comprueba que todas las fotos declaradas están almacenadas. Cada recibo confirmado SHALL generar un único trabajo de lectura. Las fotos SHALL subirse directamente al almacenamiento, sin pasar por el servidor web.

#### Scenario: All pages uploaded

- **WHEN** la persona confirma la subida y las tres fotos declaradas existen en el almacenamiento
- **THEN** el recibo pasa a en cola y se encola un único trabajo de lectura

#### Scenario: A page is missing

- **WHEN** la persona confirma la subida pero una de las fotos declaradas no está almacenada
- **THEN** la API responde con un error que indica la foto que falta y el recibo sigue como subida incompleta

### Requirement: The person can leave while a receipt is read

Tras confirmar la subida, la lectura SHALL continuar aunque la persona cierre la app. El estado del recibo (subida incompleta, en cola, leyendo, en espera, necesita revisión, leído o fallido) SHALL actualizarse en pantalla sin recargar, y la persona SHALL ver el resultado al volver.

#### Scenario: Close the app during reading

- **WHEN** la persona cierra la app mientras su recibo está en cola o leyéndose
- **THEN** al volver ve el recibo leído, en revisión o fallido según el resultado

#### Scenario: Status changes on screen

- **WHEN** la lectura termina mientras la persona mira el recibo
- **THEN** la pantalla muestra el nuevo estado sin recargar la página a mano

### Requirement: An interrupted upload can be resumed

Un recibo cuya subida no se completó SHALL mostrarse como subida incompleta, con la opción de reintentar las fotos que faltan. A los 5 días de haberse creado, la tarjeta del recibo SHALL avisar de que se eliminará en 48 horas si no se termina de subir. Si no se completa en 7 días, el recibo y sus fotos subidas SHALL eliminarse.

#### Scenario: Resume after losing connection

- **WHEN** la persona pierde la conexión tras subir una de tres fotos y vuelve a la app
- **THEN** ve el recibo como subida incompleta y puede reintentar las dos fotos que faltan

#### Scenario: Retry only the photos that failed

- **WHEN** la persona pide continuar un recibo en subida incompleta
- **THEN** recibe enlaces de subida nuevos solo para las fotos que no llegaron y no para las que ya están guardadas

#### Scenario: Too many uploads waiting

- **WHEN** una persona ya tiene 3 recibos esperando fotos e intenta crear otro
- **THEN** no se crea y se le pide terminar o borrar uno

#### Scenario: Warning before deletion

- **WHEN** un recibo lleva 5 días como subida incompleta
- **THEN** su tarjeta muestra que se eliminará en 48 horas si no se termina de leer, y sigue permitiendo reintentar las fotos que faltan

#### Scenario: Abandoned upload

- **WHEN** un recibo lleva 7 días como subida incompleta
- **THEN** el recibo y sus fotos se eliminan

#### Scenario: Upload completed before the deadline

- **WHEN** la persona completa la subida antes de que se cumplan los 7 días
- **THEN** el recibo se lee con normalidad y no se elimina

### Requirement: Reading a receipt never duplicates its result

Entregar más de una vez el mismo trabajo de lectura, o entregarlo fuera de orden, MUST NOT duplicar líneas, recibos ni cargos de presupuesto. Una sola lectura SHALL poder procesar un recibo a la vez. Si esa lectura se interrumpe, el recibo SHALL poder retomarse cuando venza su reserva.

#### Scenario: Same job delivered twice

- **WHEN** el mismo trabajo de lectura se entrega dos veces
- **THEN** el recibo queda con un único conjunto de líneas y un único cargo de presupuesto

#### Scenario: Interrupted reading

- **WHEN** una lectura se interrumpe a mitad y su reserva vence
- **THEN** otra lectura retoma el recibo y lo termina

### Requirement: A read is saved completely or not at all

El resultado de una lectura (líneas, tienda, fecha, totales y estado) SHALL guardarse en una sola operación atómica. Un fallo al guardar MUST NOT dejar el recibo sin líneas ni con líneas parciales.

#### Scenario: Save fails midway

- **WHEN** guardar el resultado falla después de reemplazar algunas líneas
- **THEN** el recibo conserva su estado y sus líneas anteriores y la lectura se reintenta

### Requirement: Pages are combined into one receipt

La tienda SHALL tomarse de la página de inicio y, si no está, de la de final. Los totales SHALL tomarse de la última página. Las líneas SHALL unirse en orden de página, y una línea repetida en el borde entre dos páginas consecutivas SHALL contarse una sola vez.

#### Scenario: Overlapping photos

- **WHEN** la última línea de la foto 1 y la primera de la foto 2 son el mismo producto con el mismo precio
- **THEN** el recibo tiene esa línea una sola vez

#### Scenario: Same product bought twice

- **WHEN** el mismo producto aparece dos veces dentro de una misma foto
- **THEN** el recibo conserva las dos líneas

### Requirement: The purchase date can come from any page

La fecha de compra SHALL buscarse en todas las páginas. Si hay varias fechas distintas, SHALL elegirse la que acompaña la hora o el número de transacción. Una fecha que siga siendo ambigua SHALL guardarse marcada como por confirmar, sin bloquear el recibo. Una fecha fijada por la persona MUST NOT reemplazarse.

#### Scenario: Date only at the end

- **WHEN** el recibo imprime la fecha solo junto al total, en la última foto
- **THEN** el recibo guarda esa fecha como fecha de compra

#### Scenario: Purchase and return dates

- **WHEN** el recibo imprime la fecha de compra junto a la hora y, al pie, una fecha límite de devolución
- **THEN** el recibo guarda la fecha de compra

#### Scenario: Ambiguous day and month

- **WHEN** la única fecha es "03/04/26" y no hay más pistas
- **THEN** se interpreta según el país de la persona y se guarda marcada como por confirmar, con el recibo leído

### Requirement: Inconsistent reads ask for an action that reads again

Un recibo SHALL quedar en necesita revisión, con su motivo, cuando la suma de líneas con descuentos e impuestos no cuadra con el total (con una tolerancia), cuando el orden de las fotos es dudoso, cuando la moneda no es coherente o cuando la confianza es baja. Las acciones SHALL ser reordenar fotos, añadir o reemplazar una foto o volver a leer. Ninguna SHALL pedir escribir productos.

#### Scenario: Missing middle photo

- **WHEN** un recibo de dos fotos tiene líneas que suman bastante menos que su total impreso
- **THEN** queda en necesita revisión con el motivo de que faltan líneas y la sugerencia de añadir la foto del medio

#### Scenario: Photos in the wrong order

- **WHEN** el total aparece en la primera foto y la última no tiene total
- **THEN** queda en necesita revisión por orden dudoso y la persona puede volver a leerlo o borrarlo y subir las fotos en orden

#### Scenario: Store not printed

- **WHEN** ninguna foto muestra el nombre de la tienda pero las líneas cuadran con el total
- **THEN** el recibo queda leído sin tienda, no en revisión

### Requirement: Photos that are not a receipt fail with a reason

Si las fotos no muestran un recibo, o muestran más de uno, la lectura SHALL fallar con un motivo que lo diga. Ese fallo MUST NOT consumir los reintentos manuales de la persona.

#### Scenario: A photo of something else

- **WHEN** la persona sube una foto que no es un recibo
- **THEN** el recibo falla con el mensaje de que no parece un recibo y sus reintentos manuales no cambian

#### Scenario: Two receipts in one photo

- **WHEN** una foto contiene dos recibos distintos
- **THEN** el recibo falla con el mensaje de que hay más de un recibo

### Requirement: Possible duplicate receipts are flagged

Un recibo SHALL marcarse como posible duplicado cuando una de sus fotos es idéntica a la de otro recibo de la persona, o cuando coinciden la tienda, la fecha y el total. La marca MUST NOT impedir la lectura; la persona SHALL decidir si lo conserva o lo borra.

#### Scenario: Same receipt uploaded twice

- **WHEN** la persona sube de nuevo un recibo con la misma tienda, fecha y total que otro suyo
- **THEN** el recibo se lee y se muestra como posible duplicado con la opción de borrarlo

### Requirement: A failing model falls back to the next one

Cada página SHALL leerse primero con el modelo primario. Si este agota su tiempo, está saturado, falla en el servidor o devuelve una respuesta inválida, la página SHALL leerse una vez con el siguiente modelo de la cadena, y así hasta agotar el tiempo disponible para la página. Un archivo inválido o un error de credenciales MUST NOT provocar fallback.

#### Scenario: Primary model busy

- **WHEN** el modelo primario responde que está saturado
- **THEN** la página se lee con el siguiente modelo de la cadena y el recibo se completa

#### Scenario: Invalid file

- **WHEN** una foto almacenada no es una imagen válida
- **THEN** el recibo falla sin llamar a ningún modelo

### Requirement: Temporary failures are retried automatically before failing

Si una lectura falla por una causa temporal, SHALL reintentarse automáticamente hasta 3 veces con espera creciente. Agotados esos reintentos, el recibo SHALL quedar fallido y la persona SHALL poder reintentar la lectura a mano hasta 3 veces. El equipo SHALL recibir una alerta.

#### Scenario: Every model down

- **WHEN** todos los modelos de la cadena fallan en los tres intentos automáticos
- **THEN** el recibo queda fallido con un mensaje claro y la opción de reintentar

#### Scenario: Manual retries used up

- **WHEN** la persona ya reintentó un recibo 3 veces
- **THEN** la opción de reintentar deja de ofrecerse

### Requirement: Reading respects a per-person quota and a global budget

Cada persona SHALL tener un número máximo de recibos leídos por día y el sistema SHALL tener un gasto máximo de IA por mes. El gasto concurrente MUST NOT superar ese máximo. Sin cupo, el recibo SHALL quedar en espera y leerse automáticamente cuando vuelva a haber cupo, sin acción de la persona.

#### Scenario: Monthly budget used up

- **WHEN** el gasto del mes alcanza el máximo y la persona sube un recibo
- **THEN** el recibo queda en espera y se lee solo al comenzar el siguiente periodo

#### Scenario: Concurrent readings near the limit

- **WHEN** muchas lecturas empiezan a la vez con poco presupuesto restante
- **THEN** solo empiezan las que caben en el presupuesto y las demás quedan en espera

### Requirement: Stuck receipts are recovered

Un proceso periódico SHALL encontrar los recibos que llevan demasiado tiempo en cola o leyéndose y volver a encolarlos una sola vez. También SHALL reencolar los recibos en espera cuando haya cupo.

#### Scenario: Lost job

- **WHEN** un recibo lleva más tiempo del permitido en cola sin que ninguna lectura lo tome
- **THEN** el recibo se vuelve a encolar y termina de leerse

### Requirement: Receipt photos stay private and validated

Las fotos SHALL guardarse en almacenamiento privado y subirse con permisos de corta duración que limitan su tamaño a 10 MB. Antes de leerlas, SHALL validarse su tipo real y su integridad. Borrar un recibo SHALL borrar sus fotos. Los registros MUST NOT contener fotos, enlaces firmados ni texto del recibo.

#### Scenario: Oversized upload

- **WHEN** alguien intenta subir una foto de más de 10 MB con el permiso de subida
- **THEN** el almacenamiento rechaza la subida

#### Scenario: Delete a receipt

- **WHEN** la persona borra un recibo
- **THEN** sus fotos dejan de existir en el almacenamiento

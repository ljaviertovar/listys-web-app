## MODIFIED Requirements

### Requirement: A long receipt can be scanned in parts
Tras aceptar una foto, el escáner SHALL volver a la cámara con el número de fotos tomadas, para escanear la siguiente parte del mismo recibo, hasta el máximo de tres. El escáner SHALL ofrecer Done para volver a la hoja y Photos para elegir fotos del dispositivo.

#### Scenario: Scan the next part
- **WHEN** el usuario acepta una foto y quedan lugares
- **THEN** la cámara se abre de nuevo, titulada Scan Next Part y con el contador actualizado

#### Scenario: Reach the photo limit
- **WHEN** el usuario acepta la tercera foto
- **THEN** el escáner se cierra y la hoja muestra las tres fotos sin acciones para agregar más

#### Scenario: Cancel camera capture
- **WHEN** el usuario cierra el escáner antes de aceptar una captura
- **THEN** la captura no se agrega a las fotos del recibo

### Requirement: Scanned photos use the existing receipt upload flow
Las fotos escaneadas SHALL agregarse al mismo conjunto de fotos del formulario, cumplir sus límites y validaciones y enviarse al flujo de carga y lectura de recibos. Una carga iniciada desde un viaje SHALL conservar la asociación con ese viaje.

#### Scenario: Mix scanned and device photos
- **WHEN** el usuario combina escaneos y fotos del dispositivo
- **THEN** el formulario aplica el máximo de tres fotos y carga las fotos válidas juntas

#### Scenario: Upload from a shopping trip
- **WHEN** el usuario escanea y carga un recibo desde un viaje
- **THEN** el recibo conserva la asociación con ese viaje mediante el flujo de carga

## ADDED Requirements

### Requirement: Selected photos show their part of the receipt and can be reordered

Antes de subir, cada foto seleccionada SHALL mostrarse con la parte del recibo que representa según su posición: Full con una foto; Start y End con dos; Start, Middle y End con tres. El usuario SHALL poder cambiar el orden de las fotos, con puntero y con teclado, y las etiquetas SHALL actualizarse al reordenar.

#### Scenario: Three photos selected

- **WHEN** el usuario tiene tres fotos seleccionadas
- **THEN** se etiquetan Start, Middle y End en ese orden

#### Scenario: Move the end photo first

- **WHEN** el usuario mueve la foto etiquetada End a la primera posición
- **THEN** esa foto pasa a etiquetarse Start y las demás se reetiquetan según su nueva posición

### Requirement: The same photo cannot be added twice to a receipt

El formulario SHALL rechazar una foto idéntica a otra ya seleccionada para el mismo recibo y explicar por qué no se agregó.

#### Scenario: Pick the same photo again

- **WHEN** el usuario elige del dispositivo una foto idéntica a una ya seleccionada
- **THEN** la foto no se agrega y el formulario avisa de que ya está en el recibo

### Requirement: Photos are reduced and cleaned before upload

Antes de subirlas, las fotos SHALL reducirse a un tamaño legible para la lectura, orientarse según su metadata y perder sus datos de ubicación. Una foto que siga superando 10 MB o que no sea una imagen admitida SHALL rechazarse con un aviso, sin subirla.

#### Scenario: Large photo from the gallery

- **WHEN** el usuario elige una foto de 8 MB tomada con ubicación
- **THEN** se sube una versión reducida, bien orientada y sin datos de ubicación

#### Scenario: Unsupported file

- **WHEN** el usuario elige un archivo que no es una imagen admitida
- **THEN** el formulario lo rechaza con un aviso y no lo sube

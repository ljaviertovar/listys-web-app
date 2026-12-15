## ADDED Requirements

### Requirement: Receipt details are editable only after a successful read

La fecha de compra, la tienda, el grupo y la opción de contar el recibo en el gasto SHALL poder cambiarse solo cuando el recibo terminó de leerse correctamente. En cualquier otro estado, la pantalla SHALL mostrar esos controles deshabilitados y la API SHALL rechazar el cambio con un conflicto que explique que el recibo aún no está leído. Los productos, sus precios y el total MUST NOT editarse a mano.

#### Scenario: Change the store of a read receipt

- **WHEN** el usuario elige otra tienda en un recibo leído correctamente
- **THEN** el cambio se guarda

#### Scenario: Receipt still being read

- **WHEN** el usuario abre un recibo que se está leyendo
- **THEN** los controles de fecha, tienda, grupo y gasto aparecen deshabilitados

#### Scenario: Edit request for a receipt that needs review

- **WHEN** una petición intenta cambiar la fecha de un recibo que necesita revisión
- **THEN** la API responde con un conflicto y el recibo no cambia

### Requirement: An uncertain purchase date asks to be confirmed

Cuando la lectura guarda una fecha marcada como por confirmar, la pantalla del recibo SHALL mostrarla con un aviso que pida confirmarla. Confirmarla o elegir otra fecha SHALL quitar el aviso y fijar la fecha como elegida por la persona.

#### Scenario: Confirm the proposed date

- **WHEN** el usuario confirma la fecha propuesta de un recibo leído
- **THEN** el aviso desaparece y una nueva lectura no cambia esa fecha

#### Scenario: Choose a different date

- **WHEN** el usuario elige otra fecha en un recibo con fecha por confirmar
- **THEN** se guarda la fecha elegida y el aviso desaparece

### Requirement: A receipt that needs review explains what to do

Un recibo que necesita revisión SHALL mostrar su motivo y solo las acciones que vuelven a leerlo: reordenar las fotos, añadir o reemplazar una foto o volver a leer. La pantalla MUST NOT ofrecer escribir productos a mano.

#### Scenario: Missing middle photo

- **WHEN** el usuario abre un recibo que necesita revisión porque faltan líneas
- **THEN** ve el motivo y la acción de añadir una foto, y al añadirla el recibo se vuelve a leer automáticamente

### Requirement: A possible duplicate receipt is pointed out

Un recibo marcado como posible duplicado SHALL indicarlo en su pantalla y ofrecer conservarlo o borrarlo. Conservarlo SHALL quitar la marca.

#### Scenario: Keep a repeated purchase

- **WHEN** el usuario conserva un recibo marcado como posible duplicado
- **THEN** la marca desaparece y el recibo cuenta como cualquier otro

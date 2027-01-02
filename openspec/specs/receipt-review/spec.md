# Receipt Review Specification

## Purpose

Que revisar un recibo leÃ­do cueste poco sin dejar de ser una revisiÃ³n: la pantalla del recibo dice quÃ© lÃ­neas ya estÃ¡n
en la lista, cuÃ¡les son nuevas y cuÃ¡les conviene comprobar, y permite aceptar en bloque lo que coincide con seguridad.

## Requirements

### Requirement: Receipt purchase and upload dates

El escaneo SHALL extraer la fecha impresa de la compra en la misma lectura que usa para los artÃ­culos
cuando la fecha se puede determinar. La metadata SHALL mostrar la fecha de carga y la fecha de compra.

#### Scenario: Receipt without a readable purchase date

- **WHEN** la fecha impresa no se puede determinar o un recibo histÃ³rico no tiene fecha extraÃ­da
- **THEN** la metadata muestra la fecha de carga como fecha de compra con la aclaraciÃ³n "(upload date)"


### Requirement: The purchase date can be corrected from the store card

La tarjeta de la tienda de un recibo leÃ­do SHALL mostrar la fecha de compra en un campo editable con la etiqueta "Purchase date", el dÃ­a de la semana y una lÃ­nea que diga su origen: "Read from the receipt.", "Not found on the receipt." o "Set by you.". Elegir un dÃ­a SHALL guardarlo sin botÃ³n de guardar y SHALL NOT admitir un dÃ­a posterior a hoy.

#### Scenario: Date read from the receipt

- **WHEN** el escaneo encontrÃ³ la fecha de compra
- **THEN** el campo la muestra con la lÃ­nea "Read from the receipt."

#### Scenario: Date not found

- **WHEN** el escaneo no encontrÃ³ la fecha de compra
- **THEN** el campo muestra la fecha de carga y una lÃ­nea de aviso dice que se usa hasta que la persona fije la fecha impresa

#### Scenario: Choose another day

- **WHEN** la persona elige otro dÃ­a para un recibo que cuenta en el gasto y el dÃ­a cae en otro mes
- **THEN** el dÃ­a se guarda y la lÃ­nea dice "Saved." con el mes en el que cuenta ahora el recibo

#### Scenario: Day after today

- **WHEN** la persona elige un dÃ­a posterior a hoy
- **THEN** no se guarda y la lÃ­nea dice "The purchase date canâ€™t be after today."

#### Scenario: Save fails

- **WHEN** no se puede guardar el dÃ­a elegido
- **THEN** el campo conserva el dÃ­a elegido, la lÃ­nea explica quÃ© hacer y "Try Again" lo envÃ­a de nuevo

### Requirement: A purchase date set by the person is kept

Una fecha de compra fijada por la persona SHALL conservarse cuando el recibo se lea de nuevo. La lectura SHALL completar solo una fecha ausente o leÃ­da antes por el escaneo.

#### Scenario: Receipt read again

- **WHEN** la persona fijÃ³ la fecha de compra y vuelve a leer el recibo
- **THEN** la fecha de compra sigue siendo la que fijÃ³ la persona

### Requirement: A read receipt is compared with a target list

La pantalla de un recibo leÃ­do, con lÃ­neas y sin adjuntar a una compra, SHALL comparar sus lÃ­neas con una lista destino
propia del usuario: la lista a la que el recibo ya se aÃ±adiÃ³; si no, la lista a la que el usuario aÃ±adiÃ³ su recibo mÃ¡s
reciente; si no, su lista mÃ¡s antigua. La pantalla SHALL presentarla como la lista a la que irÃ¡n los artÃ­culos ("Add to"
con el selector), decir que cada lÃ­nea se compara con ella y permitir elegir otra de sus listas. MUST NOT usar el texto
"Comparing with" para el selector.

En «Compare», el usuario puede ampliar la foto para ocupar todo el visor y volver a los artículos extraídos
sin perder su selección.

#### Scenario: First receipt of a new user

- **WHEN** un usuario cuya Ãºnica lista es "Pantry" abre su primer recibo leÃ­do
- **THEN** la pantalla muestra "Add to" con "Pantry" elegida y la nota de que cada lÃ­nea se compara con esa lista

#### Scenario: Last list used

- **WHEN** el usuario tiene "Pantry" y "Office", y su Ãºltimo recibo aÃ±adido fue a "Office"
- **THEN** un recibo nuevo propone "Office" como lista destino

#### Scenario: Receipt already added to a list

- **WHEN** el usuario abre un recibo que ya aÃ±adiÃ³ a "Pantry"
- **THEN** el recibo propone "Pantry" aunque su Ãºltimo recibo fuera a otra lista

#### Scenario: Change the target list

- **WHEN** el usuario elige "Office" en el selector de lista destino
- **THEN** los estados de todas las lÃ­neas se recalculan frente a "Office"

#### Scenario: Shared lists are not targets

- **WHEN** el usuario colabora en una lista de otra persona
- **THEN** esa lista no aparece en el selector de lista destino ni se elige por defecto

#### Scenario: Deleted list

- **WHEN** la lista del Ãºltimo recibo aÃ±adido ya no existe
- **THEN** se aplica la siguiente regla y se propone la lista mÃ¡s antigua del usuario

### Requirement: Each line shows its status against the target list

Cada lÃ­nea SHALL mostrar su estado frente a la lista destino con badges de motivo propio: "In list" si coincide por nombre
o por vÃ­nculo recordado (indicando cuÃ¡ndo es recordado), "New" si no coincide y no tiene nada pendiente, "Confirm match"
si trae una coincidencia propuesta sin decidir y "No price" si el OCR no leyÃ³ su precio. Una lÃ­nea con ambos motivos
pendientes SHALL mostrar los dos badges. MUST NOT mostrarse un badge genÃ©rico "Check".

#### Scenario: Match by name

- **WHEN** la lÃ­nea "Bananas" y la lista tiene el artÃ­culo "Bananas"
- **THEN** la lÃ­nea muestra "In list"

#### Scenario: Remembered match

- **WHEN** la lÃ­nea "LECHE 2% 4L" coincide con "2% Milk 4L" por un vÃ­nculo recordado
- **THEN** la lÃ­nea muestra "In list" y que la coincidencia se recordÃ³ de un recibo anterior

#### Scenario: Line without price

- **WHEN** el OCR leyÃ³ la lÃ­nea "Yogurt" sin precio y la lÃ­nea coincide con "Yogurt"
- **THEN** la lÃ­nea muestra "No price" y "In list"

#### Scenario: Similar item

- **WHEN** la lÃ­nea "ORG BANANAS" no coincide con ningÃºn artÃ­culo y la lista tiene "Organic Bananas"
- **THEN** la lÃ­nea muestra "Confirm match" y la coincidencia propuesta "Organic Bananas"

#### Scenario: Both reasons

- **WHEN** la lÃ­nea "ORG BANANAS" no tiene precio leÃ­do y trae la propuesta "Organic Bananas"
- **THEN** la lÃ­nea muestra "Confirm match" y "No price"

#### Scenario: New line

- **WHEN** la lÃ­nea tiene precio, no coincide y no se parece a ningÃºn artÃ­culo
- **THEN** la lÃ­nea muestra "New"

### Requirement: Lines needing attention come first

La pantalla SHALL agrupar las lÃ­neas en secciones por estado, en este orden: "Needs a look", "New to <list>" y
"Matched to <list>", cada una con su nÃºmero de lÃ­neas. Dentro de cada secciÃ³n las lÃ­neas SHALL agruparse por categorÃ­a,
en el orden de categorÃ­as que usan las listas, con su nÃºmero de lÃ­neas y conservando dentro el orden del recibo. Una
secciÃ³n o categorÃ­a vacÃ­a MUST NOT mostrarse. "Matched to <list>" SHALL empezar plegada cuando hay alguna otra secciÃ³n.

#### Scenario: Mixed receipt

- **WHEN** un recibo de diez lÃ­neas tiene dos pendientes, tres nuevas y cinco en la lista
- **THEN** la pantalla muestra primero "Needs a look" con 2, despuÃ©s "New to Pantry" con 3 y al final "Matched to Pantry" con 5, plegada

#### Scenario: Categories inside a section

- **WHEN** "New to Pantry" tiene "Apples" y "Pears" de Produce y "Soap" de Household
- **THEN** la secciÃ³n muestra Produce con 2 y Household con 1, cada una con sus lÃ­neas en el orden del recibo

#### Scenario: Everything is in the list

- **WHEN** todas las lÃ­neas coinciden y tienen precio
- **THEN** solo se muestra "Matched to Pantry", desplegada, y la pantalla dice que todas coinciden y que nada necesita revisiÃ³n

### Requirement: Confident matches can be selected in bulk

La secciÃ³n "Matched to <list>" SHALL ofrecer "Include All N", que incluye todas sus lÃ­neas de una vez. Las lÃ­neas de
"Needs a look" MUST NOT incluirse con esa acciÃ³n aunque coincidan. Con todas las lÃ­neas coincidentes incluidas, la
secciÃ³n SHALL mostrar "N included" y "Undo", y "Undo" SHALL quitar solo esas lÃ­neas. Nada SHALL aparecer incluido al
abrir el recibo y el usuario SHALL poder quitar cualquier lÃ­nea antes de aÃ±adir.

#### Scenario: Bulk select

- **WHEN** el usuario pulsa "Include All 5" en "Matched to Pantry"
- **THEN** las cinco lÃ­neas quedan incluidas, la secciÃ³n muestra "5 included" y la barra de selecciÃ³n cuenta 5

#### Scenario: Undo the acceptance

- **WHEN** el usuario pulsa "Undo" tras incluir cinco lÃ­neas, con otra lÃ­nea incluida a mano
- **THEN** las cinco lÃ­neas dejan de estar incluidas y la lÃ­nea incluida a mano sigue incluida

#### Scenario: Matched line without price

- **WHEN** una lÃ­nea coincide con "Yogurt" pero no tiene precio leÃ­do
- **THEN** estÃ¡ en "Needs a look" y "Include All" de "Matched to Pantry" no la incluye

#### Scenario: Nothing preselected

- **WHEN** el usuario abre un recibo reciÃ©n leÃ­do
- **THEN** ninguna lÃ­nea estÃ¡ incluida

### Requirement: Review stays mandatory

Incluir lÃ­neas MUST NOT aÃ±adirlas a una lista: aÃ±adir SHALL seguir requiriendo la acciÃ³n de aÃ±adir de la barra y su
confirmaciÃ³n. El diÃ¡logo SHALL proponer la lista destino de la pantalla, que el usuario puede cambiar. Ninguna coincidencia
propuesta SHALL aplicarse sin una elecciÃ³n explÃ­cita del usuario, en la pantalla del recibo o en el diÃ¡logo.

#### Scenario: Add after bulk select

- **WHEN** el usuario incluye en bloque cinco lÃ­neas y pulsa la acciÃ³n de aÃ±adir
- **THEN** el diÃ¡logo propone "Pantry" y no se aÃ±ade nada hasta que el usuario confirma

#### Scenario: Suggestion left untouched

- **WHEN** el usuario aÃ±ade la lÃ­nea "ORG BANANAS" con la propuesta "Organic Bananas" sin decidir
- **THEN** la lÃ­nea se aÃ±ade como artÃ­culo nuevo y "Organic Bananas" no cambia

### Requirement: The comparison degrades to the category view

Si el usuario no tiene listas propias, si la comparaciÃ³n no carga, o mientras carga la primera vez, la pantalla SHALL
mostrar las lÃ­neas agrupadas por categorÃ­a y seleccionables como antes. Un fallo SHALL explicarse con la opciÃ³n de
reintentar la lista elegida y MUST NOT impedir incluir ni aÃ±adir lÃ­neas.

#### Scenario: Comparison fails

- **WHEN** la peticiÃ³n de coincidencias falla
- **THEN** la pantalla muestra las lÃ­neas por categorÃ­a, un aviso de que no pudo compararlas con la lista y "Try Again"

#### Scenario: Retry after changing the list

- **WHEN** la comparaciÃ³n con "Office", elegida en el selector, falla y el usuario pulsa "Try Again"
- **THEN** la pantalla vuelve a comparar con "Office"

#### Scenario: No own lists

- **WHEN** el usuario no tiene listas propias
- **THEN** la pantalla muestra las lÃ­neas por categorÃ­a sin estados ni selector de lista destino

### Requirement: Receipts outside review keep their current view

Un recibo pendiente, en lectura, fallido, sin lÃ­neas o adjunto a una compra MUST NOT mostrar estados por lÃ­nea ni
selector de lista destino; conserva la vista que ya tenÃ­a.

#### Scenario: Attached receipt

- **WHEN** el usuario abre un recibo adjunto a una compra
- **THEN** ve sus lÃ­neas sin estados ni selector, como hasta ahora

### Requirement: The photo comparison shows the same statuses

La vista que compara la foto con las lÃ­neas SHALL mostrar el mismo estado por lÃ­nea y compartir la selecciÃ³n con la
pantalla del recibo.

#### Scenario: Check a line against the photo

- **WHEN** el usuario abre la comparaciÃ³n con la foto
- **THEN** cada lÃ­nea muestra el mismo estado que en la pantalla y seleccionar allÃ­ se refleja en la pantalla

### Requirement: Changing the target list shows the comparison in place

Mientras se recalculan los estados tras elegir otra lista destino, la pantalla SHALL mantener el selector con la lista
elegida y mostrar en lugar de las secciones una tarjeta "Comparing with <list>â€¦", que SHALL reemplazarse por las
secciones al terminar. MUST NOT volver a la vista por categorÃ­as durante el cambio.

#### Scenario: Switch lists

- **WHEN** el usuario cambia la lista destino de "Pantry" a "Office"
- **THEN** ve "Comparing with Officeâ€¦" en el lugar de las secciones y despuÃ©s las secciones frente a "Office", sin pasar por la vista por categorÃ­as

#### Scenario: Selection survives the switch

- **WHEN** el usuario tenÃ­a tres lÃ­neas incluidas y cambia de lista destino
- **THEN** las tres lÃ­neas siguen incluidas tras la comparaciÃ³n

### Requirement: Proposed matches are decided on the receipt screen

Una lÃ­nea con coincidencia propuesta SHALL mostrar el artÃ­culo propuesto y tres opciones: "Confirm Match" (la vincula a
ese artÃ­culo), "Choose Another" (abre el buscador de artÃ­culos de la lista destino) y "Add as New" (se aÃ±adirÃ¡ como
artÃ­culo nuevo). Decidir MUST NOT cambiar si la lÃ­nea estÃ¡ incluida. Las decisiones pertenecen a la lista destino y SHALL
descartarse al cambiarla.

#### Scenario: Confirm a proposal

- **WHEN** el usuario pulsa "Confirm Match" en "ORG BANANAS" con la propuesta "Organic Bananas"
- **THEN** la lÃ­nea muestra que actualizarÃ¡ "Organic Bananas" y su estado de inclusiÃ³n no cambia

#### Scenario: Choose another item

- **WHEN** el usuario pulsa "Choose Another" en "ORG BANANAS" y elige "Bananas"
- **THEN** la lÃ­nea muestra que actualizarÃ¡ "Bananas"

#### Scenario: Add as new

- **WHEN** el usuario pulsa "Add as New" en "ORG BANANAS"
- **THEN** la lÃ­nea muestra que se aÃ±adirÃ¡ como artÃ­culo nuevo

#### Scenario: Decisions reset with the list

- **WHEN** el usuario confirmÃ³ "Organic Bananas" en "Pantry" y cambia la lista destino a "Office"
- **THEN** la lÃ­nea se muestra segÃºn su comparaciÃ³n con "Office", sin la decisiÃ³n anterior

### Requirement: Resolved lines move to their outcome section

Una lÃ­nea cuya coincidencia se decidiÃ³ SHALL salir de "Needs a look": a "Matched to <list>" si se vinculÃ³ a un artÃ­culo,
o a "New to <list>" si se aÃ±adirÃ¡ como nueva. Si le queda otro motivo pendiente (precio no leÃ­do) SHALL seguir en "Needs a
look" con ese badge y el resultado de su decisiÃ³n. Los contadores de las secciones SHALL actualizarse en el momento.

#### Scenario: Resolved match leaves Needs a look

- **WHEN** "Needs a look" tiene 2 lÃ­neas y el usuario confirma la propuesta de una con precio
- **THEN** "Needs a look" muestra 1 y la lÃ­nea aparece en "Matched to Pantry", cuyo contador sube en 1

#### Scenario: Resolved as new

- **WHEN** el usuario pulsa "Add as New" en una lÃ­nea con precio
- **THEN** la lÃ­nea pasa a "New to Pantry"

#### Scenario: Another reason remains

- **WHEN** el usuario confirma la propuesta de una lÃ­nea sin precio leÃ­do
- **THEN** la lÃ­nea sigue en "Needs a look" con "No price" y muestra que actualizarÃ¡ el artÃ­culo elegido

#### Scenario: Last pending line resolved

- **WHEN** el usuario resuelve la Ãºnica lÃ­nea de "Needs a look"
- **THEN** la secciÃ³n desaparece

### Requirement: Resolved decisions can be changed and undone

Una lÃ­nea resuelta SHALL mostrar su resultado ("Matches <item>" o "Adds as new item") y "Change", que vuelve a ofrecer
confirmar la propuesta, elegir otro artÃ­culo o aÃ±adirla como nueva. Cada decisiÃ³n SHALL anunciarse con un aviso con
"Undo", que restaura la decisiÃ³n anterior de la lÃ­nea y su secciÃ³n.

#### Scenario: Change a decision

- **WHEN** el usuario pulsa "Change" en una lÃ­nea que confirmÃ³ con "Organic Bananas" y elige "Add as New"
- **THEN** la lÃ­nea muestra "Adds as new item" y pasa a "New to Pantry"

#### Scenario: Undo a decision

- **WHEN** el usuario confirma "Organic Bananas" y pulsa "Undo" en el aviso
- **THEN** la lÃ­nea vuelve a "Needs a look" con "Confirm match" y los contadores vuelven a sus valores

### Requirement: Including a line is separate from matching it

La casilla de cada lÃ­nea SHALL significar incluirla en lo que se aÃ±ade a la lista, y su texto accesible SHALL decirlo
("Include <name>"). Incluir o quitar una lÃ­nea MUST NOT confirmar ni descartar su coincidencia, y decidir una coincidencia
MUST NOT incluir ni quitar la lÃ­nea.

#### Scenario: Include a line with a proposal

- **WHEN** el usuario marca la casilla de "ORG BANANAS", que trae la propuesta "Organic Bananas"
- **THEN** la lÃ­nea queda incluida y sigue mostrando "Confirm match"

#### Scenario: Screen reader label

- **WHEN** un lector de pantalla llega a la casilla de la lÃ­nea "Bananas"
- **THEN** anuncia "Include Bananas"

### Requirement: The add action says it adds and updates

Con lÃ­neas incluidas y la comparaciÃ³n lista, la barra de selecciÃ³n SHALL mostrar cuÃ¡ntas aÃ±adirÃ¡n artÃ­culos nuevos y
cuÃ¡ntas actualizarÃ¡n artÃ­culos existentes de la lista destino ("N new Â· M updated"), segÃºn las coincidencias y
decisiones actuales. La acciÃ³n y el diÃ¡logo SHALL decir que los productos nuevos se aÃ±aden y los existentes se actualizan
conservando su cantidad habitual.

#### Scenario: Mixed selection

- **WHEN** el usuario incluye dos lÃ­neas nuevas, dos que coinciden por nombre y una con la propuesta confirmada
- **THEN** la barra muestra "2 new Â· 3 updated"

#### Scenario: Without comparison

- **WHEN** la comparaciÃ³n fallÃ³ y el usuario incluye cuatro lÃ­neas
- **THEN** la barra muestra 4 incluidas y su total, sin desglose, y la acciÃ³n sigue disponible

#### Scenario: Dialog copy

- **WHEN** el usuario abre el diÃ¡logo de aÃ±adir
- **THEN** el diÃ¡logo explica que los productos nuevos se aÃ±aden a la lista y los que ya estÃ¡n se actualizan sin cambiar su cantidad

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

Un recibo que necesita revisión SHALL mostrar su motivo y ofrecer volver a leerlo, mientras le queden reintentos, o borrarlo. La pantalla MUST NOT ofrecer escribir productos a mano.

#### Scenario: Missing middle photo

- **WHEN** el usuario abre un recibo que necesita revisión porque faltan líneas
- **THEN** ve el motivo y puede volver a leerlo o borrarlo para subirlo de nuevo con todas las fotos

### Requirement: A possible duplicate receipt is pointed out

Un recibo marcado como posible duplicado SHALL indicarlo en su pantalla y ofrecer conservarlo o borrarlo. Conservarlo SHALL quitar la marca.

#### Scenario: Keep a repeated purchase

- **WHEN** el usuario conserva un recibo marcado como posible duplicado
- **THEN** la marca desaparece y el recibo cuenta como cualquier otro

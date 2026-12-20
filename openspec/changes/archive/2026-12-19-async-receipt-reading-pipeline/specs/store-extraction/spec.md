## MODIFIED Requirements

### Requirement: OCR extracts the store name from the receipt header

La lectura de un recibo SHALL intentar obtener el nombre de la tienda impreso en la cabecera, en la misma petición al
proveedor que ya extrae los artículos de cada foto, sin peticiones adicionales. En recibos de varias fotos SHALL buscarlo en la
primera foto y, si no aparece, en la última. El nombre extraído SHALL guardarse como texto crudo del recibo cuando el recibo aún no tiene uno.

#### Scenario: Header with a store name

- **WHEN** se lee un recibo de una foto cuya cabecera dice "NO FRILLS #3127"
- **THEN** el recibo queda leído con sus artículos y con el nombre crudo "NO FRILLS #3127"

#### Scenario: Long receipt in several photos

- **WHEN** se lee un recibo de tres fotos y solo la primera muestra la cabecera
- **THEN** el nombre crudo se toma de la primera foto y se hace una sola petición al proveedor por foto

#### Scenario: Store name only at the footer

- **WHEN** se lee un recibo de dos fotos cuya primera foto no muestra la tienda y la última la imprime al pie
- **THEN** el nombre crudo se toma de la última foto

#### Scenario: Re-reading keeps an existing name

- **WHEN** se vuelve a leer un recibo que ya tiene un nombre crudo
- **THEN** el nombre crudo existente se conserva

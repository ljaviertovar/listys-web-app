## ADDED Requirements

### Requirement: The trip receipt card covers every reading state

La tarjeta del recibo en el viaje SHALL tratar en cola y en espera de cupo como lectura en curso, con su tarjeta azul y, en espera, el texto de que se leerá automáticamente. Necesita revisión SHALL mostrarse con su motivo y "Open Receipt". Subida incompleta SHALL ofrecer reintentar la subida. Ningún estado SHALL ofrecer la revisión del viaje antes de que el recibo esté leído.

#### Scenario: Receipt waiting for budget

- **WHEN** el recibo subido desde el viaje queda en espera de cupo
- **THEN** la tarjeta azul dice que el recibo se leerá automáticamente, sin botones

#### Scenario: Receipt needs review

- **WHEN** el recibo subido desde el viaje necesita revisión
- **THEN** la tarjeta muestra el motivo y "Open Receipt", sin "Review Receipt"

#### Scenario: Upload interrupted

- **WHEN** el recibo subido desde el viaje quedó con la subida incompleta
- **THEN** la tarjeta ofrece reintentar la subida de las fotos que faltan

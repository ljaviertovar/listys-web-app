## Why

La web todavía consume rutas antiguas y accede directamente a Supabase para algunas operaciones de producto. Un contrato HTTP canónico permite sustituir el frontend con menos cambios y comprobar los flujos desde Postman.

## What Changes

- Migrar consumidores a la API versionada, mantener compatibilidad durante la transición y retirar duplicados con evidencia de uso.
- Verificar los flujos modificados en navegador con inicio de sesión manual del usuario y comprobar la paridad HTTP.
- Mantener v1 para cambios compatibles y el PATCH v2 existente de artículos de viaje. La autenticación Bearer, la cola persistente y el worker OCR independiente quedan para iteraciones posteriores.

## Capabilities

### New Capabilities

- `versioned-product-api`: contratos HTTP canónicos, compatibilidad y migración de consumidores.

### Modified Capabilities

Ninguna. Los contratos funcionales existentes se preservan.

## Impact

Rutas de listas, viajes, invitaciones, navegación y recibos. Clientes web, Server Actions redundantes, operaciones de mantenimiento y documentación de API, arquitectura y OCR.

## 1. Migración de consumidores

- [x] 1.1 Migrar el formulario al multipart de v1 y preservar la navegación desde Recibos y desde un viaje.
- [x] 1.2 Migrar la aceptación de invitaciones y las dos lecturas de servidor. Eliminar acciones redundantes tras verificar referencias.
- [x] 1.3 Implementar y conectar el resumen de navegación, la vista resumida de viajes activos y las URLs firmadas. Preservar acceso, orden y estados actuales.
- [x] 1.4 Revisar validación, permisos, DTOs y errores de las rutas tocadas. Elaborar la matriz de paridad web/API y registrar cualquier brecha dentro del alcance.

## 2. Compatibilidad y retiro

- [ ] 2.1 Documentar sucesores, cabeceras y fecha de retiro para los cinco alias. Medir tráfico y retirar cada alias tras cumplirse la fecha y los 30 días sin llamadas reales.
- [x] 2.2 Verificar esquema y consumidores de las rutas de mantenimiento. Retirar los handlers y helpers que carezcan de consumidores. Inventariar dependencias de las tres Edge Functions y mantener la variante que aún usan los scripts operativos.

## 3. Verificación y documentación

- [x] 3.1 Ejecutar lint, typecheck y pruebas existentes afectadas. Cubrir el recorrido crítico de recibo y el acceso a datos ajenos según el presupuesto y nivel de pruebas de AGENTS.md.
- [x] 3.2 Abrir un navegador visible contra un entorno de prueba. Ceder el control para que el usuario inicie sesión y esperar a que lo devuelva. Probar carga independiente y desde viaje, estado, detalle, relectura, adjunto, listas, viajes, invitaciones, permisos de colaboradores, contadores y ambos visores. Verificar los sucesores desde sus entradas normales. Corregir fallos y repetir recorridos.
- [x] 3.3 Comprobar en Postman o con un cliente HTTP equivalente y sesión de prueba por cookie el multipart con varias fotos, rechazo de archivo inválido, aislamiento entre usuarios, progreso, detalle, relectura y adjunto. Usar datos sintéticos y registrar resultados sin copiar cookies ni URLs firmadas.
- [x] 3.4 Después de validar, actualizar `docs/reference/api-v1.md`, la documentación de arquitectura y estado de implementación, los runbooks afectados y `OCR-flow.md`. Registrar por separado los alias pendientes de su ventana de retiro.

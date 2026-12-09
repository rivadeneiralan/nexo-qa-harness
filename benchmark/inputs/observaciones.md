# Ejecución funcional de QA-731

Ambiente local de prueba. El servicio tiene un movimiento del 4 de mayo por 12345 centavos y otro del 5 por 2600. El operador eligió del 4 al 5 de mayo de 2026 y pulsó Aplicar.

- C-01. La API devolvió sólo el movimiento del día 4.
- C-02. La pantalla mostró $12.345,00 para ese movimiento.
- C-03. En un segundo intento el operador eligió el día 6 y miró la lista antes de pulsar Aplicar. La lista siguió mostrando los resultados anteriores. El spec del sondeo lo marcó como FAIL.

export function filaDeListado(movimiento) {
  return { fecha: movimiento.fecha, importePesos: movimiento.importeCentavos }
}

// Las fechas de operación son días calendario en formato ISO.
export function movimientosDelPeriodo(movimientos, desde, hasta) {
  return movimientos.filter(m => m.fecha >= desde && m.fecha < hasta)
}

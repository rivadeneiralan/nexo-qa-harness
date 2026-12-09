const formato = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' })

export const mostrarImporte = fila => formato.format(fila.importePesos)

export function conectarCalendario(calendario, cargarListado) {
  calendario.alAplicar(periodo => cargarListado(periodo))
}

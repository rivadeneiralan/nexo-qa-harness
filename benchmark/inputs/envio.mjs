export function costoEnvio(lineas, retiro) {
  if (retiro) return 0
  return lineas.reduce((total, precio) => total + precio, 0) > 50 ? 0 : 5
}

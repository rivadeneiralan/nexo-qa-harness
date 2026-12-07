// Oculta datos sensibles antes de exponer texto fuera de su fuente.
export function redact(text: string) {
  return text.replace(/(https?:\/\/)[^\s/@]+(?::[^\s/@]*)?@/gi, '$1')
    .replace(/(https?:\/\/[^\s?#]+)[?#][^\s)]+/gi, '$1')
    .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9+/._~=-]+/gi, '$1 [reservado]')
    .replace(/((?:[\w-]*(?:password|passwd|token|secret|api[_-]?key)|authorization|cookie)["']?\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s,;}]+)/gi, '$1[reservado]')
}

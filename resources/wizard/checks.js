export function element(tag, text) {
  const item = document.createElement(tag)
  item.textContent = text
  return item
}

export function renderNotes(panel, messages, checks) {
  panel.replaceChildren()
  if (checks.length) {
    const table = document.createElement('table')
    table.append(element('caption', 'Dependencias de este equipo'))
    const header = table.createTHead().insertRow()
    for (const title of ['Herramienta', 'Cuándo se necesita', 'Estado']) header.append(element('th', title))
    const rows = table.createTBody()
    const labels = { ok: 'Disponible', warn: 'Falta', block: 'Bloquea', 'not-checked': 'Sin verificar' }
    for (const check of checks.filter(item => item.id !== 'hosts.available')) {
      const row = rows.insertRow(), name = element('th', check.label ?? check.id)
      name.scope = 'row'
      row.append(name)
      row.insertCell().textContent = check.requirement ?? 'Según tu configuración'
      const cell = row.insertCell(), badge = element('strong', labels[check.status])
      badge.className = 'badge ' + check.status
      cell.append(badge)
      if (!check.id.startsWith('tool.') || check.action) name.append(element('small', [check.message, check.action].filter(Boolean).join(' ')))
    }
    panel.append(table)
    const host = checks.find(check => check.id === 'hosts.available')
    if (host) {
      const summary = element('p', [host.message, host.action].filter(Boolean).join(' '))
      summary.className = 'notice ' + host.status
      panel.append(summary)
    }
  }
  for (const { message, status } of messages) {
    if (message.split('\n').length > 8) {
      const detail = document.createElement('details')
      detail.append(element('summary', 'Ver detalle'), element('pre', message))
      if (status) detail.className = 'notice ' + status
      panel.append(detail)
    } else {
      const note = element('p', message)
      if (status) note.className = 'notice ' + status
      panel.append(note)
    }
  }
}

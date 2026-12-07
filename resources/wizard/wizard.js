import { element, renderNotes } from './checks.js'

const get = id => document.getElementById(id)
const form = get('form'), fields = get('fields'), footer = form.querySelector('footer')
const headers = { Authorization: 'Bearer ' + location.hash.slice(1), 'Content-Type': 'application/json' }
let active, step = -1, sending = false, finished = false

function request(path, payload) {
  return fetch(path, { headers, method: 'POST', body: JSON.stringify({ id: step, ...payload }) })
}

function feedback(text, error = false) {
  get('feedback').className = error ? 'error' : ''
  get('feedback').textContent = text
}

function specialActions() {
  return active?.kind === 'select' && active.options.some(item => item.action === 'retry')
}

function value() {
  if (active.kind === 'text') return form.elements.value.value
  const selected = Array.from(fields.querySelectorAll('input:checked'), input => input.value)
  if (active.kind === 'multiselect') return selected
  if (active.kind === 'confirm') return selected[0] === 'yes'
  if (specialActions()) return active.options.find(item => item.action === 'continue')?.value
  return selected[0]
}

function enable() {
  if (!active) return
  const answer = value()
  const missing = active.kind === 'text' ? active.required !== false && !answer.trim() :
    active.kind === 'multiselect' ? active.required && !answer.length : answer === undefined
  form.querySelectorAll('button').forEach(button => { button.disabled = sending })
  get('next').disabled = sending || missing
}

function choice(type, value, label, hint, checked) {
  const row = document.createElement('label'), input = document.createElement('input')
  row.className = 'option'
  Object.assign(input, { type, name: 'choice', value, checked: Boolean(checked) })
  const description = element('span', label)
  if (hint) description.append(element('small', hint))
  row.append(input, description)
  fields.append(row)
}

function button(label) {
  const item = element('button', label)
  item.type = 'button'
  return item
}

async function selectFolder(input) {
  if (sending) return
  sending = true
  enable()
  input.readOnly = true
  feedback('Elegí una carpeta en el selector del sistema.')
  try {
    const response = await request('/pick-folder', {})
    if (!response.ok) throw Error()
    const { path } = await response.json()
    if (path) input.value = path
    feedback('')
  } catch { feedback('No pudimos abrir el selector del sistema. Podés pegar la ruta en el campo.', true) }
  finally {
    sending = false
    input.readOnly = false
    enable()
    input.focus()
  }
}

function controls(q) {
  if (q.kind === 'text') {
    const input = document.createElement('input')
    Object.assign(input, { type: 'text', name: 'value', value: q.defaultValue ?? '', placeholder: q.placeholder ?? '',
      required: q.required !== false, maxLength: 8192, autocomplete: 'off' })
    input.setAttribute('aria-labelledby', 'title')
    fields.append(element('small', input.required ? 'Campo obligatorio' : 'Campo opcional'), input)
    if (q.browseFolders) {
      const browse = button('Explorar carpetas')
      fields.append(browse)
      browse.onclick = () => void selectFolder(input)
    }
  } else if (q.kind === 'confirm') {
    choice('radio', 'yes', 'Sí, confirmar', '', q.initialValue)
    choice('radio', 'no', 'No', '', !q.initialValue)
  } else if (specialActions()) {
    for (const item of q.options.filter(item => !['continue', 'cancel'].includes(item.action))) {
      const action = button(item.label)
      action.onclick = () => void submit('/answer', item.value, item.action === 'retry' ? 'Analizando las dependencias…' : 'Procesando…')
      fields.append(action)
      if (item.hint) fields.append(element('small', item.hint))
    }
  } else {
    const multi = q.kind === 'multiselect'
    if (multi && q.required) fields.append(element('small', 'Elegí al menos una opción para continuar.'))
    for (const [index, item] of q.options.entries()) {
      const checked = multi ? q.initialValues?.includes(item.value) : q.initialValue !== undefined ? q.initialValue === item.value : index === 0
      choice(multi ? 'checkbox' : 'radio', item.value, item.label, item.hint, checked)
    }
  }
}

function render(state) {
  if (state.final) {
    finished = true
    active = undefined
    form.hidden = true
    get('notes').replaceChildren()
    const [headline, ...details] = state.final.message.split('\n')
    get('title').textContent = state.final.failed ? 'Configuración interrumpida' : headline
    get('result').className = state.final.failed ? 'notice block' : 'notice ok'
    get('result').textContent = state.final.failed ? state.final.message : details.join('\n')
    get('step').textContent = 'Sesión finalizada'
    void request('/received', {}).catch(() => {})
    return
  }
  get('command').textContent = 'nexo ' + state.command
  get('step').textContent = state.step ? 'Paso ' + state.step : 'Analizando dependencias…'
  if (!state.question || step === state.step) return
  active = state.question
  step = state.step
  get('title').textContent = active.message
  renderNotes(get('notes'), state.notes, state.checks)
  feedback('')
  fields.replaceChildren()
  controls(active)
  footer.hidden = false
  enable()
  get('title').focus()
}

async function poll() {
  try {
    const response = await fetch('/state', { headers, cache: 'no-store' })
    if (!response.ok) throw Error()
    const state = await response.json()
    if (!sending) render(state)
  } catch {
    feedback('Se perdió la conexión. Podés recargar la página o continuar en la terminal cuando Nexo te lo indique.', true)
  }
  if (!finished) setTimeout(poll, 350)
}

async function submit(path, answer, busy = 'Procesando…') {
  if (!active || sending) return
  sending = true
  enable()
  feedback(busy)
  try {
    const response = await request(path, path === '/answer' ? { value: answer } : {})
    if (response.status === 422) feedback((await response.json()).message, true)
    else if (response.ok || response.status === 409) {
      active = undefined
      footer.hidden = true
      fields.replaceChildren()
    } else throw Error()
  } catch { feedback('No pudimos confirmar la respuesta. Revisá la conexión y volvé a intentar.', true) }
  finally { sending = false; enable() }
}

form.addEventListener('input', enable)
form.addEventListener('submit', event => {
  event.preventDefault()
  if (active && !get('next').disabled) void submit('/answer', value())
})
get('cancel').onclick = () => void submit('/cancel')
void poll()

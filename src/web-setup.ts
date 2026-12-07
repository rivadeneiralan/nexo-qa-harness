import { localRedactor } from './environment.js'
import { checkText } from './checks.js'
import { spawn } from 'node:child_process'
import { localSession, PageDisconnected } from './web-session.js'
import { terminal, wizard, type Question, type Wizard } from './wizard.js'
import { redact } from './redact.js'

// La terminal sigue disponible en CI, SSH y sesiones de asistentes aunque tengan un pseudo-TTY.
export function hasDesktop(env = process.env, platform = process.platform, tty = process.stdin.isTTY && process.stdout.isTTY) {
  if (!tty || env.CI || env.SSH_CONNECTION || env.SSH_TTY || env.SSH_CLIENT || env.CODEX_CI || env.CODEX_THREAD_ID ||
      env.CODEX_SESSION_ID || env.CLAUDECODE || env.CLAUDE_CODE_ENTRYPOINT || env.TERM === 'dumb') return false
  return platform === 'win32' || platform === 'darwin' || Boolean(env.DISPLAY || env.WAYLAND_DISPLAY)
}

function openBrowser(url: string, failed: () => void) {
  const windows = process.platform === 'win32'
  const child = spawn(windows ? 'rundll32.exe' : process.platform === 'darwin' ? 'open' : 'xdg-open',
    windows ? ['url.dll,FileProtocolHandler', url] : [url], { stdio: 'ignore', windowsHide: true })
  child.once('error', failed)
  child.once('exit', code => { if (code !== 0) failed() })
  child.unref()
}

// El navegador usa posiciones para elegir opciones. Los identificadores del catálogo quedan en el proceso.
async function askPage(page: Awaited<ReturnType<typeof localSession>>, q: Question, clean: (text: string) => string) {
  const message = clean(q.message)
  if (q.kind === 'select' || q.kind === 'multiselect') {
    const options = q.options.map((option, index) => ({
      value: String(index), label: clean(option.label), hint: option.hint && clean(option.hint), action: option.action
    }))
    const indexOf = (value: string) => String(q.options.findIndex(option => option.value === value))
    const view = q.kind === 'multiselect'
      ? { ...q, options, message, initialValues: q.initialValues?.map(indexOf) }
      : { ...q, options, message, initialValue: q.initialValue && indexOf(q.initialValue) }
    const answer = await page.ask(view)
    // La sesión ya comprobó que cada posición pertenece a esta pregunta.
    const original = (index: unknown) => q.options[Number(index)].value
    return Array.isArray(answer) ? answer.map(original) : original(answer)
  }
  if (q.kind === 'text') {
    const safeDefault = q.defaultValue && clean(q.defaultValue) !== q.defaultValue ? undefined : q.defaultValue
    return page.ask({ ...q, message, defaultValue: safeDefault, placeholder: q.placeholder && clean(q.placeholder) })
  }
  return page.ask({ ...q, message })
}

// Cambia de interfaz en la pregunta pendiente sin reiniciar el plan ni elegir respuestas.
export async function browserSetup(command: 'init' | 'setup', flow: (ui: Wizard) => Promise<string>, open = openBrowser) {
  let page: Awaited<ReturnType<typeof localSession>> | undefined
  let clean = redact
  try {
    page = await localSession(command)
    const address = page.url
    console.log('Abrí el configurador local de Nexo en ' + address)
    const failed = new Promise<false>(resolve => open(address, () => resolve(false)))
    if (!await Promise.race([page.ready, failed])) { page.close(); page = undefined }
    else clean = await localRedactor(process.cwd())
  } catch { page?.close(); page = undefined }
  const fallback = 'Continuá en esta terminal. Se conservaron las elecciones que ya hiciste.'
  if (!page) console.log(fallback)
  const ui = wizard({
    get graphical() { return Boolean(page) },
    checks(rows) {
      for (const row of rows) console.log(checkText(row))
      page?.checks(rows)
    },
    note(message, status) { const safe = clean(message); console.log(safe); page?.note(safe, status) },
    async ask(q) {
      if (page) {
        console.log(clean(q.message))
        try { return await askPage(page, q, clean) }
        catch (err) {
          if (!(err instanceof PageDisconnected)) throw err
          page.close()
          page = undefined
          console.log(fallback)
        }
      }
      return terminal.ask(q)
    }
  })
  try {
    const message = await flow(ui)
    const summary = clean(message)
    await page?.finish(summary)
    return summary
  } catch (err) {
    // Los errores de librerías pueden incluir fragmentos del archivo que estaban interpretando.
    const message = err instanceof Error && err.constructor === Error && !('code' in err) ? clean(err.message) : 'Revisá los archivos de configuración y volvé a intentar.'
    await page?.finish(message, true)
    throw new Error(message)
  } finally { page?.close() }
}

import { sanitized } from './environment.js'
import { readFile } from 'node:fs/promises'

interface Run { status: string; duration?: number; retry?: number; attachments?: { path?: string }[]; errors?: { message?: string }[] }
interface Spec { id: string; title: string; file?: string; tests: { projectName?: string; status?: string; results: Run[] }[] }
interface Suite { suites?: Suite[]; specs?: Spec[] }

// Normaliza resultados observados del reporter conservando sus variantes.
export function playwrightResults(report: { suites: Suite[]; errors?: { message?: string }[] }, source: string) {
  const tests = []
  function* specs(suites: Suite[]): Generator<Spec> {
    for (const suite of suites) {
      yield* suite.specs ?? []
      yield* specs(suite.suites ?? [])
    }
  }
  if (!Array.isArray(report?.suites)) throw new Error('Se esperaba un reporte JSON de Playwright con suites.')
  for (const spec of specs(report.suites)) {
    for (const test of spec.tests) {
      tests.push({ id: spec.id, title: spec.title, file: spec.file, project: test.projectName, outcome: test.status,
        attempts: test.results.map(run => ({ status: run.status, durationMs: run.duration, retry: run.retry,
          errors: run.errors?.map(e => e.message).filter(Boolean), evidence: run.attachments?.map(a => a.path).filter(Boolean) })) })
    }
  }
  return { source, errors: report.errors?.map(e => e.message).filter(Boolean), tests }
}

// Lee el reporte elegido y devuelve los resultados normalizados.
export async function resultsCommand(file: string) {
  const raw = await readFile(file, 'utf8')
  try {
    const report = playwrightResults(JSON.parse(raw),file)
    const excerpt = (s:string | undefined) => s?.split(/\r?\n/)[0].slice(0,240)
    report.errors = report.errors?.map(excerpt)
    for (const item of report.tests) for (const run of item.attempts) run.errors = run.errors?.map(excerpt)
    return JSON.stringify(await sanitized(process.cwd(),report),null,2)
  }
  catch { throw new Error('Reporte Playwright inválido. Revisá el JSON o analizá la evidencia como texto local.') }
}

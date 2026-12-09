import { fetchCommand } from './fetch-refs.js'
import { mapCommand } from './component-map.js'
import { configureInventory, loadInventory, inventoryReport, wizardInventory, type Inventory } from './repo-inventory.js'
import { applyPlan, type Files } from './install.js'
import { confirm } from '@clack/prompts'
import { answer } from './ui.js'
import { readProject } from './project.js'
import { verifyRepo, branchRef, readLegacyRepos, type Repo } from './git-repo.js'
export * from './git-repo.js'

// Limita la consulta a clones activos y admite selecciones heredadas.
export async function readRepos(root: string, inventory?: Inventory): Promise<Repo[]> {
  inventory ??= await loadInventory(root)
  return inventory ? inventory.clones.filter(c => !c.excluded && !c.absent) : readLegacyRepos(root)
}

// Comprueba los clones individualmente para que un fallo no oculte los demás.
export async function repoReport(repos: Repo[]) {
  const rows = []
  for (const repo of repos) {
    try {
      await verifyRepo(repo)
      const branches = repo.branches.map(name => {
        try { return branchRef(repo, name) } catch (err) { return { name, error: (err as Error).message } }
      })
      rows.push({ ...repo, branches })
    } catch (err) { rows.push({ ...repo, error: 'Repositorio inaccesible o movido. ' + (err as Error).message }) }
  }
  return rows
}

// Resume el alcance y señala las ubicaciones que requieren revisión.
export function summarizeRepos(rows: Awaited<ReturnType<typeof repoReport>>) {
  if (!rows.length) return 'Sin repositorios del producto seleccionados.'
  const lines = ['Repositorios del producto seleccionados: ' + rows.length + '. Detalle en nexo repos.']
  for (const row of rows) {
    if ('error' in row) {
      lines.push(row.path + ' — ' + row.error)
      continue
    }
    for (const branch of row.branches) {
      if ('error' in branch) lines.push(row.path + ' — ' + branch.error)
    }
  }
  return lines.join('\n')
}

// Interpreta la acción de inventario y conserva su formato de salida.
export async function reposCommand(args: string[], root = process.cwd()) {
  if (!await readProject(root)) throw new Error('Ejecutá nexo init en este proyecto.')
  if (args[0] === 'fetch') return fetchCommand(root,args.slice(1))
  if (args[0] === 'map') return mapCommand(root,args.slice(1))
  const inventory = await loadInventory(root)
  if (args.join(' ')==='inventory') {
    if (inventory) return JSON.stringify(inventoryReport(inventory),null,2)
    return JSON.stringify({legacy:await readLegacyRepos(root), next:'Confirmá el inventario con nexo repos configure.'},null,2)
  }
  if (!args.length) {
    if (!inventory) return JSON.stringify(await repoReport(await readLegacyRepos(root)),null,2)
    if (process.stdout.isTTY) return JSON.stringify(inventoryReport(inventory),null,2)
    for (const message of inventory.warnings) console.error(message)
    return JSON.stringify(inventory.clones.filter(c=>!c.absent && !c.excluded).map(c=>({
      id:c.id,path:c.path,branches:c.branches.map(name=>{
        const matches=c.refs.filter(r=>r===name || r==='refs/heads/'+name || r.startsWith('refs/remotes/') && (r.slice(13)===name || r.split('/').slice(3).join('/')===name))
        if (!matches.length || new Set(matches.map(r=>c.commits?.[r])).size!==1) return {name,error:'Referencia ausente o ambigua.'}
        return {name,ref:matches[0],commit:c.commits?.[matches[0]]}
      })
    })),null,2)
  }
  if (args.join(' ') !== 'configure') return configureInventory(root,args)
  const files: Files = new Map(), originals: Files = new Map()
  await wizardInventory(root,files,originals)
  if (files.size && answer(await confirm({message:'¿Querés guardar el inventario?',initialValue:false}))) await applyPlan(root,files,originals)
  return 'Terminó la configuración del inventario.'
}

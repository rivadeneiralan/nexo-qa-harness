vi.mock('../src/learnings', () => ({ recall: async () => [], verifyKnowledge: async () => {} }))
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { expect, test, vi } from 'vitest'
import { refreshPlan, refreshRepo } from '../src/refresh-repo'
import { discoverRepos } from '../src/repos'
import { writePrivate } from '../src/private'
import { auditCommand } from '../src/audit'
import { saveSnapshot } from '../src/work'

test('mantiene archivos ignorados y permite analizar otra rama por SHA remoto sin checkout', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nexo-alcance-'))
  const git = (cwd:string,...args:string[]) => execFileSync('git',['-c','user.name=QA','-c','user.email=qa@example.invalid',...args], {cwd, encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim()
  try {
    git(root,'init','-qb','qa','api')
    const remote = join(root,'api')
    await writeFile(join(remote,'.gitignore'),'equipo.txt\n')
    git(remote,'add','.'); git(remote,'commit','-qm','base')
    git(root,'clone','-q',remote,'local')
    const [repo] = await discoverRepos(join(root,'local'))
    git(remote,'switch','-qc','feature/QA-123')
    git(remote,'commit','--allow-empty','-qm','QA-123')
    const feature = git(remote,'rev-parse','HEAD')
    git(remote,'switch','-q','qa')
    const sync = await refreshRepo(repo,(await refreshPlan(repo)).confirmation,'feature/QA-123')
    expect(sync.revision).toBe(feature)
    expect(git(repo.path,'branch','--show-current')).toBe('qa')
    expect(sync.head).not.toBe(feature)
    await writeFile(join(repo.path,'equipo.txt'),'privado')
    await writeFile(join(remote,'equipo.txt'),'remoto')
    git(remote,'add','-f','equipo.txt'); git(remote,'commit','-qm','archivo nuevo')
    await expect(refreshRepo(repo,(await refreshPlan(repo)).confirmation)).rejects.toThrow('ignorado')
    expect(await readFile(join(repo.path,'equipo.txt'),'utf8')).toBe('privado')
    git(repo.path,'remote','add','equipo','https://git.example/equipo/api.git')
    const story = {origin:'jira',id:'QA-123',description:'Ver https://git.example/equipo/api/pull/12 y https://git.example/equipo/bff/-/merge_requests/17'}
    const {key} = await saveSnapshot(root,['jira','fixture','QA-123'],story,{})
    await writePrivate(root,'repos',[{...repo,branches:['qa']}])
    const scope=JSON.parse(await auditCommand([key],root))
    expect(scope.scope[0].references).toEqual(['https://git.example/equipo/api/pull/12'])
    expect(scope.pendingRepositories[0].repository).toBe('git.example/equipo/bff')
  } finally { await rm(root,{recursive:true,force:true}) }
},20000)

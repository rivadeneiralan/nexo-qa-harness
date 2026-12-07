import { STSClient, GetCallerIdentityCommand } from '@aws-sdk/client-sts'
const client = new STSClient({})
try {
  await client.send(new GetCallerIdentityCommand({}), { abortSignal: AbortSignal.timeout(10000) })
  console.log('Identidad AWS disponible.')
} catch {
  console.error('No se pudo confirmar la identidad AWS. Revisá región, perfil y sesión.')
  process.exitCode = 1
} finally {
  client.destroy()
}

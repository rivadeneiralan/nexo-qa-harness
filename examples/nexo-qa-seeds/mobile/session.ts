export function sessionOptions(env: NodeJS.ProcessEnv) {
  const platformName = env.QA_PLATFORM
  if (platformName !== 'Android' && platformName !== 'iOS') throw new Error('Definí QA_PLATFORM como Android o iOS.')
  if (!env.QA_APP || !env.QA_DEVICE) throw new Error('Indicá QA_APP y QA_DEVICE para el dispositivo de prueba.')
  const server = new URL(env.QA_APPIUM_URL || 'http://127.0.0.1:4723')
  if (server.protocol !== 'http:' && server.protocol !== 'https:') throw new Error('Revisá QA_APPIUM_URL.')
  return {
    protocol: server.protocol === 'https:' ? 'https' as const : 'http' as const,
    hostname: server.hostname, port: Number(server.port || (server.protocol === 'https:' ? 443 : 80)), path: server.pathname,
    capabilities: {
      platformName, 'appium:automationName': platformName === 'Android' ? 'UiAutomator2' : 'XCUITest',
      'appium:deviceName': env.QA_DEVICE, 'appium:app': env.QA_APP,
      ...(env.QA_UDID && { 'appium:udid': env.QA_UDID })
    }
  }
}

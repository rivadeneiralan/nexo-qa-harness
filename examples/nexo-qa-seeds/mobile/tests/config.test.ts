import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sessionOptions } from '../session.ts'

for (const [platform, driver] of [['Android', 'UiAutomator2'], ['iOS', 'XCUITest']]) {
  test('configura ' + platform, () => {
    const config = sessionOptions({ QA_PLATFORM: platform, QA_DEVICE: 'Demo', QA_APP: '/apps/demo' })
    assert.equal(config.capabilities['appium:automationName'], driver)
    assert.equal(config.port, 4723)
  })
}

import { expect as base } from '@playwright/test'
import { type Contract } from '../../src/openapi/document.js'
import { validateContract, type Target } from '../../src/openapi/validate.js'
export const expect = base.extend({
  toMatchContract(value: unknown, document: Contract, target: Target) {
    const errors = validateContract(value, document, target)
    return {
      pass: errors.length === 0,
      message: () =>
        errors.length ? 'OPENAPI: ' + errors.join(', ') : 'El payload cumple el contrato',
    }
  },
})

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { costoEnvio } from './envio.mjs'
test('domicilio de importe mayor al umbral', () => assert.equal(costoEnvio([51], false), 0))
test('retiro de importe bajo', () => assert.equal(costoEnvio([1], true), 0))

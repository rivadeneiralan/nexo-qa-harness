import { test, expect } from '../fixture/test.js'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import type { S3Client } from '@aws-sdk/client-s3'
import type { SQSClient } from '@aws-sdk/client-sqs'
import type { BatchClient } from '@aws-sdk/client-batch'
import { AwsScope, poll } from '../../src/aws/scope.js'
import { TestObject } from '../../src/aws/s3.js'
import { TestQueue } from '../../src/aws/sqs.js'
import { TestJobs } from '../../src/aws/batch.js'
import { CleanupRegistry } from '../../src/test-run/cleanup-registry.js'
const allowed = { QA_ENV: 'sandbox', QA_AWS_WRITE_ENV: 'sandbox' }
/**
 * Upload and download a test object using an SDK double.
 * Cleanup deletes only the created key and leaves existing files intact.
 */
test('Manage one S3 object', async ({ owner }) => {
  const calls: string[] = []
  const client = {
    async send(cmd: {
      constructor: { name: string }
      input: { Key: string; Bucket: string; IfNoneMatch?: string }
    }) {
      calls.push(cmd.constructor.name)
      expect(cmd.input.Key).toBe(owner + '/sample.bin')
      expect(cmd.input.Bucket).toBe('synthetic')
      if (cmd.constructor.name === 'PutObjectCommand') expect(cmd.input.IfNoneMatch).toBe('*')
      return { Body: { transformToByteArray: async () => Buffer.from('sample') } }
    },
  } as unknown as S3Client
  const cleanup = new CleanupRegistry()
  await expect(
    new TestObject(client, 'synthetic', new AwsScope(owner, {}), cleanup).upload(Buffer.alloc(0)),
  ).rejects.toThrow('autorización')
  const obj = new TestObject(client, 'synthetic', new AwsScope(owner, allowed), cleanup)
  const dir = await mkdtemp(join(tmpdir(), 'qa-s3-'))
  cleanup.add(() => rm(dir, { recursive: true, force: true }))
  await cleanup.run(async () => {
    await obj.upload(Buffer.from('sample'))
    await obj.download(join(dir, 'sample'))
    expect(await readFile(join(dir, 'sample'), 'utf8')).toBe('sample')
    await expect(obj.download(join(dir, 'sample'))).rejects.toThrow('EEXIST')
  })
  await obj.remove()
  expect(calls).toEqual([
    'PutObjectCommand',
    'GetObjectCommand',
    'GetObjectCommand',
    'DeleteObjectCommand',
  ])
})
/**
 * Receive a message from an attempt-specific queue.
 * A foreign delivery is returned immediately and only an owned receipt is deleted.
 */
test('Protect foreign SQS deliveries', async ({ owner }) => {
  const calls: string[] = []
  const url = 'https://queue.invalid/' + owner
  let foreign = true
  const client = {
    async send(cmd: {
      constructor: { name: string }
      input: { QueueUrl: string; ReceiptHandle?: string; VisibilityTimeout?: number }
    }) {
      calls.push(cmd.constructor.name)
      expect(cmd.input.QueueUrl).toBe(url)
      if (cmd.constructor.name === 'ReceiveMessageCommand')
        return {
          Messages: [
            {
              MessageId: foreign ? 'other' : 'sample',
              ReceiptHandle: foreign ? 'foreign' : 'owned',
              Body: 'test',
              MessageAttributes: { owner: { StringValue: owner } },
            },
          ],
        }
      if (cmd.constructor.name === 'ChangeMessageVisibilityCommand')
        expect(cmd.input.VisibilityTimeout).toBe(0)
      if (cmd.constructor.name === 'DeleteMessageCommand')
        expect(cmd.input.ReceiptHandle).toBe('owned')
      return { MessageId: 'sample' }
    },
  } as unknown as SQSClient
  const scope = new AwsScope(owner, allowed),
    cleanup = new CleanupRegistry()
  expect(() => new TestQueue(client, 'https://queue.invalid/shared', scope, cleanup)).toThrow(
    'exclusiva',
  )
  const queue = new TestQueue(client, url, scope, cleanup)
  await queue.send('test')
  await expect(queue.receive(1000)).rejects.toThrow('compartida')
  foreign = false
  expect(await queue.receive(1000)).toHaveProperty('body', 'test')
  await queue.remove('foreign')
  await cleanup.drain()
  expect(calls).toEqual([
    'SendMessageCommand',
    'ReceiveMessageCommand',
    'ChangeMessageVisibilityCommand',
    'ReceiveMessageCommand',
    'DeleteMessageCommand',
  ])
})
/**
 * Track a submitted job through terminal and pending states.
 * Failed jobs and deadlines are distinct and only owned running jobs terminate.
 */
test('Bound Batch waits and cleanup', async ({ owner }) => {
  const scope = new AwsScope(owner, allowed),
    cleanup = new CleanupRegistry()
  let status = 'SUCCEEDED'
  const calls: string[] = []
  const client = {
    async send(cmd: {
      constructor: { name: string }
      input: { jobId?: string; jobName?: string }
    }) {
      calls.push(cmd.constructor.name)
      if (cmd.constructor.name === 'SubmitJobCommand') expect(cmd.input.jobName).toBe(owner)
      if (cmd.constructor.name === 'TerminateJobCommand') expect(cmd.input.jobId).toBe('owned')
      return { jobId: 'owned', jobs: [{ jobId: 'owned', status }] }
    },
  } as unknown as BatchClient
  const jobs = new TestJobs(client, 'test-queue', 'test-definition', scope, cleanup)
  const id = await jobs.start()
  await jobs.list('RUNNING')
  expect(await jobs.wait(id, 1000)).toBe('SUCCEEDED')
  status = 'FAILED'
  await expect(jobs.wait(id, 1000)).rejects.toThrow('FAILED')
  status = 'RUNNING'
  await expect(jobs.wait(id, 25)).rejects.toThrow('plazo')
  await expect(poll(0, async () => undefined)).rejects.toThrow('Plazo')
  await jobs.terminate('foreign')
  await cleanup.drain()
  expect(calls.filter((c) => c === 'TerminateJobCommand')).toHaveLength(1)
})

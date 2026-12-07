import {
  SQSClient,
  SendMessageCommand,
  ReceiveMessageCommand,
  DeleteMessageCommand,
  ChangeMessageVisibilityCommand,
} from '@aws-sdk/client-sqs'
import { AwsScope, bounded, poll } from './scope.js'
import type { CleanupRegistry } from '../test-run/cleanup-registry.js'
export class TestQueue {
  private pending?: { id: string; handle?: string }
  constructor(
    private client: Pick<SQSClient, 'send'>,
    private url: string,
    private scope: AwsScope,
    private cleanup: CleanupRegistry,
  ) {
    const queue = new URL(url)
    if (
      scope.owner.length > 80 ||
      queue.protocol !== 'https:' ||
      queue.search ||
      queue.hash ||
      queue.username ||
      queue.password ||
      queue.pathname.split('/').pop() !== scope.owner
    )
      throw new Error('Se requiere una cola exclusiva con el nombre de este intento')
  }
  async send(body: string) {
    this.scope.write()
    if (this.pending) throw new Error('SQS: completá el mensaje pendiente antes de enviar otro')
    const result = await this.client.send(
      new SendMessageCommand({
        QueueUrl: this.url,
        MessageBody: body,
        MessageAttributes: { owner: { DataType: 'String', StringValue: this.scope.owner } },
      }),
      bounded(),
    )
    if (!result.MessageId) throw new Error('SQS: falta la confirmación de envío')
    const pending: { id: string; handle?: string } = { id: result.MessageId }
    this.pending = pending
    this.cleanup.add(async () => {
      if (this.pending !== pending) return
      const handle = pending.handle ?? (await this.receive(5000)).handle
      await this.remove(handle)
    })
    return pending.id
  }
  async receive(limitMs: number) {
    this.scope.write()
    const pending = this.pending
    if (!pending || pending.handle) throw new Error('No hay un mensaje propio por recibir')
    return poll(limitMs, async (signal) => {
      const { Messages } = await this.client.send(
        new ReceiveMessageCommand({
          QueueUrl: this.url,
          MaxNumberOfMessages: 1,
          WaitTimeSeconds: 1,
          MessageAttributeNames: ['owner'],
        }),
        { abortSignal: signal },
      )
      const msg = Messages?.[0]
      if (!msg) return
      const handle = msg.ReceiptHandle
      if (!handle) throw new Error('SQS: falta el receipt handle')
      if (
        msg.MessageId !== pending.id ||
        msg.MessageAttributes?.owner?.StringValue !== this.scope.owner
      ) {
        await this.client.send(
          new ChangeMessageVisibilityCommand({
            QueueUrl: this.url,
            ReceiptHandle: handle,
            VisibilityTimeout: 0,
          }),
          bounded(),
        )
        throw new Error('SQS: cola compartida; se devolvió el mensaje sin borrarlo')
      }
      pending.handle = handle
      return { body: msg.Body, handle, id: pending.id }
    })
  }
  async remove(handle: string) {
    this.scope.write()
    if (this.pending?.handle !== handle) return
    await this.client.send(
      new DeleteMessageCommand({ QueueUrl: this.url, ReceiptHandle: handle }),
      bounded(),
    )
    this.pending = undefined
  }
}

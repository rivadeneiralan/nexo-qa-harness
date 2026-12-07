import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3'
import { writeFile } from 'node:fs/promises'
import { AwsScope, bounded } from './scope.js'
import type { CleanupRegistry } from '../test-run/cleanup-registry.js'
export class TestObject {
  private uploaded = false
  readonly key: string
  constructor(
    private client: Pick<S3Client, 'send'>,
    private bucket: string,
    private scope: AwsScope,
    private cleanup: CleanupRegistry,
  ) {
    this.key = scope.owner + '/sample.bin'
  }
  async upload(body: Uint8Array) {
    this.scope.write()
    await this.client.send(
      new PutObjectCommand({ Bucket: this.bucket, Key: this.key, Body: body, IfNoneMatch: '*' }),
      bounded(),
    )
    this.uploaded = true
    this.cleanup.add(() => this.remove())
  }
  async get() {
    if (!this.uploaded) throw new Error('Objeto sin crear en este intento')
    const response = await this.client.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: this.key }),
      bounded(),
    )
    if (!response.Body) throw new Error('Objeto S3 sin contenido')
    return response.Body.transformToByteArray()
  }
  async download(path: string) {
    await writeFile(path, await this.get(), { flag: 'wx' })
  }
  async remove() {
    if (!this.uploaded) return
    this.scope.write()
    await this.client.send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key: this.key }),
      bounded(),
    )
    this.uploaded = false
  }
}

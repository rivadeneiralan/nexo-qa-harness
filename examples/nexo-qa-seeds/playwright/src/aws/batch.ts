import {
  BatchClient,
  SubmitJobCommand,
  DescribeJobsCommand,
  ListJobsCommand,
  TerminateJobCommand,
  type JobStatus,
} from '@aws-sdk/client-batch'
import { AwsScope, bounded, poll } from './scope.js'
import type { CleanupRegistry } from '../test-run/cleanup-registry.js'
export class TestJobs {
  private owned = new Set<string>()
  constructor(
    private client: Pick<BatchClient, 'send'>,
    private queue: string,
    private definition: string,
    private scope: AwsScope,
    private cleanup: CleanupRegistry,
  ) {}
  async start() {
    this.scope.write()
    const { jobId } = await this.client.send(
      new SubmitJobCommand({
        jobQueue: this.queue,
        jobDefinition: this.definition,
        jobName: this.scope.owner,
      }),
      bounded(),
    )
    if (!jobId) throw new Error('Batch: falta el identificador del job')
    this.owned.add(jobId)
    this.cleanup.add(() => this.terminate(jobId))
    return jobId
  }
  list(status: JobStatus, nextToken?: string) {
    return this.client.send(
      new ListJobsCommand({ jobQueue: this.queue, jobStatus: status, nextToken }),
      bounded(),
    )
  }
  async status(id: string, signal = bounded().abortSignal) {
    const res = await this.client.send(new DescribeJobsCommand({ jobs: [id] }), {
      abortSignal: signal,
    })
    return res.jobs?.find((job) => job.jobId === id)?.status
  }
  async wait(id: string, limitMs: number) {
    return poll(limitMs, async (signal) => {
      const status = await this.status(id, signal)
      if (status === 'FAILED') throw new Error('Batch: el job terminó con FAILED')
      if (status === 'SUCCEEDED') return status
    })
  }
  async terminate(id: string) {
    if (!this.owned.has(id)) return
    this.scope.write()
    const status = await this.status(id)
    if (status !== 'SUCCEEDED' && status !== 'FAILED')
      await this.client.send(
        new TerminateJobCommand({ jobId: id, reason: 'QA test cleanup' }),
        bounded(),
      )
    this.owned.delete(id)
  }
}

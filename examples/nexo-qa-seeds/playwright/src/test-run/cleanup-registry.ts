export class CleanupRegistry {
  private readonly actions: (() => Promise<void>)[] = []
  add(action: () => Promise<void>) {
    this.actions.push(action)
  }
  async drain() {
    const errors: unknown[] = []
    while (this.actions.length) {
      try {
        await this.actions.pop()!()
      } catch (error) {
        errors.push(error)
      }
    }
    if (errors.length)
      throw new AggregateError(errors, 'TEARDOWN: fallaron ' + errors.length + ' compensaciones', {
        cause: errors[0],
      })
  }
  async run<T>(body: () => Promise<T>): Promise<T> {
    let result: T
    try {
      result = await body()
    } catch (original) {
      try {
        await this.drain()
      } catch (cleanup) {
        throw new AggregateError([original, cleanup], 'Fallaron la operación y el teardown', {
          cause: original,
        })
      }
      throw original
    }
    await this.drain()
    return result
  }
}

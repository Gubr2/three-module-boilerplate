export default class WorkerTime {
  elapsed: number
  delta: number

  constructor() {
    this.elapsed = 0
    this.delta = 0
  }

  sync(_elapsed: number, _delta: number): void {
    this.elapsed = _elapsed
    this.delta = _delta
  }
}

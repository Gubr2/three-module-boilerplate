import { Vector2, MathUtils } from 'three/webgpu'

import type { MouseSnapshot } from './Protocol'

export default class WorkerMouse {
  isMouseHolding: boolean
  isMouseMoved: boolean
  width: number
  height: number
  default: Vector2
  normalized: {
    current: Vector2
    previous: Vector2
  }
  direction: Vector2
  pace: {
    default: number
    separated: Vector2
  }
  drag: {
    start: Vector2
    distance: {
      default: number
      separated: Vector2
    }
    side: 'left' | 'right' | 'top' | 'bottom'
    pace: {
      default: number
      separated: Vector2
    }
  }

  constructor(_width: number, _height: number) {
    this.isMouseHolding = false
    this.isMouseMoved = false
    this.width = _width
    this.height = _height
    this.default = new Vector2()
    this.normalized = {
      current: new Vector2(),
      previous: new Vector2(),
    }
    this.direction = new Vector2()
    this.pace = {
      default: 0,
      separated: new Vector2(),
    }
    this.drag = {
      start: new Vector2(),
      distance: {
        default: 0,
        separated: new Vector2(),
      },
      side: 'left',
      pace: {
        default: 0,
        separated: new Vector2(),
      },
    }
  }

  /*
    Sync
  */
  sync(_snapshot: MouseSnapshot): void {
    this.width = _snapshot.width
    this.height = _snapshot.height
    this.isMouseHolding = _snapshot.isMouseHolding
    this.isMouseMoved = _snapshot.isMouseMoved
    this.default.set(_snapshot.defaultX, _snapshot.defaultY)
    this.normalized.current.set(_snapshot.normalizedCurrentX, _snapshot.normalizedCurrentY)
    this.normalized.previous.set(_snapshot.normalizedPreviousX, _snapshot.normalizedPreviousY)
    this.direction.set(_snapshot.directionX, _snapshot.directionY)
    this.pace.default = _snapshot.paceDefault
    this.pace.separated.set(_snapshot.paceSeparatedX, _snapshot.paceSeparatedY)
    this.drag.start.set(_snapshot.dragStartX, _snapshot.dragStartY)
    this.drag.distance.default = _snapshot.dragDistanceDefault
    this.drag.distance.separated.set(_snapshot.dragDistanceSeparatedX, _snapshot.dragDistanceSeparatedY)
    this.drag.side = _snapshot.dragSide
    this.drag.pace.default = _snapshot.dragPaceDefault
    this.drag.pace.separated.set(_snapshot.dragPaceSeparatedX, _snapshot.dragPaceSeparatedY)
  }

  /*
    Create Eased Movement
  */
  createEasedMovement(_amount: number) {
    const value = new Vector2()
    let amount = _amount

    const update = (_delta: number) => {
      value.x = MathUtils.damp(value.x, this.default.x, amount, _delta)
      value.y = MathUtils.damp(value.y, this.default.y, amount, _delta)
    }

    const setAmount = (_amount: number) => {
      amount = _amount
    }

    return { value, update, setAmount }
  }

  /*
    Create Eased Normalized
  */
  createEasedNormalized(_amount: number) {
    const value = new Vector2()
    let amount = _amount

    const update = (_delta: number) => {
      value.x = MathUtils.damp(value.x, this.normalized.current.x, amount, _delta)
      value.y = MathUtils.damp(value.y, this.normalized.current.y, amount, _delta)
    }

    const setAmount = (_amount: number) => {
      amount = _amount
    }

    return { value, update, setAmount }
  }

  /*
    Create Eased Direction
  */
  createEasedDirection(_amount: number) {
    const value = new Vector2()
    let amount = _amount

    const update = (_delta: number) => {
      value.x = MathUtils.damp(value.x, this.direction.x, amount, _delta)
      value.y = MathUtils.damp(value.y, this.direction.y, amount, _delta)
    }

    const setAmount = (_amount: number) => {
      amount = _amount
    }

    return { value, update, setAmount }
  }

  /*
    Create Eased Pace
  */
  createEasedPace(_amount: number) {
    const value = {
      default: 0,
      separated: new Vector2(),
    }
    let amount = _amount

    const update = (_delta: number) => {
      value.default = MathUtils.damp(value.default, this.pace.default, amount, _delta)
      value.separated.x = MathUtils.damp(value.separated.x, this.pace.separated.x, amount, _delta)
      value.separated.y = MathUtils.damp(value.separated.y, this.pace.separated.y, amount, _delta)
    }

    const setAmount = (_amount: number) => {
      amount = _amount
    }

    return { value, update, setAmount }
  }

  /*
    Create Eased Drag
  */
  createEasedDrag(_amount: number) {
    const value = {
      distance: {
        default: 0,
        separated: new Vector2(),
      },
      pace: {
        default: 0,
        separated: new Vector2(),
      },
    }
    let amount = _amount

    const update = (_delta: number) => {
      value.distance.default = MathUtils.damp(value.distance.default, this.drag.distance.default, amount, _delta)
      value.distance.separated.x = MathUtils.damp(value.distance.separated.x, this.drag.distance.separated.x, amount, _delta)
      value.distance.separated.y = MathUtils.damp(value.distance.separated.y, this.drag.distance.separated.y, amount, _delta)
      value.pace.default = MathUtils.damp(value.pace.default, this.drag.pace.default, amount, _delta)
      value.pace.separated.x = MathUtils.damp(value.pace.separated.x, this.drag.pace.separated.x, amount, _delta)
      value.pace.separated.y = MathUtils.damp(value.pace.separated.y, this.drag.pace.separated.y, amount, _delta)
    }

    const setAmount = (_amount: number) => {
      amount = _amount
    }

    return { value, update, setAmount }
  }
}

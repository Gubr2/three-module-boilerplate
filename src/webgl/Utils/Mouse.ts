import { Vector2, MathUtils } from 'three/webgpu'

import Gl from '../Gl'
import type { MouseSnapshot } from '../Worker/Protocol'

interface Params {
  limitToBounds: boolean
}

export default class Mouse {
  gl: Gl

  dom!: HTMLElement | undefined

  bounds: any

  params: Params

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
  events!: Record<string, (_event: any) => void>

  constructor(_dom?: HTMLElement, _params?: Params) {
    this.gl = new Gl()

    /* 
      DOM
    */
    this.dom = _dom

    /* 
      Bound
    */
    this.bounds = this.dom
      ? this.getPositionOfDom()
      : {
          left: 0,
          top: 0,
          width: window.innerWidth,
          height: window.innerHeight,
          right: window.innerWidth,
          bottom: window.innerHeight,
        }

    /* 
      Params
    */
    this.params = {
      limitToBounds: _params?.limitToBounds || false,
    }

    /* 
      Flags
    */
    this.isMouseHolding = false
    this.isMouseMoved = false

    /* 
      Sizes
    */
    this.width = this.bounds.width
    this.height = this.bounds.height

    /* 
      Default
    */
    this.default = new Vector2()

    /* 
      Normalized
    */
    this.normalized = {
      current: new Vector2(),
      previous: new Vector2(),
    }

    /* 
      Direction
    */
    this.direction = new Vector2()

    /* 
      Pace
    */
    this.pace = {
      default: 0,
      separated: new Vector2(),
    }

    /* 
      Drag
    */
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

    // // // // // // // // // // // // // // // //
    // EVENTS

    // Bound once, so dispose removes the same references
    this.events = {
      mousemove: this.mousemove.bind(this),
      touchmove: this.touchmove.bind(this),
      down: this.down.bind(this),
      up: this.up.bind(this),
      mouseleave: this.mouseleave.bind(this),
    }

    // Move
    document.addEventListener('mousemove', this.events.mousemove)
    document.addEventListener('touchmove', this.events.touchmove)

    // Down
    document.addEventListener('mousedown', this.events.down)
    document.addEventListener('touchstart', this.events.down)

    // Up
    document.addEventListener('mouseup', this.events.up)
    document.addEventListener('touchend', this.events.up)

    // Leave
    document.addEventListener('mouseleave', this.events.mouseleave)
  }

  mouseleave() {
    this.direction.set(0, 0)
    this.pace.default = 0
    this.pace.separated.set(0, 0)
  }

  mousemove(_event: MouseEvent) {
    this.isMouseMoved = true

    // Set Default
    this.default.x = _event.clientX - this.bounds.left
    this.default.y = this.dom ? _event.pageY - this.bounds.top : _event.clientY - this.bounds.top

    if (this.params.limitToBounds) {
      if (this.default.x < 0 || this.default.x > this.bounds.width || this.default.y < 0 || this.default.y > this.bounds.height) return

      this.default.x = Math.max(0, Math.min(this.bounds.width, this.default.x))
      this.default.y = Math.max(0, Math.min(this.bounds.height, this.default.y))
    }

    // Set Normalized
    this.normalized.current.x = (this.default.x / this.bounds.width) * 2 - 1
    this.normalized.current.y = -(this.default.y / this.bounds.height) * 2 + 1

    // Set Drag
    if (this.isMouseHolding) {
      // Set Drag Distance
      this.drag.distance.default = this.drag.start.distanceTo(this.default)
      this.drag.distance.separated.x = this.default.x - this.drag.start.x
      this.drag.distance.separated.y = this.default.y - this.drag.start.y

      if (this.drag.start.x < this.default.x) {
        this.drag.side = 'right'
      }

      if (this.drag.start.y < this.default.y) {
        this.drag.side = 'bottom'
      } else {
        this.drag.side = 'top'
      }
    }
  }

  touchmove(_event: TouchEvent) {
    if (_event.touches) {
      this.isMouseMoved = true

      // Set Default
      this.default.x = _event.touches[0].clientX - this.bounds.left
      this.default.y = this.dom ? _event.touches[0].pageY - this.bounds.top : _event.touches[0].clientY - this.bounds.top

      if (this.params.limitToBounds) {
        if (this.default.x < 0 || this.default.x > this.bounds.width || this.default.y < 0 || this.default.y > this.bounds.height) return

        this.default.x = Math.max(0, Math.min(this.bounds.width, this.default.x))
        this.default.y = Math.max(0, Math.min(this.bounds.height, this.default.y))
      }

      // Set Normalized
      this.normalized.current.x = (this.default.x / this.bounds.width) * 2 - 1
      this.normalized.current.y = -(this.default.y / this.bounds.height) * 2 + 1

      // Set Drag
      if (this.isMouseHolding) {
        // Set Drag Distance
        this.drag.distance.default = this.drag.start.distanceTo(this.default)
        this.drag.distance.separated.x = this.default.x - this.drag.start.x
        this.drag.distance.separated.y = this.default.y - this.drag.start.y

        if (this.drag.start.x < this.default.x) {
          this.drag.side = 'right'
        } else {
          this.drag.side = 'left'
        }
      }
    }
  }

  down(_event: MouseEvent | TouchEvent) {
    this.isMouseHolding = true

    // Reset Drag Distance
    this.drag.start.copy(this.default)

    // Set for mobile
    if (_event instanceof TouchEvent) {
      // Set Normalized
      this.normalized.current.x = (_event.touches[0].clientX / this.width) * 2 - 1
      this.normalized.current.y = -(_event.touches[0].clientY / this.height) * 2 + 1
    }

    this.normalized.previous.copy(this.normalized.current)
  }

  up(_event: MouseEvent | TouchEvent) {
    this.isMouseHolding = false

    // Reset Drag Distance
    this.drag.distance.default = 0
    this.drag.distance.separated.set(0, 0)
  }

  resize() {
    if (this.dom) {
      this.bounds = this.getPositionOfDom()
    } else {
      this.bounds = {
        left: 0,
        top: 0,
        width: window.innerWidth,
        height: window.innerHeight,
        right: window.innerWidth,
        bottom: window.innerHeight,
      }
    }

    this.width = this.bounds.width
    this.height = this.bounds.height
  }

  getPositionOfDom() {
    const rect = this.dom?.getBoundingClientRect()

    if (rect) {
      return {
        left: rect.left,
        top: rect.top + window.scrollY,
        width: rect.width,
        height: rect.height,
        right: rect.right,
        bottom: rect.bottom,
      }
    }
  }

  update() {
    // Set Normalized Pace
    this.pace.default = this.normalized.current.distanceTo(this.normalized.previous)
    this.pace.separated.x = this.normalized.current.x - this.normalized.previous.x
    this.pace.separated.y = this.normalized.current.y - this.normalized.previous.y

    // Set Normalized Direction
    this.direction.subVectors(this.normalized.current, this.normalized.previous).normalize()

    // Set Drag
    if (this.isMouseHolding) {
      this.drag.pace.default = this.pace.default
      this.drag.pace.separated.x = this.pace.separated.x
      this.drag.pace.separated.y = this.pace.separated.y
    } else {
      this.drag.pace.default = 0
      this.drag.pace.separated.x = 0
      this.drag.pace.separated.y = 0
    }

    // Set Normalized Previous
    this.normalized.previous.copy(this.normalized.current)
  }

  getSnapshot(): MouseSnapshot {
    return {
      width: this.width,
      height: this.height,
      isMouseHolding: this.isMouseHolding,
      isMouseMoved: this.isMouseMoved,
      defaultX: this.default.x,
      defaultY: this.default.y,
      normalizedCurrentX: this.normalized.current.x,
      normalizedCurrentY: this.normalized.current.y,
      normalizedPreviousX: this.normalized.previous.x,
      normalizedPreviousY: this.normalized.previous.y,
      directionX: this.direction.x,
      directionY: this.direction.y,
      paceDefault: this.pace.default,
      paceSeparatedX: this.pace.separated.x,
      paceSeparatedY: this.pace.separated.y,
      dragStartX: this.drag.start.x,
      dragStartY: this.drag.start.y,
      dragDistanceDefault: this.drag.distance.default,
      dragDistanceSeparatedX: this.drag.distance.separated.x,
      dragDistanceSeparatedY: this.drag.distance.separated.y,
      dragSide: this.drag.side,
      dragPaceDefault: this.drag.pace.default,
      dragPaceSeparatedX: this.drag.pace.separated.x,
      dragPaceSeparatedY: this.drag.pace.separated.y,
    }
  }

  dispose() {
    // Move
    document.removeEventListener('mousemove', this.events.mousemove)
    document.removeEventListener('touchmove', this.events.touchmove)

    // Down
    document.removeEventListener('mousedown', this.events.down)
    document.removeEventListener('touchstart', this.events.down)

    // Up
    document.removeEventListener('mouseup', this.events.up)
    document.removeEventListener('touchend', this.events.up)

    // Leave
    document.removeEventListener('mouseleave', this.events.mouseleave)
  }

  /* 
    Create Eased Movement
  */
  createEasedMovement(_amount: number) {
    /* 
      Variables
    */
    let value = new Vector2()
    let amount = _amount

    /* 
      Update
    */
    const update = (_delta: number) => {
      value.x = MathUtils.damp(value.x, this.default.x, amount, _delta)
      value.y = MathUtils.damp(value.y, this.default.y, amount, _delta)
    }

    /* 
      Set Amount
    */
    const setAmount = (_amount: number) => {
      amount = _amount
    }

    /* 
      Return
    */

    return {
      value,
      update,
      setAmount,
    }
  }

  /* 
    Create Eased Normalized
  */
  createEasedNormalized(_amount: number) {
    /* 
      Variables
    */
    let value = new Vector2()
    let amount = _amount

    /* 
      Update
    */
    const update = (_delta: number) => {
      value.x = MathUtils.damp(value.x, this.normalized.current.x, amount, _delta)
      value.y = MathUtils.damp(value.y, this.normalized.current.y, amount, _delta)
    }

    /* 
      Set Amount
    */
    const setAmount = (_amount: number) => {
      amount = _amount
    }

    /* 
      Return
    */
    return {
      value,
      update,
      setAmount,
    }
  }

  /* 
    Create Direction Pace
  */
  createEasedDirection(_amount: number) {
    /* 
      Variables
    */
    let value = new Vector2()
    let amount = _amount

    /* 
      Update
    */
    const update = (_delta: number) => {
      value.x = MathUtils.damp(value.x, this.direction.x, amount, _delta)
      value.y = MathUtils.damp(value.y, this.direction.y, amount, _delta)
    }

    /* 
      Set Amount
    */
    const setAmount = (_amount: number) => {
      amount = _amount
    }

    /* 
      Return
    */
    return {
      value,
      update,
      setAmount,
    }
  }

  /* 
    Create Eased Pace
  */
  createEasedPace(_amount: number) {
    /* 
      Variables
    */
    let value = {
      default: 0,
      separated: new Vector2(),
    }
    let amount = _amount

    /* 
      Update
    */
    const update = (_delta: number) => {
      value.default = MathUtils.damp(value.default, this.pace.default, amount, _delta)

      value.separated.x = MathUtils.damp(value.separated.x, this.pace.separated.x, amount, _delta)
      value.separated.y = MathUtils.damp(value.separated.y, this.pace.separated.y, amount, _delta)
    }

    /* 
      Set Amount
    */
    const setAmount = (_amount: number) => {
      amount = _amount
    }

    /* 
      Return
    */
    return {
      value,
      update,
      setAmount,
    }
  }

  /* 
    Create Eased Drag
  */
  createEasedDrag(_amount: number) {
    /* 
      Variables
    */
    let value = {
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

    /* 
      Update
    */
    const update = (_delta: number) => {
      value.distance.default = MathUtils.damp(value.distance.default, this.drag.distance.default, amount, _delta)
      value.distance.separated.x = MathUtils.damp(value.distance.separated.x, this.drag.distance.separated.x, amount, _delta)
      value.distance.separated.y = MathUtils.damp(value.distance.separated.y, this.drag.distance.separated.y, amount, _delta)

      value.pace.default = MathUtils.damp(value.pace.default, this.drag.pace.default, amount, _delta)
      value.pace.separated.x = MathUtils.damp(value.pace.separated.x, this.drag.pace.separated.x, amount, _delta)
      value.pace.separated.y = MathUtils.damp(value.pace.separated.y, this.drag.pace.separated.y, amount, _delta)
    }

    /* 
      Set Amount
    */
    const setAmount = (_amount: number) => {
      amount = _amount
    }

    /* 
      Return
    */
    return {
      value,
      update,
      setAmount,
    }
  }
}

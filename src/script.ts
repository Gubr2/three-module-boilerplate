import './styles/index.scss'
import Gl from './webgl/Gl'

/*
  Gl
*/
const gl = new Gl({
  canvases: Array.from(document.querySelectorAll<HTMLCanvasElement>('[data-gl-canvas]')),
})

gl.setup()

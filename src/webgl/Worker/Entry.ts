import WorkerGl from './Gl'
import type { MainToWorkerMessage, WorkerToMainMessage } from './Protocol'

interface WorkerScope {
  addEventListener: (_type: 'message', _listener: (_event: MessageEvent<MainToWorkerMessage>) => void) => void
  postMessage: (_message: WorkerToMainMessage) => void
}

const workerScope = self as unknown as WorkerScope

let gl: WorkerGl | null = null

const postToMain = (_message: WorkerToMainMessage): void => {
  workerScope.postMessage(_message)
}

const onMessage = (_event: MessageEvent<MainToWorkerMessage>): void => {
  const message = _event.data

  if (message.type === 'init') {
    gl = new WorkerGl({
      canvases: message.canvases,
      assetsPath: message.assetsPath,
      isDebug: message.isDebug,
      isProd: message.isProd,
      sizes: message.sizes,
      tier: message.tier,
      sceneDoms: message.sceneDoms,
      dynamicTextures: message.dynamicTextures,
      postMessage: postToMain,
    })

    void gl.setup()
  } else if (message.type === 'frame' && gl) {
    gl.onFrame(message.elapsed, message.delta, message.mouse, message.scenes)
  } else if (message.type === 'resize' && gl) {
    gl.onResize(message.sizes, message.scenes)
  } else if (message.type === 'replace' && gl) {
    void gl.onReplace(message.sceneDoms, message.dynamicTextures)
  } else if (message.type === 'destroy' && gl) {
    gl.destroy()
    gl = null
  }
}

workerScope.addEventListener('message', onMessage)

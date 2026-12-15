# Debug

Append `?debug` to the URL in a dev build (`isProd = false`): it sets `isDebug` on both the main thread and the worker and enables the `[WebGPU]` console logs (GPU tier on the main thread; asset progress, each scene compile with timing, and worker initialization inside the worker).

Because this branch runs strictly inside a Web Worker, Three.js's DOM-based `Inspector` panel is omitted.

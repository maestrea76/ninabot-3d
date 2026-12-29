import { NinaViewer } from './viewer/NinaViewer.js'

const params = new URLSearchParams(location.search)
const view = params.get('view') || 'hero'
const screen = params.get('screen') || 'ojos-reposo.png'
const explode = Number(params.get('explode') || (view === 'exploded' ? '1' : '0'))

const canvas = document.getElementById('viewer')
const viewer = new NinaViewer(canvas, {
  reducedMotion: true,
  preserveDrawingBuffer: true,
  liveDisplay: true,
  lang: 'en',
})

window.__NINA_READY = false
window.__NINA_ERROR = null

viewer
  .load()
  .then(() => {
    viewer.setExplode(explode)
    viewer.setView(view)
    viewer.resize()
    const paint = () => {
      viewer.face?.start()
      viewer.renderOnce()
    }
    const ready = () => {
      paint()
      window.__NINA_READY = true
    }
    if (document.fonts?.ready) document.fonts.ready.then(() => requestAnimationFrame(ready))
    else requestAnimationFrame(ready)
  })
  .catch((err) => {
    window.__NINA_ERROR = String(err)
  })

window.__NINA_VIEWER = viewer

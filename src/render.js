import { NinaViewer } from './viewer/NinaViewer.js'

const params = new URLSearchParams(location.search)
const view = params.get('view') || 'hero'
const screen = params.get('screen') || 'ojos-reposo.png'
const explode = Number(params.get('explode') || (view === 'exploded' ? '1' : '0'))

const canvas = document.getElementById('viewer')
const viewer = new NinaViewer(canvas, {
  reducedMotion: true,
  preserveDrawingBuffer: true,
})

window.__NINA_READY = false
window.__NINA_ERROR = null

viewer
  .load()
  .then(() => {
    viewer.setExplode(explode)
    viewer.setView(view)
    viewer.setScreen(screen, { instant: true, user: true })
    viewer.resize()
    viewer.renderOnce()
    requestAnimationFrame(() => {
      viewer.renderOnce()
      window.__NINA_READY = true
    })
  })
  .catch((err) => {
    window.__NINA_ERROR = String(err)
  })

window.__NINA_VIEWER = viewer

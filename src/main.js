import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-600.css'
import './style.css'
import { detectLanguage, persistLanguage, STRINGS, t } from './i18n.js'
import { GALLERY, SCREEN_FILES } from './screens.js'

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
let lang = detectLanguage()
let viewer = null
let partsMeta = null

function applyLanguage() {
  document.documentElement.lang = lang
  persistLanguage(lang)
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(lang, el.dataset.i18n)
  })
  document.querySelectorAll('[data-i18n-alt]').forEach((el) => {
    el.setAttribute('alt', t(lang, el.dataset.i18nAlt))
  })
  document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
    el.setAttribute('aria-label', t(lang, el.dataset.i18nAria))
  })
  document.querySelectorAll('[data-gallery-alt]').forEach((el) => {
    const key = el.dataset.galleryAlt
    el.setAttribute('alt', STRINGS[lang].gallery[key] || key)
  })
  document.title = lang === 'es' ? 'NinaBot — Altavoz inteligente redondo' : 'NinaBot — Open round smart speaker'
  fillPartsList()
  fillGallery()
  fillFeatureImages()
  if (viewer) viewer.setLanguage(lang)
}

function fillFeatureImages() {
  const map = {
    menu: lang === 'en' ? 'rueda-en.png' : 'rueda.png',
    weather: lang === 'en' ? 'tiempo-en.png' : 'tiempo.png',
    budget: lang === 'en' ? 'presupuesto-en.png' : 'presupuesto.png',
  }
  document.querySelectorAll('[data-gallery-alt]').forEach((el) => {
    const key = el.dataset.galleryAlt
    if (map[key]) el.src = `./assets/screens/${map[key]}`
  })
}

function fillGallery() {
  const root = document.getElementById('gallery')
  root.innerHTML = ''
  for (const item of GALLERY) {
    const file = lang === 'en' && item.fileEn ? item.fileEn : item.file
    const fig = document.createElement('figure')
    const img = document.createElement('img')
    img.src = `./assets/screens/${file}`
    img.alt = STRINGS[lang].gallery[item.key]
    img.width = 480
    img.height = 480
    img.loading = 'lazy'
    const cap = document.createElement('figcaption')
    cap.textContent = STRINGS[lang].gallery[item.key]
    fig.append(img, cap)
    root.append(fig)
  }
}

function fillPartsList() {
  const list = document.getElementById('parts-list')
  if (!partsMeta) return
  list.innerHTML = ''
  const ordered = [...partsMeta.parts].sort((a, b) => a.assemblyOrder - b.assemblyOrder)
  for (const part of ordered) {
    const li = document.createElement('li')
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.textContent = part.name[lang]
    btn.dataset.partId = part.id
    btn.setAttribute('aria-pressed', viewer?.selectedId === part.id ? 'true' : 'false')
    btn.addEventListener('click', () => viewer?.selectPart(part.id))
    li.append(btn)
    list.append(li)
  }
}

function fillScreens() {
  const root = document.getElementById('screen-thumbs')
  root.innerHTML = ''
  for (const file of SCREEN_FILES.filter((f) => f !== 'overview.png')) {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.dataset.screen = file
    btn.setAttribute('aria-label', file.replace('.png', ''))
    const img = document.createElement('img')
    img.src = `./assets/screens/${file}`
    img.alt = ''
    btn.append(img)
    btn.addEventListener('click', () => viewer?.setScreen(file, { user: true }))
    root.append(btn)
  }
}

function updatePartPanel(part) {
  const name = document.getElementById('part-name')
  const desc = document.getElementById('part-desc')
  if (!part) {
    name.textContent = ''
    desc.textContent = t(lang, 'partHint')
  } else {
    name.textContent = part.name[lang]
    desc.textContent = part.description[lang]
  }
  document.querySelectorAll('#parts-list button').forEach((btn) => {
    btn.setAttribute('aria-pressed', btn.dataset.partId === part?.id ? 'true' : 'false')
  })
}

function updateScreenThumbs(file) {
  document.querySelectorAll('#screen-thumbs button').forEach((btn) => {
    btn.setAttribute('aria-pressed', btn.dataset.screen === file ? 'true' : 'false')
  })
}

async function bootViewer() {
  const canvas = document.getElementById('viewer')
  const status = document.getElementById('stage-status')
  const { NinaViewer } = await import('./viewer/NinaViewer.js')
  viewer = new NinaViewer(canvas, {
    lang,
    reducedMotion,
    onReady: () => {
      status.hidden = true
      partsMeta = viewer.partsMeta
      fillPartsList()
      viewer.enterSimulate()
    },
    onModeChange: (mode) => {
      document.getElementById('explorer').classList.toggle('orbiting-section', mode === 'orbit')
      document.querySelector('.live-shell').classList.toggle('orbiting', mode === 'orbit')
      document.getElementById('hint-chips').hidden = mode !== 'simulate'
    },
    onError: () => {
      status.hidden = false
      status.textContent = t(lang, 'loadError')
    },
    onPartChange: updatePartPanel,
    onScreenChange: updateScreenThumbs,
    onExplodeChange: (value) => {
      document.getElementById('explode-slider').value = String(Math.round(value * 100))
    },
  })
  await viewer.load()
  viewer.start()

  const stage = document.getElementById('stage')
  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) viewer.start()
        else viewer.stop()
      }
    },
    { threshold: 0.05 },
  )
  io.observe(stage)
}

function setupReveal() {
  if (reducedMotion) {
    document.querySelectorAll('.reveal').forEach((el) => el.classList.add('in'))
    return
  }
  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) entry.target.classList.add('in')
      }
    },
    { threshold: 0.16 },
  )
  document.querySelectorAll('.reveal').forEach((el) => io.observe(el))
}

function setupExplorerChrome() {
  document.getElementById('btn-simulate').addEventListener('click', () => viewer?.enterSimulate())
  document.getElementById('btn-orbit').addEventListener('click', () => viewer?.leaveSimulate())
  document.getElementById('btn-explode').addEventListener('click', () => {
    viewer?.leaveSimulate()
    viewer?.explode()
  })
  document.getElementById('btn-assemble').addEventListener('click', () => viewer?.assemble())
  document.getElementById('btn-reset').addEventListener('click', () => viewer?.resetView())
  document.getElementById('btn-isolate').addEventListener('click', () => viewer?.isolateSelected())
  document.getElementById('btn-hide').addEventListener('click', () => viewer?.hideSelected())
  document.getElementById('btn-show').addEventListener('click', () => viewer?.showAll())
  document.getElementById('explode-slider').addEventListener('input', (ev) => {
    viewer?.setExplode(Number(ev.target.value) / 100)
  })
}

document.getElementById('lang-toggle').addEventListener('click', () => {
  lang = lang === 'en' ? 'es' : 'en'
  applyLanguage()
})

applyLanguage()
fillScreens()
setupReveal()
setupExplorerChrome()

const explorer = document.getElementById('explorer')
const lazy = new IntersectionObserver(
  (entries) => {
    if (entries.some((e) => e.isIntersecting)) {
      lazy.disconnect()
      bootViewer()
    }
  },
  { rootMargin: '180px' },
)

function scheduleViewer() {
  const arm = () => lazy.observe(explorer)
  const afterHero = () => {
    if ('requestIdleCallback' in window) requestIdleCallback(arm, { timeout: 1600 })
    else setTimeout(arm, 350)
  }
  if (document.readyState === 'complete') afterHero()
  else window.addEventListener('load', afterHero, { once: true })
}

scheduleViewer()

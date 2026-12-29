import {
  BUDGET,
  DEMO_DEVICES,
  DEMO_WEATHER,
  DISPLAY,
  GESTURES,
  LANGS,
  MENU,
  MODES,
  formatEuro,
  modeLabel,
  t,
} from './screens.js'

const SIZE = DISPLAY.size
const CX = SIZE / 2
const CY = SIZE / 2

function clamp(v, a, b) {
  return Math.min(b, Math.max(a, v))
}

function lerp(a, b, t) {
  return a + (b - a) * t
}

function easeOut(t) {
  return 1 - (1 - t) ** 3
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function hitRound(px, py, x, y, w, h) {
  return px >= x && px <= x + w && py >= y && py <= y + h
}

export class NinaScreen {
  constructor(canvas, options = {}) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d', { alpha: false })
    this.reducedMotion = Boolean(options.reducedMotion)
    this.onFrame = options.onFrame || (() => {})
    this.externalInput = Boolean(options.externalInput)
    this.lang = options.lang || 'es'
    this.siteLang = options.siteLang || 'en'
    this.screen = 'eyes'
    this.menuIndex = 0
    this.modeIndex = 0
    this.volume = 0.62
    this.brightness = 1
    this.muted = false
    this.budgetCap = BUDGET.defaultCap
    this.budgetDraft = BUDGET.defaultCap
    this.devices = DEMO_DEVICES.map((d) => ({ ...d }))
    this.devicePage = 0
    this.timers = []
    this.voiceLeft = 272
    this.eyeState = 'idle'
    this.mood = 'calm'
    this.lookX = 0
    this.lookY = 0
    this.lookTX = 0
    this.lookTY = 0
    this.blink = 1
    this.blinkUntil = 0
    this.nextBlink = 1800
    this.nextGlance = 2400
    this.talkPhase = 0
    this.volumeUntil = 0
    this.fade = 1
    this.fadeFrom = null
    this.fadeStart = 0
    this.carouselX = 0
    this.carouselV = 0
    this.hits = []
    this.pointer = null
    this.running = false
    this.last = 0
    this.wakeTimer = 0
    this.idleTimer = 0
    this.hoverLook = false
    this.#resize()
    if (!this.externalInput) this.#bind()
  }

  start() {
    if (this.running) return
    this.running = true
    this.last = performance.now()
    const loop = (now) => {
      if (!this.running) return
      this.raf = requestAnimationFrame(loop)
      this.#tick(now)
    }
    this.raf = requestAnimationFrame(loop)
  }

  stop() {
    this.running = false
    if (this.raf) cancelAnimationFrame(this.raf)
  }

  setLanguage(lang) {
    if (LANGS.some((item) => item.id === lang)) this.lang = lang
  }

  goEyes() {
    this.#setScreen('eyes')
    this.eyeState = 'idle'
    this.wakeTimer = 0
  }

  wake() {
    this.#setScreen('eyes')
    this.eyeState = 'listening'
    this.wakeTimer = 1.6
  }

  lookAt(x, y) {
    this.hoverLook = true
    this.#aimEyes(x, y)
    this.#paint()
  }

  clearLook() {
    this.hoverLook = false
  }

  pointerDown(x, y) {
    this.pointer = {
      id: 1,
      x,
      y,
      sx: x,
      sy: y,
      t: performance.now(),
      moved: false,
    }
    this.hoverLook = true
    this.#aimEyes(x, y)
    this.idleTimer = 0
    this.#paint()
  }

  pointerMove(x, y) {
    this.hoverLook = true
    this.#aimEyes(x, y)
    if (!this.pointer) return
    this.pointer.x = x
    this.pointer.y = y
    const dx = x - this.pointer.sx
    const dy = y - this.pointer.sy
    if (Math.hypot(dx, dy) > GESTURES.tapSlopPx) this.pointer.moved = true
    if (this.screen === 'carousel' && this.pointer.moved) this.carouselX = dx
    this.#paint()
  }

  pointerUp(x, y) {
    if (!this.pointer) return
    const dx = x - this.pointer.sx
    const dy = y - this.pointer.sy
    const dt = performance.now() - this.pointer.t
    const dist = Math.hypot(dx, dy)
    const longPress = dt >= GESTURES.longPressMs && dist < GESTURES.tapSlopPx
    const fromEdge = this.pointer.sx < GESTURES.edgeBackPx && dx > GESTURES.swipePx
    this.pointer = null
    if (longPress || fromEdge) {
      this.goEyes()
      this.#paint()
      return
    }
    if (dist >= GESTURES.swipePx) {
      this.#swipe(dx, dy)
      this.#paint()
      return
    }
    this.#tap(x, y)
    this.#paint()
  }

  key(name) {
    this.#key({ key: name, preventDefault() {} })
    this.#paint()
  }

  #resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    this.canvas.width = SIZE * dpr
    this.canvas.height = SIZE * dpr
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }

  #bind() {
    const el = this.canvas
    el.tabIndex = 0
    el.addEventListener('pointerdown', (ev) => this.#down(ev))
    el.addEventListener('pointermove', (ev) => this.#move(ev))
    el.addEventListener('pointerup', (ev) => this.#up(ev))
    el.addEventListener('pointercancel', () => {
      this.pointer = null
    })
    el.addEventListener('pointerleave', () => {
      this.hoverLook = false
    })
    el.addEventListener('keydown', (ev) => this.#key(ev))
    window.addEventListener('resize', () => this.#resize())
  }

  #local(ev) {
    const rect = this.canvas.getBoundingClientRect()
    return {
      x: ((ev.clientX - rect.left) / rect.width) * SIZE,
      y: ((ev.clientY - rect.top) / rect.height) * SIZE,
    }
  }

  #down(ev) {
    elFocus(this.canvas)
    const p = this.#local(ev)
    this.canvas.setPointerCapture?.(ev.pointerId)
    this.pointer = {
      id: ev.pointerId,
      x: p.x,
      y: p.y,
      sx: p.x,
      sy: p.y,
      t: performance.now(),
      moved: false,
    }
    this.hoverLook = true
    this.#aimEyes(p.x, p.y)
    this.idleTimer = 0
  }

  #move(ev) {
    const p = this.#local(ev)
    this.hoverLook = true
    this.#aimEyes(p.x, p.y)
    if (!this.pointer) return
    this.pointer.x = p.x
    this.pointer.y = p.y
    const dx = p.x - this.pointer.sx
    const dy = p.y - this.pointer.sy
    if (Math.hypot(dx, dy) > GESTURES.tapSlopPx) this.pointer.moved = true
    if (this.screen === 'carousel' && this.pointer.moved) {
      this.carouselX = dx
    }
  }

  #up(ev) {
    if (!this.pointer) return
    const p = this.#local(ev)
    const dx = p.x - this.pointer.sx
    const dy = p.y - this.pointer.sy
    const dt = performance.now() - this.pointer.t
    const dist = Math.hypot(dx, dy)
    const longPress = dt >= GESTURES.longPressMs && dist < GESTURES.tapSlopPx
    const fromEdge = this.pointer.sx < GESTURES.edgeBackPx && dx > GESTURES.swipePx
    this.pointer = null

    if (longPress || fromEdge) {
      this.goEyes()
      this.#paint()
      return
    }
    if (dist >= GESTURES.swipePx) {
      this.#swipe(dx, dy)
      return
    }
    this.#tap(p.x, p.y)
  }

  #key(ev) {
    const key = ev.key
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Escape', ' '].includes(key)) return
    ev.preventDefault()
    this.idleTimer = 0
    if (key === 'Escape') {
      this.goEyes()
      return
    }
    if (key === 'Enter' || key === ' ') {
      if (this.screen === 'eyes') this.wake()
      else if (this.screen === 'carousel') this.#openMenu(MENU[this.menuIndex].id)
      else this.#tap(CX, CY)
      return
    }
    if (key === 'ArrowUp') this.#swipe(0, -80)
    if (key === 'ArrowDown') this.#swipe(0, 80)
    if (key === 'ArrowLeft') this.#swipe(-80, 0)
    if (key === 'ArrowRight') this.#swipe(80, 0)
  }

  #swipe(dx, dy) {
    const horiz = Math.abs(dx) > Math.abs(dy)
    if (this.screen === 'eyes') {
      if (!horiz) this.#nudgeVolume(dy < 0 ? 0.05 : -0.05)
      else this.#setScreen('carousel')
      return
    }
    if (this.screen === 'carousel') {
      if (horiz) this.#stepMenu(dx < 0 ? 1 : -1)
      else if (dy > 0) this.goEyes()
      else this.#nudgeVolume(0.05)
      this.carouselX = 0
      return
    }
    if (this.screen === 'home' && horiz) {
      this.devicePage = clamp(this.devicePage + (dx < 0 ? 1 : -1), 0, 1)
      return
    }
    if (horiz) this.#stepMenu(dx < 0 ? 1 : -1)
    else if (dy > 0) this.goEyes()
    else this.#nudgeVolume(0.05)
  }

  #tap(x, y) {
    this.lastTapX = x
    const hit = [...this.hits].reverse().find((h) => hitRound(x, y, h.x, h.y, h.w, h.h))
    if (!hit) {
      if (this.screen === 'eyes') this.wake()
      return
    }
    hit.action()
  }

  #nudgeVolume(delta) {
    if (this.muted && delta > 0) this.muted = false
    this.volume = clamp(this.volume + delta, GESTURES.volumeMin, GESTURES.volumeMax)
    this.volumeUntil = performance.now() + 4000
  }

  #stepMenu(dir) {
    this.menuIndex = (this.menuIndex + dir + MENU.length) % MENU.length
    if (this.screen !== 'carousel' && this.screen !== 'eyes') {
      this.#openMenu(MENU[this.menuIndex].id)
    } else {
      this.#setScreen('carousel')
    }
  }

  #openMenu(id) {
    const index = MENU.findIndex((item) => item.id === id)
    if (index >= 0) this.menuIndex = index
    this.#setScreen(id)
  }

  #setScreen(id) {
    if (this.screen === id) return
    this.fadeFrom = this.screen
    this.screen = id
    this.fade = this.reducedMotion ? 1 : 0
    this.fadeStart = performance.now()
    this.idleTimer = 0
  }

  #aimEyes(x, y) {
    this.lookTX = clamp((x - CX) / 90, -1, 1)
    this.lookTY = clamp((y - CY) / 90, -1, 1)
  }

  #tick(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000)
    this.last = now
    this.idleTimer += dt
    if (this.screen !== 'eyes' && this.idleTimer > 25) this.goEyes()

    if (this.wakeTimer > 0) {
      this.wakeTimer -= dt
      if (this.wakeTimer <= 0) {
        if (this.eyeState === 'listening') {
          this.eyeState = 'thinking'
          this.wakeTimer = 1.1
        } else if (this.eyeState === 'thinking') {
          this.eyeState = 'talking'
          this.wakeTimer = 2.2
        } else {
          this.eyeState = 'idle'
        }
      }
    }

    this.lookX = lerp(this.lookX, this.lookTX, 1 - Math.exp(-dt * 8))
    this.lookY = lerp(this.lookY, this.lookTY, 1 - Math.exp(-dt * 8))
    this.talkPhase += dt
    this.#animateEyes(now, dt)
    this.#tickTimers(dt)

    if (this.fade < 1) this.fade = Math.min(1, (now - this.fadeStart) / 280)
    if (this.carouselX && !this.pointer) {
      this.carouselX = lerp(this.carouselX, 0, 1 - Math.exp(-dt * 10))
      if (Math.abs(this.carouselX) < 0.4) this.carouselX = 0
    }

    this.#draw(now)
    this.onFrame(this.canvas)
  }

  #animateEyes(now, dt) {
    if (this.reducedMotion) {
      this.blink = 1
      return
    }
    if (now > this.nextBlink && this.blinkUntil === 0) {
      this.blinkUntil = now + 140
      this.nextBlink = now + 2000 + Math.random() * 4000
    }
    if (this.blinkUntil) {
      const left = this.blinkUntil - now
      this.blink = left > 70 ? lerp(1, 0.08, (140 - left) / 70) : lerp(0.08, 1, (70 - left) / 70)
      if (now >= this.blinkUntil) {
        this.blink = 1
        this.blinkUntil = 0
      }
    }
    if (!this.hoverLook && this.eyeState === 'idle' && now > this.nextGlance) {
      this.lookTX = (Math.random() - 0.5) * 1.4
      this.lookTY = (Math.random() - 0.5) * 0.8
      this.nextGlance = now + 1800 + Math.random() * 2600
      if (Math.random() < 0.18) this.mood = ['calm', 'curious', 'sleepy', 'happy'][Math.floor(Math.random() * 4)]
    }
    if (this.eyeState === 'thinking') this.lookTY = lerp(this.lookTY, -0.7, 0.08)
    if (this.eyeState === 'listening') this.lookTY = lerp(this.lookTY, 0, 0.08)
  }

  #tickTimers(dt) {
    if (this.voiceLeft > 0) this.voiceLeft = Math.max(0, this.voiceLeft - dt)
    for (const timer of this.timers) {
      if (timer.left > 0) timer.left = Math.max(0, timer.left - dt)
    }
  }

  #paint() {
    this.#draw(performance.now())
    this.onFrame(this.canvas)
  }

  #draw(now) {
    const ctx = this.ctx
    ctx.save()
    ctx.beginPath()
    ctx.arc(CX, CY, CX, 0, Math.PI * 2)
    ctx.clip()
    ctx.fillStyle = DISPLAY.bg
    ctx.fillRect(0, 0, SIZE, SIZE)
    this.hits = []

    const alpha = this.fadeFrom && this.fade < 1 ? easeOut(this.fade) : 1
    ctx.globalAlpha = alpha
    if (this.screen === 'eyes') this.#drawEyes(now)
    else if (this.screen === 'carousel') this.#drawCarousel()
    else if (this.screen === 'settings') this.#drawSettings()
    else if (this.screen === 'clock') this.#drawClock()
    else if (this.screen === 'home') this.#drawHome()
    else if (this.screen === 'timers') this.#drawTimers()
    else if (this.screen === 'weather') this.#drawWeather()
    else if (this.screen === 'budget') this.#drawBudget()
    else if (this.screen === 'volume') this.#drawLevel('volume')
    else if (this.screen === 'brightness') this.#drawLevel('brightness')
    ctx.globalAlpha = 1

    if (now < this.volumeUntil) this.#drawVolumeArc()
    const dim = 1 - this.brightness
    if (dim > 0.01) {
      ctx.fillStyle = `rgba(0,0,0,${dim * 0.72})`
      ctx.fillRect(0, 0, SIZE, SIZE)
    }
    ctx.restore()
  }

  #drawEyes(now) {
    const ctx = this.ctx
    const accent = MODES[this.modeIndex].accent
    ctx.strokeStyle = accent
    ctx.lineWidth = 8
    ctx.beginPath()
    ctx.arc(CX, CY, 214, 0, Math.PI * 2)
    ctx.stroke()

    const state = this.eyeState
    let eyeW = 92
    let eyeH = 118
    let colorTop = '#F4F7FB'
    let colorBot = '#D5DCE6'
    let glow = 'rgba(255,255,255,0.18)'
    if (state === 'listening') {
      eyeH = 132
      colorTop = '#7ED0FF'
      colorBot = '#E8F6FF'
      glow = 'rgba(90,190,255,0.35)'
    } else if (state === 'thinking') {
      eyeH = 78
      eyeW = 100
      colorTop = '#FFE08A'
      colorBot = '#FFF6D8'
      glow = 'rgba(255,200,80,0.32)'
    } else if (state === 'talking') {
      eyeH = 108 + Math.sin(this.talkPhase * 10) * 10
      colorTop = '#7DFFB0'
      colorBot = '#E9FFF2'
      glow = 'rgba(80,220,140,0.32)'
    } else if (this.mood === 'sleepy') {
      eyeH = 78
    } else if (this.mood === 'happy') {
      eyeH = 108
    } else if (MODES[this.modeIndex].id === 'home') {
      eyeW = 84
      eyeH = 108
      colorTop = '#D8FFE6'
      colorBot = '#F4FFF8'
    }

    const ox = this.lookX * 16
    const oy = this.lookY * 12
    this.#eye(CX - 58 + ox, CY - 18 + oy, eyeW, eyeH * this.blink, colorTop, colorBot, glow)
    this.#eye(CX + 58 + ox, CY - 18 + oy, eyeW, eyeH * this.blink, colorTop, colorBot, glow)

    const pill = modeLabel(this.lang, MODES[this.modeIndex].id)
    this.#pill(CX, 368, pill, DISPLAY.surfaceRaised, DISPLAY.text)

    if (state !== 'idle') {
      const label =
        state === 'listening' ? t(this.lang, 'listening') : state === 'talking' ? t(this.lang, 'talking') : t(this.lang, 'thinking')
      this.#pill(CX, 78, label, DISPLAY.surface, DISPLAY.text)
      if (state === 'listening' || state === 'talking') {
        this.#pill(CX, 118, t(this.lang, 'ducking'), '#3A2A12', DISPLAY.ring)
      }
    }
  }

  #eye(x, y, w, h, top, bot, glow) {
    const ctx = this.ctx
    const hh = Math.max(8, h)
    ctx.save()
    ctx.shadowColor = glow
    ctx.shadowBlur = 22
    const g = ctx.createLinearGradient(x, y - hh / 2, x, y + hh / 2)
    g.addColorStop(0, top)
    g.addColorStop(1, bot)
    ctx.fillStyle = g
    roundRect(ctx, x - w / 2, y - hh / 2, w, hh, Math.min(w, hh) / 2)
    ctx.fill()
    ctx.restore()
  }

  #drawCarousel() {
    const ctx = this.ctx
    ctx.fillStyle = '#FFFFFF'
    ctx.font = '600 40px Inter, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('NinaBot', CX + this.carouselX * 0.15, CY)

    const radius = 148
    MENU.forEach((item, i) => {
      const angle = -Math.PI / 2 + ((i - this.menuIndex) * Math.PI) / 3 + this.carouselX / 220
      const x = CX + Math.cos(angle) * radius
      const y = CY + Math.sin(angle) * radius
      const active = i === this.menuIndex
      const w = active ? 132 : 116
      const h = 74
      ctx.fillStyle = active ? '#4A4A4E' : '#3A3A3C'
      roundRect(ctx, x - w / 2, y - h / 2, w, h, 28)
      ctx.fill()
      ctx.fillStyle = '#FFFFFF'
      ctx.font = '600 22px Inter, sans-serif'
      ctx.fillText(t(this.lang, item.id === 'weather' ? 'weather' : item.id), x, y + 12)
      this.#icon(item.icon, x, y - 12, active ? DISPLAY.ring : '#F2F2F7')
      this.hits.push({
        x: x - w / 2,
        y: y - h / 2,
        w,
        h,
        action: () => this.#openMenu(item.id),
      })
    })
  }

  #drawSettings() {
    const ctx = this.ctx
    const accent = MODES[this.modeIndex].accent
    ctx.fillStyle = DISPLAY.text
    ctx.font = '600 28px Inter, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(modeLabel(this.lang, MODES[this.modeIndex].id), CX, 78)
    this.#button(CX, 118, 200, 48, t(this.lang, 'change_mode'), () => {
      this.modeIndex = (this.modeIndex + 1) % MODES.length
    })
    this.#slider(78, 176, t(this.lang, 'volume'), this.muted ? 0 : this.volume, accent, (v) => {
      this.volume = clamp(v, GESTURES.volumeMin, GESTURES.volumeMax)
      this.muted = false
      this.volumeUntil = performance.now() + 900
    })
    this.#slider(78, 236, t(this.lang, 'brightness'), this.brightness, accent, (v) => {
      this.brightness = clamp(v, 0.2, 1)
    })
    this.#button(150, 310, 140, 48, t(this.lang, 'mute'), () => {
      this.muted = !this.muted
    })
    this.#button(330, 310, 140, 48, t(this.lang, 'wheel'), () => this.#setScreen('carousel'))
    const langLabel = LANGS.find((item) => item.id === this.lang)?.label || this.lang
    this.#button(CX, 368, 180, 48, langLabel, () => {
      const i = LANGS.findIndex((item) => item.id === this.lang)
      this.lang = LANGS[(i + 1) % LANGS.length].id
    })
    ctx.fillStyle = DISPLAY.muted
    ctx.font = '500 16px Inter, sans-serif'
    ctx.fillText(
      `${formatEuro(BUDGET.spent, this.lang)} / ${formatEuro(this.budgetCap, this.lang)}  ${formatEuro(this.budgetCap - BUDGET.spent, this.lang)}`,
      CX,
      418,
    )
  }

  #drawClock() {
    const ctx = this.ctx
    const now = new Date()
    const hh = String(now.getHours()).padStart(2, '0')
    const mm = String(now.getMinutes()).padStart(2, '0')
    ctx.fillStyle = DISPLAY.text
    ctx.font = '600 72px Inter, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(`${hh}:${mm}`, CX, 210)
    ctx.fillStyle = DISPLAY.muted
    ctx.font = '500 20px Inter, sans-serif'
    ctx.fillText(t(this.lang, 'swipe_down'), CX, 268)
    ctx.fillStyle = DISPLAY.text
    ctx.font = '500 22px Inter, sans-serif'
    ctx.fillText(`${DEMO_WEATHER.temp} °C`, CX + 12, 318)
    this.#icon('sun', CX - 36, 318, DISPLAY.ring)
  }

  #drawHome() {
    const ctx = this.ctx
    const page = this.devices.slice(this.devicePage * 3, this.devicePage * 3 + 3)
    ctx.fillStyle = DISPLAY.muted
    ctx.font = '500 16px Inter, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(`${this.devicePage + 1} / 2`, CX, 78)
    page.forEach((device, i) => {
      const y = 140 + i * 78
      const w = 300 - i * 8
      this.#button(CX, y, w, 58, `${device.name[this.lang] || device.name.en}  ${t(this.lang, device.on ? 'on' : 'off')}`, () => {
        device.on = !device.on
      })
    })
    ctx.fillStyle = DISPLAY.muted
    ctx.font = '500 16px Inter, sans-serif'
    ctx.fillText(t(this.lang, 'swipe_more'), CX, 400)
  }

  #drawTimers() {
    const ctx = this.ctx
    ctx.fillStyle = DISPLAY.text
    ctx.font = '600 24px Inter, sans-serif'
    ctx.textAlign = 'center'
    const voice = this.voiceLeft > 0 ? `${Math.ceil(this.voiceLeft)}s` : t(this.lang, 'free')
    ctx.fillText(`${t(this.lang, 'voice')}: ${voice}`, CX, 88)
    ctx.fillStyle = DISPLAY.muted
    ctx.font = '500 16px Inter, sans-serif'
    const slots = [0, 1, 2].map((i) => {
      const timer = this.timers[i]
      if (!timer) return t(this.lang, 'free')
      const m = Math.floor(timer.left / 60)
      const s = Math.floor(timer.left % 60)
      return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    })
    ctx.fillText(slots.join('   '), CX, 124)
    ;[1, 5, 10].forEach((mins, i) => {
      this.#button(120 + i * 120, 200, 100, 52, `${mins} ${t(this.lang, 'min')}`, () => {
        if (this.timers.length < 3) this.timers.push({ left: mins * 60 })
      })
    })
    this.#button(CX, 340, 200, 52, t(this.lang, 'cancel_all'), () => {
      this.timers = []
      this.voiceLeft = 0
    })
  }

  #drawWeather() {
    const ctx = this.ctx
    const w = DEMO_WEATHER
    this.#pill(CX, 52, t(this.lang, 'demo'), '#3A2A12', DISPLAY.ring)
    this.#icon('sun', CX, 92, DISPLAY.ring)
    ctx.fillStyle = DISPLAY.muted
    ctx.font = '500 18px Inter, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(t(this.lang, w.condition), CX, 128)
    ctx.fillStyle = DISPLAY.text
    ctx.font = '600 48px Inter, sans-serif'
    ctx.fillText(`${w.temp} °C`, CX, 172)
    ctx.fillStyle = DISPLAY.muted
    ctx.font = '500 16px Inter, sans-serif'
    ctx.fillText(
      `${t(this.lang, 'high')} ${w.high}   ${t(this.lang, 'low')} ${w.low}   ${t(this.lang, 'rain_chance')} ${w.rain}%`,
      CX,
      208,
    )
    ctx.fillText(t(this.lang, 'hours'), CX, 236)
    w.hours.forEach((hour, i) => {
      const x = 120 + i * 80
      ctx.fillStyle = DISPLAY.text
      ctx.font = '500 16px Inter, sans-serif'
      ctx.fillText(String(hour.h), x, 262)
      this.#icon(hour.condition === 'rainy' ? 'rain' : hour.condition === 'sunny' ? 'sun' : 'cloud', x, 288, DISPLAY.muted)
      ctx.fillStyle = DISPLAY.text
      ctx.fillText(`${hour.temp}°`, x, 318)
    })
    ctx.fillStyle = DISPLAY.muted
    ctx.fillText(t(this.lang, 'days'), CX, 348)
    w.days.forEach((day, i) => {
      ctx.fillStyle = DISPLAY.text
      ctx.font = '500 16px Inter, sans-serif'
      ctx.textAlign = 'left'
      ctx.fillText(
        `${t(this.lang, day.condition)}  ${day.high}/${day.low}  ${day.rain}%`,
        128,
        376 + i * 24,
      )
    })
    ctx.textAlign = 'center'
  }

  #drawBudget() {
    const ctx = this.ctx
    ctx.fillStyle = DISPLAY.text
    ctx.font = '600 28px Inter, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(t(this.lang, 'budget'), CX, 88)
    ctx.fillStyle = DISPLAY.muted
    ctx.font = '500 18px Inter, sans-serif'
    ctx.fillText(`${t(this.lang, 'spent')}  ${formatEuro(BUDGET.spent, this.lang)}`, CX, 128)
    ctx.fillText(`${t(this.lang, 'remaining')}  ${formatEuro(Math.max(0, this.budgetDraft - BUDGET.spent), this.lang)}`, CX, 156)
    ctx.fillStyle = DISPLAY.text
    ctx.font = '600 52px Inter, sans-serif'
    ctx.fillText(formatEuro(this.budgetDraft, this.lang), CX, 214)
    this.#button(150, 280, 72, 56, '−', () => {
      this.budgetDraft = clamp(Number((this.budgetDraft - BUDGET.step).toFixed(2)), BUDGET.minCap, BUDGET.maxCap)
    })
    this.#button(330, 280, 72, 56, '+', () => {
      this.budgetDraft = clamp(Number((this.budgetDraft + BUDGET.step).toFixed(2)), BUDGET.minCap, BUDGET.maxCap)
    })
    this.#button(CX, 350, 180, 48, t(this.lang, 'confirm'), () => {
      this.budgetCap = this.budgetDraft
    })
    this.#button(CX, 408, 160, 44, t(this.lang, 'wheel'), () => this.#setScreen('carousel'))
  }

  #drawLevel(kind) {
    const value = kind === 'volume' ? (this.muted ? 0 : this.volume) : this.brightness
    this.ctx.fillStyle = DISPLAY.text
    this.ctx.font = '600 28px Inter, sans-serif'
    this.ctx.textAlign = 'center'
    this.ctx.fillText(t(this.lang, kind), CX, 120)
    this.#slider(78, 220, '', value, MODES[this.modeIndex].accent, (v) => {
      if (kind === 'volume') {
        this.volume = clamp(v, GESTURES.volumeMin, GESTURES.volumeMax)
        this.muted = false
      } else this.brightness = clamp(v, 0.2, 1)
    })
  }

  #drawVolumeArc() {
    const ctx = this.ctx
    const span = (this.volume - GESTURES.volumeMin) / (GESTURES.volumeMax - GESTURES.volumeMin)
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'
    ctx.lineWidth = 10
    ctx.beginPath()
    ctx.arc(CX, CY, 198, Math.PI * 0.15, Math.PI * 0.85)
    ctx.stroke()
    ctx.strokeStyle = this.muted ? DISPLAY.muted : DISPLAY.ring
    ctx.beginPath()
    ctx.arc(CX, CY, 198, Math.PI * 0.85, Math.PI * 0.85 - span * Math.PI * 0.7, true)
    ctx.stroke()
    ctx.fillStyle = DISPLAY.text
    ctx.font = '600 18px Inter, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(`${Math.round((this.muted ? 0 : this.volume) * 100)}%`, CX, 430)
  }

  #slider(x, y, label, value, accent, onChange) {
    const ctx = this.ctx
    if (label) {
      ctx.fillStyle = DISPLAY.text
      ctx.font = '500 18px Inter, sans-serif'
      ctx.textAlign = 'left'
      ctx.fillText(label, x + 28, y - 18)
    }
    const w = 324
    const h = 28
    ctx.fillStyle = '#0B1A2A'
    roundRect(ctx, x, y, w, h, 14)
    ctx.fill()
    ctx.fillStyle = accent
    roundRect(ctx, x, y, Math.max(28, w * value), h, 14)
    ctx.fill()
    ctx.fillStyle = '#F5F5F7'
    ctx.beginPath()
    ctx.arc(x + w * value, y + h / 2, 16, 0, Math.PI * 2)
    ctx.fill()
    this.hits.push({
      x,
      y: y - 10,
      w,
      h: h + 20,
      action: () => {
        const px = this.lastTapX ?? x + w * value
        onChange(clamp((px - x) / w, 0, 1))
      },
    })
  }

  #button(cx, cy, w, h, label, action) {
    const ctx = this.ctx
    const x = cx - w / 2
    const y = cy - h / 2
    ctx.fillStyle = DISPLAY.surfaceRaised
    roundRect(ctx, x, y, w, h, h / 2)
    ctx.fill()
    ctx.fillStyle = DISPLAY.text
    ctx.font = '500 18px Inter, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, cx, cy + 1)
    this.hits.push({ x, y, w, h, action })
  }

  #pill(cx, cy, label, bg, color) {
    const ctx = this.ctx
    ctx.font = '500 16px Inter, sans-serif'
    const w = Math.max(120, ctx.measureText(label).width + 36)
    ctx.fillStyle = bg
    roundRect(ctx, cx - w / 2, cy - 18, w, 36, 18)
    ctx.fill()
    ctx.fillStyle = color
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, cx, cy + 1)
  }

  #icon(name, x, y, color) {
    const ctx = this.ctx
    ctx.save()
    ctx.strokeStyle = color
    ctx.fillStyle = color
    ctx.lineWidth = 2
    ctx.lineCap = 'round'
    if (name === 'gear' || name === 'settings') {
      ctx.beginPath()
      ctx.arc(x, y, 7, 0, Math.PI * 2)
      ctx.stroke()
    } else if (name === 'clock') {
      ctx.beginPath()
      ctx.arc(x, y, 8, 0, Math.PI * 2)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x, y - 5)
      ctx.moveTo(x, y)
      ctx.lineTo(x + 4, y + 2)
      ctx.stroke()
    } else if (name === 'home') {
      ctx.beginPath()
      ctx.moveTo(x - 8, y + 2)
      ctx.lineTo(x, y - 7)
      ctx.lineTo(x + 8, y + 2)
      ctx.stroke()
    } else if (name === 'timer') {
      ctx.beginPath()
      ctx.arc(x, y + 1, 7, 0, Math.PI * 2)
      ctx.stroke()
    } else if (name === 'cloud' || name === 'weather') {
      ctx.beginPath()
      ctx.arc(x - 3, y + 1, 5, 0, Math.PI * 2)
      ctx.arc(x + 4, y, 6, 0, Math.PI * 2)
      ctx.stroke()
    } else if (name === 'wallet' || name === 'budget') {
      ctx.strokeRect(x - 8, y - 5, 16, 11)
    } else if (name === 'sun') {
      ctx.beginPath()
      ctx.arc(x, y, 6, 0, Math.PI * 2)
      ctx.stroke()
    } else if (name === 'rain') {
      ctx.beginPath()
      ctx.arc(x, y - 2, 5, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.restore()
  }
}

function elFocus(el) {
  if (document.activeElement !== el) el.focus({ preventScroll: true })
}

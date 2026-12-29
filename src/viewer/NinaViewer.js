import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js'
import { mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { SimpleSSAOPass } from './SimpleSSAOPass.js'
import { LCD_CYCLE, SCREEN_FILES } from '../screens.js'
import { NinaScreen } from '../simulator/NinaScreen.js'

const DEFAULT_CAM = new THREE.Vector3(248, 92, 318)
const DEFAULT_TARGET = new THREE.Vector3(0, 2, 10)

function assetUrl(path) {
  return `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`
}

function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2
}

function clamp01(v) {
  return Math.min(1, Math.max(0, v))
}

function sequentialPartT(part, globalT, maxOrder) {
  const reverseIndex = maxOrder - part.assemblyOrder
  const start = reverseIndex / maxOrder
  const end = (reverseIndex + 1) / maxOrder
  return easeInOut(clamp01((globalT - start) / (end - start || 1)))
}

function decodePartGeometry(geometry) {
  const position = geometry.getAttribute('position')
  const decoded = new Float32Array(position.count * 3)
  for (let i = 0; i < position.count; i += 1) {
    decoded[i * 3] = position.getX(i)
    decoded[i * 3 + 1] = position.getY(i)
    decoded[i * 3 + 2] = position.getZ(i)
  }
  const next = new THREE.BufferGeometry()
  next.setAttribute('position', new THREE.BufferAttribute(decoded, 3))
  if (geometry.index) next.setIndex(geometry.index.clone())
  next.computeBoundingBox()
  next.computeBoundingSphere()
  return next
}

function fillMissingNormals(geometry) {
  const position = geometry.getAttribute('position')
  const normal = geometry.getAttribute('normal')
  if (!position || !normal) return
  for (let i = 0; i < position.count; i += 3) {
    const missing = [0, 1, 2].some((corner) => {
      const index = i + corner
      return Math.hypot(normal.getX(index), normal.getY(index), normal.getZ(index)) < 1e-5
    })
    if (!missing) continue
    const ax = position.getX(i)
    const ay = position.getY(i)
    const az = position.getZ(i)
    const bx = position.getX(i + 1)
    const by = position.getY(i + 1)
    const bz = position.getZ(i + 1)
    const cx = position.getX(i + 2)
    const cy = position.getY(i + 2)
    const cz = position.getZ(i + 2)
    let nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay)
    let ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az)
    let nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
    const length = Math.hypot(nx, ny, nz) || 1
    nx /= length
    ny /= length
    nz /= length
    for (let corner = 0; corner < 3; corner += 1) {
      const index = i + corner
      if (Math.hypot(normal.getX(index), normal.getY(index), normal.getZ(index)) < 1e-5) {
        normal.setXYZ(index, nx, ny, nz)
      }
    }
  }
  normal.needsUpdate = true
}

function alignSphericalShell(geometry) {
  const position = geometry.getAttribute('position')
  const normal = geometry.getAttribute('normal')
  geometry.computeBoundingSphere()
  const center = geometry.boundingSphere.center
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i) - center.x
    const y = position.getY(i) - center.y
    const z = position.getZ(i) - center.z
    const radius = Math.hypot(x, y, z) || 1
    const rx = x / radius
    const ry = y / radius
    const rz = z / radius
    const nx = normal.getX(i)
    const ny = normal.getY(i)
    const nz = normal.getZ(i)
    const length = Math.hypot(nx, ny, nz) || 1
    const dot = (nx * rx + ny * ry + nz * rz) / length
    const align = Math.abs(dot)
    // Hole walls sit near perpendicular to the sphere radius and stay creased.
    if (align < 0.58) continue
    const sign = dot < 0 ? -1 : 1
    const weight = Math.min(1, (align - 0.58) / 0.22)
    const mx = (nx / length) * (1 - weight) + rx * sign * weight
    const my = (ny / length) * (1 - weight) + ry * sign * weight
    const mz = (nz / length) * (1 - weight) + rz * sign * weight
    const mixed = Math.hypot(mx, my, mz) || 1
    normal.setXYZ(i, mx / mixed, my / mixed, mz / mixed)
  }
  normal.needsUpdate = true
}

function smoothPartGeometry(geometry, partId) {
  // Meshopt keeps positions as normalized Int16 interleaved attributes.
  // Decode to Float32 before welding so curved shells share vertices.
  const decoded = decodePartGeometry(geometry)
  const merged = mergeVertices(decoded, 1e-4)
  const creased = toCreasedNormals(merged, THREE.MathUtils.degToRad(30), 1e-4)
  fillMissingNormals(creased)
  if (partId === 'dome' || partId === 'chamber') alignSphericalShell(creased)
  creased.computeBoundingBox()
  creased.computeBoundingSphere()
  decoded.dispose()
  if (merged !== creased) merged.dispose()
  geometry.dispose()
  return creased
}

function studioMaterial(part) {
  const rubber = String(part.material?.look || '').includes('rubber')
  const ring = /nut|ring|gasket/.test(part.id)
  const color = rubber ? 0x141518 : ring ? 0x3c434e : 0x2c3138
  return new THREE.MeshPhysicalMaterial({
    color,
    metalness: 0,
    roughness: rubber ? 0.78 : 0.55,
    clearcoat: 0,
    sheen: rubber ? 0.18 : 0.04,
    sheenRoughness: 0.7,
    sheenColor: new THREE.Color(rubber ? 0x2a2c30 : 0x6a717c),
    envMapIntensity: 0.7,
  })
}

function gradientBackdrop() {
  const canvas = document.createElement('canvas')
  canvas.width = 16
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  const gradient = ctx.createLinearGradient(0, 0, 0, 256)
  gradient.addColorStop(0, '#232830')
  gradient.addColorStop(0.55, '#171b21')
  gradient.addColorStop(1, '#101318')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 16, 256)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

export class NinaViewer {
  constructor(canvas, options = {}) {
    this.canvas = canvas
    this.options = options
    this.lang = options.lang || 'en'
    this.reducedMotion = Boolean(options.reducedMotion)
    this.preserveDrawingBuffer = Boolean(options.preserveDrawingBuffer)
    this.onPartChange = options.onPartChange || (() => {})
    this.onReady = options.onReady || (() => {})
    this.onError = options.onError || (() => {})
    this.onScreenChange = options.onScreenChange || (() => {})
    this.onExplodeChange = options.onExplodeChange || (() => {})
    this.onModeChange = options.onModeChange || (() => {})
    this.liveDisplay = options.liveDisplay ?? !this.preserveDrawingBuffer
    this.mode = 'orbit'
    this.screenHit = null
    this.camAnim = null
    this.face = null
    this.liveTex = null

    this.partsMeta = null
    this.partGroups = new Map()
    this.partMeshes = []
    this.selectedId = null
    this.hoveredId = null
    this.hidden = new Set()
    this.isolatedId = null
    this.explodeT = 0
    this.explodeAnim = null
    this.screenId = 'ojos-reposo.png'
    this.cycleIndex = 0
    this.cycleTimer = 0
    this.userPickedScreen = false
    this.ready = false
    this.running = false
    this.needsRender = true
    this.clock = new THREE.Timer()
    this.pointer = new THREE.Vector2()
    this.raycaster = new THREE.Raycaster()
    this.pointerDown = null
    this.textures = new Map()
    this.lcdMix = 0
    this.lcdFrom = null
    this.lcdTo = null
  }

  async load() {
    try {
      await MeshoptDecoder.ready
      this.#initRenderer()
      this.#initScene()
      const meta = await fetch(assetUrl('models/parts.json')).then((r) => {
        if (!r.ok) throw new Error('parts.json')
        return r.json()
      })
      this.partsMeta = meta
      await this.#loadParts(meta)
      await this.#loadScreens()
      this.#buildDisplay(meta.anchors.screen)
      this.resetView()
      if (this.liveDisplay) this.#startLiveFace()
      else this.setScreen('ojos-reposo.png', { instant: true, user: false })
      this.ready = true
      this.needsRender = true
      this.onReady()
    } catch (err) {
      console.error(err)
      this.onError(err)
    }
  }

  start() {
    if (this.running) return
    this.running = true
    this.clock.reset()
    const loop = () => {
      if (!this.running) return
      this.raf = requestAnimationFrame(loop)
      this.#tick()
    }
    loop()
  }

  stop() {
    this.running = false
    if (this.raf) cancelAnimationFrame(this.raf)
  }

  resize() {
    if (!this.renderer) return
    const parent = this.canvas.parentElement
    const w = Math.max(1, parent.clientWidth)
    const h = Math.max(1, parent.clientHeight)
    const pr = Math.min(window.devicePixelRatio || 1, this.#pixelRatioCap())
    this.renderer.setPixelRatio(pr)
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.composer?.setSize(w, h)
    this.ssaoPass?.setSize(w * pr, h * pr)
    this.bloomPass?.setSize(w, h)
    this.needsRender = true
  }

  setLanguage(lang) {
    this.lang = lang
    this.face?.setLanguage(lang === 'es' ? 'es' : 'en')
    this.#emitPart()
  }

  enterSimulate() {
    if (!this.ready) return
    this.mode = 'simulate'
    this.explodeAnim = null
    this.explodeT = 0
    this.#applyExplode()
    this.controls.enabled = false
    this.#restoreLiveFace()
    this.#flyTo(this.#simulatePose(), 1.15)
    this.canvas.focus?.({ preventScroll: true })
    this.onModeChange(this.mode)
    this.needsRender = true
  }

  leaveSimulate() {
    this.mode = 'orbit'
    this.screenHit = null
    this.controls.enabled = true
    this.#flyTo({ pos: DEFAULT_CAM.clone(), target: DEFAULT_TARGET.clone() }, 0.9)
    this.onModeChange(this.mode)
    this.needsRender = true
  }

  #startLiveFace() {
    const canvas = document.createElement('canvas')
    this.face = new NinaScreen(canvas, {
      externalInput: true,
      reducedMotion: this.reducedMotion,
      lang: this.lang === 'es' ? 'es' : 'en',
    })
    this.face.start()
    this.liveTex = new THREE.CanvasTexture(canvas)
    this.liveTex.colorSpace = THREE.SRGBColorSpace
    this.liveTex.anisotropy = 8
    this.liveTex.minFilter = THREE.LinearFilter
    this.#restoreLiveFace()
    this.userPickedScreen = true
  }

  #restoreLiveFace() {
    if (!this.liveTex || !this.lcdMatA) return
    this.#applyLcdTexture(this.lcdMatA, this.liveTex)
    this.#applyLcdTexture(this.lcdMatB, this.liveTex)
    this.lcdMatB.opacity = 0
    this.lcdMix = 0
    this.userPickedScreen = true
  }

  #applyLcdTexture(mat, tex) {
    mat.map = tex
    mat.needsUpdate = true
  }

  #simulatePose() {
    this.lcdGroup.updateWorldMatrix(true, false)
    const center = new THREE.Vector3()
    this.lcdGroup.getWorldPosition(center)
    const normal = this.lcdNormal.clone().transformDirection(this.lcdGroup.matrixWorld).normalize()
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.lcdGroup.getWorldQuaternion(new THREE.Quaternion()))
    const mobile = window.matchMedia('(max-width: 800px)').matches
    const dist = mobile ? 132 : 118
    const pos = center.clone().addScaledVector(normal, dist).addScaledVector(right, mobile ? 18 : 34).add(new THREE.Vector3(0, 8, 0))
    return { pos, target: center }
  }

  #flyTo(pose, duration) {
    if (this.reducedMotion) {
      this.camera.position.copy(pose.pos)
      this.controls.target.copy(pose.target)
      this.controls.update()
      return
    }
    this.camAnim = {
      fromPos: this.camera.position.clone(),
      fromTarget: this.controls.target.clone(),
      toPos: pose.pos.clone(),
      toTarget: pose.target.clone(),
      start: performance.now(),
      duration: duration * 1000,
    }
  }

  #hitScreen(ev) {
    this.#setPointer(ev)
    this.raycaster.setFromCamera(this.pointer, this.camera)
    if (!this.lcdMesh || !this.lcdGroup?.visible) return null
    const hits = this.raycaster.intersectObject(this.lcdMesh, false)
    if (!hits.length || !hits[0].uv) return null
    return {
      x: hits[0].uv.x * 480,
      y: (1 - hits[0].uv.y) * 480,
    }
  }

  #aimFromEvent(ev) {
    if (!this.face || !this.lcdGroup) return
    this.#setPointer(ev)
    this.raycaster.setFromCamera(this.pointer, this.camera)
    const planePoint = new THREE.Vector3()
    this.lcdGroup.getWorldPosition(planePoint)
    const normal = this.lcdNormal.clone().transformDirection(this.lcdGroup.matrixWorld).normalize()
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, planePoint)
    const hit = new THREE.Vector3()
    if (!this.raycaster.ray.intersectPlane(plane, hit)) return
    const local = this.lcdGroup.worldToLocal(hit.clone())
    const x = ((local.x / this.lcdRadius) * 0.5 + 0.5) * 480
    const y = (0.5 - local.y / this.lcdRadius) * 480
    this.face.lookAt(x, y)
  }

  setExplode(t, { animate = false, duration = 2.4 } = {}) {
    const target = clamp01(t)
    if (!animate || this.reducedMotion) {
      this.explodeAnim = null
      this.explodeT = target
      this.#applyExplode()
      this.#frameExplode()
      this.onExplodeChange(this.explodeT)
      return
    }
    this.explodeAnim = {
      from: this.explodeT,
      to: target,
      start: performance.now(),
      duration: duration * 1000,
    }
  }

  explode() {
    this.setExplode(1, { animate: true })
  }

  assemble() {
    this.setExplode(0, { animate: true })
  }

  resetView() {
    this.hidden.clear()
    this.isolatedId = null
    this.selectedId = null
    this.explodeAnim = null
    this.explodeT = 0
    this.#applyExplode()
    this.#applyVisibility()
    this.#applyHighlight()
    if (this.mode === 'simulate') {
      this.#flyTo(this.#simulatePose(), 0.7)
    } else {
      this.camera.position.copy(DEFAULT_CAM)
      this.controls.target.copy(DEFAULT_TARGET)
      this.controls.update()
    }
    this.onExplodeChange(0)
    this.#emitPart()
    this.needsRender = true
  }

  selectPart(id) {
    this.selectedId = id
    this.#applyHighlight()
    this.#emitPart()
    this.needsRender = true
  }

  isolateSelected() {
    if (!this.selectedId) return
    this.isolatedId = this.selectedId
    this.hidden.clear()
    this.#applyVisibility()
    this.#frameSelected()
    this.needsRender = true
  }

  hideSelected() {
    if (!this.selectedId) return
    this.hidden.add(this.selectedId)
    if (this.isolatedId === this.selectedId) this.isolatedId = null
    this.#applyVisibility()
    this.needsRender = true
  }

  showAll() {
    this.hidden.clear()
    this.isolatedId = null
    this.#applyVisibility()
    this.needsRender = true
  }

  setScreen(file, { instant = false, user = true } = {}) {
    if (!SCREEN_FILES.includes(file) && file !== 'overview.png') return
    this.userPickedScreen = user
    this.screenId = file
    const tex = this.textures.get(file)
    if (!tex || !this.lcdMat) return
    if (instant || this.reducedMotion || !this.lcdMatA.map) {
      this.#applyLcdTexture(this.lcdMatA, tex)
      this.#applyLcdTexture(this.lcdMatB, tex)
      this.lcdMatB.opacity = 0
      this.lcdMix = 0
    } else {
      this.#applyLcdTexture(this.lcdMatB, tex)
      this.lcdMatB.opacity = 0
      this.lcdMix = 0
    }
    this.onScreenChange(file)
    this.needsRender = true
  }

  setView(name) {
    const views = {
      hero: { pos: [248, 92, 318], target: [0, 2, 10] },
      side: { pos: [340, 36, 120], target: [0, 0, 8] },
      exploded: { pos: [500, 220, 640], target: [0, 28, 0] },
      top: { pos: [12, 420, 48], target: [0, 0, 0] },
      og: { pos: [230, 78, 300], target: [0, 0, 12] },
    }
    const view = views[name] || views.hero
    this.camera.position.set(...view.pos)
    this.controls.target.set(...view.target)
    this.controls.update()
    this.needsRender = true
  }

  renderOnce() {
    this.#applyExplode()
    this.controls.update()
    this.#draw()
  }

  dispose() {
    this.stop()
    this.controls?.dispose()
    this.composer?.dispose()
    this.renderer?.dispose()
  }

  #pixelRatioCap() {
    return window.matchMedia('(max-width: 800px)').matches ? 1.5 : 1.85
  }

  #initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: this.preserveDrawingBuffer,
    })
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.AgXToneMapping
    this.renderer.toneMappingExposure = 1.02
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.setClearColor(0x14181e, 1)
  }

  #initScene() {
    this.scene = new THREE.Scene()
    this.scene.background = gradientBackdrop()
    this.camera = new THREE.PerspectiveCamera(32, 1, 1, 4000)
    this.controls = new OrbitControls(this.camera, this.canvas)
    this.controls.enableDamping = !this.reducedMotion
    this.controls.dampingFactor = 0.06
    this.controls.minDistance = 120
    this.controls.maxDistance = 920
    this.controls.maxPolarAngle = Math.PI * 0.92
    this.controls.target.copy(DEFAULT_TARGET)
    this.controls.addEventListener('change', () => {
      this.needsRender = true
    })

    const pmrem = new THREE.PMREMGenerator(this.renderer)
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    this.scene.environmentIntensity = 0.5
    pmrem.dispose()

    RectAreaLightUniformsLib.init()

    const hemi = new THREE.HemisphereLight(0xe7eef6, 0x2a2622, 0.34)
    this.scene.add(hemi)

    const keyArea = new THREE.RectAreaLight(0xfff4e8, 5.6, 280, 200)
    keyArea.position.set(170, 210, 230)
    keyArea.lookAt(0, 10, 0)
    this.scene.add(keyArea)

    const fillArea = new THREE.RectAreaLight(0xd5e2f2, 2.6, 240, 180)
    fillArea.position.set(-220, 70, 120)
    fillArea.lookAt(0, 0, 0)
    this.scene.add(fillArea)

    const rimArea = new THREE.RectAreaLight(0xffe2b8, 3.4, 180, 220)
    rimArea.position.set(-30, 90, -240)
    rimArea.lookAt(0, 20, 0)
    this.scene.add(rimArea)

    const key = new THREE.DirectionalLight(0xfff6ec, 0.72)
    key.position.set(140, 240, 160)
    key.castShadow = true
    key.shadow.mapSize.set(2048, 2048)
    key.shadow.camera.near = 20
    key.shadow.camera.far = 800
    key.shadow.camera.left = -220
    key.shadow.camera.right = 220
    key.shadow.camera.top = 220
    key.shadow.camera.bottom = -220
    key.shadow.bias = -0.0002
    key.shadow.radius = 6
    key.shadow.intensity = 0.55
    this.scene.add(key)

    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(280, 64),
      new THREE.ShadowMaterial({ opacity: 0.32 }),
    )
    ground.rotation.x = -Math.PI / 2
    ground.position.y = -96
    ground.receiveShadow = true
    this.scene.add(ground)

    const contact = new THREE.Mesh(
      new THREE.CircleGeometry(118, 48),
      new THREE.MeshBasicMaterial({
        color: 0x000000,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      }),
    )
    contact.rotation.x = -Math.PI / 2
    contact.position.y = -95.6
    contact.scale.set(1, 0.72, 1)
    this.scene.add(contact)

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(280, 64),
      new THREE.MeshStandardMaterial({
        color: 0x161a20,
        roughness: 0.88,
        metalness: 0.02,
      }),
    )
    floor.rotation.x = -Math.PI / 2
    floor.position.y = -96.4
    floor.receiveShadow = true
    this.scene.add(floor)

    this.root = new THREE.Group()
    this.scene.add(this.root)

    const mobile = window.matchMedia('(max-width: 800px)').matches
    this.composer = new EffectComposer(this.renderer)
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    if (!mobile) {
      this.ssaoPass = new SimpleSSAOPass(this.scene, this.camera, 1, 1)
      this.ssaoPass.ssaoMaterial.uniforms.intensity.value = 0.32
      this.composer.addPass(this.ssaoPass)
    }
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), mobile ? 0.12 : 0.16, 0.45, 0.94)
    this.composer.addPass(this.bloomPass)
    this.composer.addPass(new OutputPass())

    this.resize()
    this.#bindPointer()
    window.addEventListener('resize', () => this.resize())
  }

  async #loadParts(meta) {
    const loader = new GLTFLoader()
    loader.setMeshoptDecoder(MeshoptDecoder)
    await Promise.all(
      meta.parts.map(async (part) => {
        const gltf = await loader.loadAsync(assetUrl(part.file))
        const group = new THREE.Group()
        group.name = part.id
        gltf.scene.traverse((child) => {
          if (!child.isMesh) return
          child.geometry = smoothPartGeometry(child.geometry, part.id)
          child.castShadow = true
          child.receiveShadow = true
          child.userData.partId = part.id
          child.material = studioMaterial(part)
          this.partMeshes.push(child)
        })
        group.add(gltf.scene)
        group.userData.part = part
        this.root.add(group)
        this.partGroups.set(part.id, group)
      }),
    )
  }

  async #loadScreens() {
    const loader = new THREE.TextureLoader()
    await Promise.all(
      SCREEN_FILES.map(async (file) => {
        const tex = await loader.loadAsync(assetUrl(`assets/screens/${file}`))
        tex.colorSpace = THREE.SRGBColorSpace
        tex.anisotropy = 8
        tex.minFilter = THREE.LinearMipmapLinearFilter
        this.textures.set(file, tex)
      }),
    )
  }

  #buildDisplay(screen) {
    const center = new THREE.Vector3().fromArray(screen.center)
    const normal = new THREE.Vector3().fromArray(screen.normal).normalize()
    const up = new THREE.Vector3().fromArray(screen.up).normalize()
    const x = new THREE.Vector3().crossVectors(up, normal).normalize()
    const y = new THREE.Vector3().crossVectors(normal, x).normalize()
    const basis = new THREE.Matrix4().makeBasis(x, y, normal)
    const quat = new THREE.Quaternion().setFromRotationMatrix(basis)

    this.lcdGroup = new THREE.Group()
    this.lcdGroup.quaternion.copy(quat)
    this.lcdGroup.position.copy(center)

    const lcdGeo = new THREE.CircleGeometry(screen.activeAreaRadius, 80)
    const idle = this.textures.get('ojos-reposo.png')
    this.lcdMatA = new THREE.MeshBasicMaterial({
      map: idle,
      toneMapped: false,
    })
    this.lcdMatB = new THREE.MeshBasicMaterial({
      map: idle,
      toneMapped: false,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
    const lcdA = new THREE.Mesh(lcdGeo, this.lcdMatA)
    const lcdB = new THREE.Mesh(lcdGeo, this.lcdMatB)
    lcdA.position.z = 0.18
    lcdB.position.z = 0.2
    lcdA.renderOrder = 2
    lcdB.renderOrder = 3
    this.lcdGroup.add(lcdA, lcdB)
    this.lcdMat = this.lcdMatA

    const bezel = new THREE.Mesh(
      new THREE.RingGeometry(screen.activeAreaRadius, screen.seatRadius, 80),
      new THREE.MeshStandardMaterial({
        color: 0x0a0b0d,
        roughness: 0.45,
        metalness: 0.2,
      }),
    )
    bezel.position.z = 0.12
    this.lcdGroup.add(bezel)

    const glass = new THREE.Mesh(
      new THREE.CircleGeometry(screen.glassRadius, 80),
      new THREE.MeshBasicMaterial({
        color: 0xd5deea,
        transparent: true,
        opacity: 0.045,
        depthWrite: false,
      }),
    )
    glass.position.z = 0.32
    glass.renderOrder = 4
    this.lcdGroup.add(glass)

    const fresnel = new THREE.Mesh(
      new THREE.CircleGeometry(screen.glassRadius, 80),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {},
        vertexShader: `
          varying vec3 vNormal;
          varying vec3 vView;
          void main() {
            vec4 world = modelMatrix * vec4(position, 1.0);
            vNormal = normalize(mat3(modelMatrix) * normal);
            vView = normalize(cameraPosition - world.xyz);
            gl_Position = projectionMatrix * viewMatrix * world;
          }
        `,
        fragmentShader: `
          varying vec3 vNormal;
          varying vec3 vView;
          void main() {
            float fresnel = pow(1.0 - abs(dot(normalize(vNormal), normalize(vView))), 2.4);
            float spec = pow(max(dot(normalize(vNormal), normalize(vView + vec3(0.15, 0.35, 0.2))), 0.0), 48.0);
            vec3 color = vec3(0.82, 0.88, 0.96) * fresnel + vec3(1.0) * spec * 0.55;
            gl_FragColor = vec4(color, fresnel * 0.22 + spec * 0.18);
          }
        `,
      }),
    )
    fresnel.position.z = 0.36
    fresnel.renderOrder = 5
    this.lcdGroup.add(fresnel)

    this.lcdMesh = lcdA
    this.lcdRadius = screen.activeAreaRadius

    const glow = new THREE.PointLight(0xffc27a, 0.28, 90, 2)
    glow.position.z = 8
    this.lcdGroup.add(glow)
    this.lcdGlow = glow

    this.root.add(this.lcdGroup)
    this.lcdCenter = center.clone()
    this.lcdNormal = normal
  }

  #bindPointer() {
    const el = this.canvas
    el.tabIndex = 0
    el.addEventListener('pointermove', (ev) => {
      this.#aimFromEvent(ev)
      if (this.screenHit) {
        const uv = this.#hitScreen(ev) || this.screenHit
        this.screenHit = uv
        this.face?.pointerMove(uv.x, uv.y)
        this.needsRender = true
        return
      }
      this.#setPointer(ev)
      if (this.pointerDown) {
        const dx = ev.clientX - this.pointerDown.x
        const dy = ev.clientY - this.pointerDown.y
        if (Math.hypot(dx, dy) > 6) this.pointerDown.moved = true
      }
      if (this.mode === 'simulate') {
        el.style.cursor = this.#hitScreen(ev) ? 'pointer' : 'default'
        return
      }
      const hit = this.#hitPart()
      const id = hit?.userData.partId || null
      if (id !== this.hoveredId) {
        this.hoveredId = id
        el.style.cursor = id ? 'pointer' : 'grab'
        this.#applyHighlight()
        this.needsRender = true
      }
    })
    el.addEventListener('pointerdown', (ev) => {
      const uv = this.face && this.explodeT < 0.02 ? this.#hitScreen(ev) : null
      if (uv) {
        this.screenHit = uv
        this.controls.enabled = false
        el.focus({ preventScroll: true })
        this.face.pointerDown(uv.x, uv.y)
        el.setPointerCapture?.(ev.pointerId)
        this.needsRender = true
        return
      }
      this.pointerDown = { x: ev.clientX, y: ev.clientY, moved: false }
    })
    const endScreenPointer = (ev) => {
      if (!this.screenHit) return false
      const uv = this.#hitScreen(ev) || this.screenHit
      this.face?.pointerUp(uv.x, uv.y)
      this.screenHit = null
      this.controls.enabled = this.mode !== 'simulate'
      this.needsRender = true
      return true
    }
    el.addEventListener('pointerup', (ev) => {
      if (endScreenPointer(ev)) return
      if (!this.pointerDown || this.pointerDown.moved) {
        this.pointerDown = null
        return
      }
      this.#setPointer(ev)
      const hit = this.#hitPart()
      this.selectPart(hit?.userData.partId || null)
      this.pointerDown = null
    })
    el.addEventListener('pointercancel', (ev) => {
      if (endScreenPointer(ev)) return
      this.pointerDown = null
    })
    el.addEventListener('pointerleave', () => {
      this.face?.clearLook()
      this.hoveredId = null
      this.#applyHighlight()
      this.needsRender = true
    })
    el.addEventListener('keydown', (ev) => {
      if (!this.face) return
      if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Escape', ' '].includes(ev.key)) return
      ev.preventDefault()
      this.face.key(ev.key)
      this.needsRender = true
    })
  }

  #setPointer(ev) {
    const rect = this.canvas.getBoundingClientRect()
    this.pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1
    this.pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1
  }

  #hitPart() {
    this.raycaster.setFromCamera(this.pointer, this.camera)
    const hits = this.raycaster.intersectObjects(this.partMeshes, false)
    return hits.find((h) => h.object.visible && h.object.parent?.visible !== false)?.object
  }

  #frameExplode() {
    const assembled = DEFAULT_CAM
    const exploded = new THREE.Vector3(500, 220, 640)
    this.camera.position.lerpVectors(assembled, exploded, this.explodeT)
    this.controls.target.set(0, 2 + this.explodeT * 26, 10)
    this.controls.update()
  }

  #frameSelected() {
    const group = this.partGroups.get(this.selectedId)
    if (!group) return
    const box = new THREE.Box3().setFromObject(group)
    const center = box.getCenter(new THREE.Vector3())
    const size = box.getSize(new THREE.Vector3()).length()
    const dir = this.camera.position.clone().sub(this.controls.target).normalize()
    this.controls.target.copy(center)
    this.camera.position.copy(center).addScaledVector(dir, Math.max(160, size * 2.4))
    this.controls.update()
  }

  #applyExplode() {
    if (!this.partsMeta) return
    const maxOrder = Math.max(...this.partsMeta.parts.map((p) => p.assemblyOrder))
    for (const part of this.partsMeta.parts) {
      const group = this.partGroups.get(part.id)
      if (!group) continue
      const local = sequentialPartT(part, this.explodeT, maxOrder)
      const dir = part.explode.direction
      const d = part.explode.distance * local
      group.position.set(dir[0] * d, dir[1] * d, dir[2] * d)
    }
    const dome = this.partGroups.get('dome')
    if (dome && this.lcdGroup && this.lcdCenter) {
      this.lcdGroup.position.copy(this.lcdCenter).add(dome.position)
    }
    this.needsRender = true
  }

  #applyVisibility() {
    for (const [id, group] of this.partGroups) {
      const isolated = this.isolatedId && id !== this.isolatedId
      group.visible = !this.hidden.has(id) && !isolated
    }
    if (this.lcdGroup) {
      const domeHidden = this.hidden.has('dome') || (this.isolatedId && this.isolatedId !== 'dome')
      this.lcdGroup.visible = !domeHidden
    }
  }

  #applyHighlight() {
    for (const mesh of this.partMeshes) {
      const id = mesh.userData.partId
      const mat = mesh.material
      if (id === this.selectedId) {
        mat.emissive = new THREE.Color(0xf0a03a)
        mat.emissiveIntensity = 0.28
      } else if (id === this.hoveredId) {
        mat.emissive = new THREE.Color(0xf0a03a)
        mat.emissiveIntensity = 0.12
      } else {
        mat.emissive = new THREE.Color(0x000000)
        mat.emissiveIntensity = 0
      }
    }
  }

  #emitPart() {
    if (!this.selectedId || !this.partsMeta) {
      this.onPartChange(null)
      return
    }
    const part = this.partsMeta.parts.find((p) => p.id === this.selectedId)
    this.onPartChange(part)
  }

  #tick() {
    this.clock.update()
    const dt = this.clock.getDelta()
    if (this.liveTex) {
      this.liveTex.needsUpdate = true
      this.needsRender = true
    }
    if (this.camAnim) {
      const u = clamp01((performance.now() - this.camAnim.start) / this.camAnim.duration)
      const e = easeInOut(u)
      this.camera.position.lerpVectors(this.camAnim.fromPos, this.camAnim.toPos, e)
      this.controls.target.lerpVectors(this.camAnim.fromTarget, this.camAnim.toTarget, e)
      this.controls.update()
      this.needsRender = true
      if (u >= 1) this.camAnim = null
    }
    if (this.explodeAnim) {
      const u = clamp01((performance.now() - this.explodeAnim.start) / this.explodeAnim.duration)
      this.explodeT = THREE.MathUtils.lerp(this.explodeAnim.from, this.explodeAnim.to, easeInOut(u))
      this.#applyExplode()
      this.#frameExplode()
      this.onExplodeChange(this.explodeT)
      if (u >= 1) this.explodeAnim = null
    }

    if (this.lcdMatB && this.lcdMix < 1 && this.lcdMatA.map !== this.lcdMatB.map) {
      this.lcdMix = Math.min(1, this.lcdMix + dt / 0.55)
      this.lcdMatB.opacity = easeInOut(this.lcdMix)
      if (this.lcdMix >= 1) {
        this.#applyLcdTexture(this.lcdMatA, this.lcdMatB.map)
        this.lcdMatB.opacity = 0
        this.lcdMix = 0
      }
      this.needsRender = true
    }

    if (!this.liveDisplay && !this.userPickedScreen && !this.reducedMotion && this.ready) {
      this.cycleTimer += dt
      if (this.cycleTimer > 4.2) {
        this.cycleTimer = 0
        this.cycleIndex = (this.cycleIndex + 1) % LCD_CYCLE.length
        this.setScreen(LCD_CYCLE[this.cycleIndex], { user: false })
      }
    }

    const damp = this.controls.update()
    if (damp) this.needsRender = true
    if (this.needsRender) {
      this.#draw()
      this.needsRender = false
    }
  }

  #draw() {
    this.composer.render()
  }
}

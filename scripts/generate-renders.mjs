import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = resolve(root, 'assets/renders')
mkdirSync(outDir, { recursive: true })

const shots = [
  { name: 'hero-front-34', view: 'hero', explode: 0, screen: 'ojos-reposo.png', width: 2048, height: 1536 },
  { name: 'side', view: 'side', explode: 0, screen: 'ojos-reposo.png', width: 2048, height: 1536 },
  { name: 'exploded', view: 'exploded', explode: 1, screen: 'ojos-reposo.png', width: 2048, height: 1536 },
  { name: 'top', view: 'top', explode: 0, screen: 'ojos-reposo.png', width: 2048, height: 1536 },
  { name: 'og', view: 'og', explode: 0, screen: 'ojos-reposo.png', width: 1200, height: 630 },
]

function wait(ms) {
  return new Promise((resolveWait) => setTimeout(resolveWait, ms))
}

async function waitForServer(url, tries = 60) {
  for (let i = 0; i < tries; i += 1) {
    try {
      const res = await fetch(url)
      if (res.ok) return
    } catch {
      // retry
    }
    await wait(250)
  }
  throw new Error(`Server did not start: ${url}`)
}

const port = process.env.RENDER_PORT || '5179'
const base = `http://127.0.0.1:${port}/ninabot-3d`
let vite = null

async function serverUp(url) {
  try {
    const res = await fetch(url)
    return res.ok
  } catch {
    return false
  }
}

if (!(await serverUp(`${base}/render.html`))) {
  vite = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', port, '--strictPort', '--bypass-lock'], {
    cwd: root,
    stdio: 'pipe',
  })
  vite.stdout.on('data', (chunk) => process.stdout.write(chunk))
  vite.stderr.on('data', (chunk) => process.stderr.write(chunk))
}

try {
  await waitForServer(`${base}/render.html`)
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || '/usr/local/bin/google-chrome',
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
      '--enable-webgl',
    ],
  })

  for (const shot of shots) {
    const page = await browser.newPage({
      viewport: { width: shot.width, height: shot.height },
      deviceScaleFactor: 1,
    })
    const url = `${base}/render.html?view=${shot.view}&explode=${shot.explode}&screen=${shot.screen}`
    await page.goto(url, { waitUntil: 'networkidle' })
    await page.waitForFunction(() => window.__NINA_READY === true || window.__NINA_ERROR, null, { timeout: 60000 })
    const error = await page.evaluate(() => window.__NINA_ERROR)
    if (error) throw new Error(error)
    await wait(400)
    await page.evaluate(() => window.__NINA_VIEWER.renderOnce())
    const pngPath = resolve(outDir, `${shot.name}.png`)
    await page.locator('#viewer').screenshot({ path: pngPath, type: 'png' })
    await page.close()
    const webpPath = pngPath.replace(/\.png$/, '.webp')
    const converted = spawnSync('ffmpeg', ['-y', '-i', pngPath, '-c:v', 'libwebp', '-quality', '84', webpPath], {
      stdio: 'inherit',
    })
    if (converted.status !== 0) throw new Error(`ffmpeg webp failed for ${pngPath}`)
    const avifPath = pngPath.replace(/\.png$/, '.avif')
    const avif = spawnSync(
      'ffmpeg',
      ['-y', '-i', pngPath, '-c:v', 'libaom-av1', '-still-picture', '1', '-crf', '32', '-cpu-used', '6', avifPath],
      { stdio: 'inherit' },
    )
    if (avif.status !== 0) throw new Error(`ffmpeg avif failed for ${pngPath}`)
    console.log('wrote', pngPath, webpPath, avifPath)
  }

  await browser.close()
} finally {
  if (vite) vite.kill('SIGTERM')
}

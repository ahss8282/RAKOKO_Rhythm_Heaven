import assert from 'node:assert/strict'
import { createReadStream, readdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, sep } from 'node:path'
import { chromium, firefox, webkit } from 'playwright'

// Serve only the requested mount. No SPA fallback or access to public/ masters.
const mount = process.argv[2] ?? '/'
const channel = process.argv[3] ?? 'chrome'
const aac = process.argv.includes('--aac')
assert.ok(mount.startsWith('/') && mount.endsWith('/'))
const types = {
  '.html':'text/html; charset=utf-8', '.js':'text/javascript', '.css':'text/css', '.json':'application/json',
  '.woff2':'font/woff2', '.png':'image/png', '.webp':'image/webp', '.jpg':'image/jpeg',
  '.ogg':'audio/ogg', '.m4a':'audio/mp4', '.wav':'audio/wav'
}
const files = new Set(readdirSync('dist', {recursive:true}).map(file => file.split(sep).join('/')))
const misses = []
const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname
  const file = path.slice(mount.length) || 'index.html'
  const type = types[extname(file)]
  if (!path.startsWith(mount) || !type || !files.has(file)) {
    misses.push(path)
    res.writeHead(404).end()
    return
  }
  res.writeHead(200, {'Content-Type':type})
  createReadStream('dist/'+file).pipe(res)
})
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
const url = 'http://127.0.0.1:' + server.address().port + mount
const errors = [], paths = new Set()
let browser
try {
  const engine = {firefox, webkit}[channel] ?? chromium
  browser = await engine.launch(engine === chromium ? {channel} : {})
  const page = await browser.newPage({viewport:{width:1280,height:720}})
  page.setDefaultTimeout(15000)
  page.on('pageerror', e => errors.push('page: '+e.message))
  page.on('console', m => { if (m.type()==='error') errors.push('console: '+m.text()) })
  page.on('requestfailed', r => errors.push(r.url()+' '+r.failure()?.errorText))
  page.on('response', r => {
    if (!r.ok() || !r.url().startsWith(url)) errors.push(r.status()+' '+r.url())
    else paths.add(r.url().slice(url.length))
  })
  if (aac) await page.addInitScript(() => {
    // Simulate an unsupported Vorbis decoder. Let the real browser decode AAC.
    const decode = BaseAudioContext.prototype.decodeAudioData
    BaseAudioContext.prototype.decodeAudioData = function (data) {
      if (new DataView(data).getUint32(0) === 0x4f676753) return Promise.reject(Error('Unsupported Ogg'))
      return decode.call(this, data)
    }
  })
  await page.goto(url)
  await page.locator('#hub footer').waitFor()
  const checkImages = async () => {
    await page.evaluate(() => Promise.all([...document.images].map(img => img.decode())))
    assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight &&
      document.documentElement.scrollWidth <= innerWidth), 'Hub overflows viewport')
  }
  await checkImages()
  await page.click('#sticker')
  await page.click('[data-emote="peek"]')
  await page.locator('#chat img[alt=":peek:"]').last().waitFor()
  const playing = () => page.waitForFunction(() => document.body.dataset.view === 'play' &&
    document.querySelector('#game').dataset.phase === 'main' && /^0:0[1-9]/.test(document.querySelector('#clockRead').textContent))
  await page.click('[data-track="ch01"]')
  await page.click('#skip')
  await playing()
  await page.click('#leave')
  for (const part of [2,3]) {
    await page.click('[data-part="'+part+'"]')
    await checkImages()
  }
  await page.click('[data-track="final-remix"]')
  await playing()
  for (const path of ['assets/avatar-debut.webp','assets/hd-idle.webp','assets/ch-01.webp','assets/ch-final.webp',
    'assets/emotes/peek.png','assets/atlases/rakoko-atlas.png','assets/atlases/kimong-atlas.json',
    'assets/ch01-debut.webp','audio/ch01/practice.wav','audio/ch01/main.ogg','audio/final-remix/manifest.json',
    'audio/final-remix/chunk-00.wav','audio/final-remix/chunk-01.wav']) assert.ok(paths.has(path), 'Missing '+path)
  if (aac) assert.ok(paths.has('audio/ch01/main.m4a'))
  assert.ok(![...paths].some(p => p.endsWith('/main.wav') || p.startsWith('audio/final-remix/main.')))
  assert.deepEqual([...errors,...misses], [])
  console.log(channel, browser.version(), mount, paths.size, 'URLs, Hub + CH.01 + FINAL passed,',
    paths.has('audio/ch01/main.m4a') ? 'AAC' : 'OGG', 'with 0 console/page/network errors and 0 HTTP 404s')
} finally {
  if (errors.length || misses.length) console.error({errors,misses})
  await browser?.close()
  server.close()
}

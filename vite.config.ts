import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { defineConfig, normalizePath, type Plugin } from 'vite'

const source = resolve('assets-src')
const emoteSource=resolve(source,'emotes')
const roomSource=resolve(source,'backgrounds')
const hammaSource=resolve(source,'hamma')
const hammaFile=/^(idle|pack|miss|cheer|shock)\.(png|webp|jpe?g)$/
const wave2Source=resolve(source,'wave2')
const wave2Files=['chapel','coffin','debut','presenter','sebae1','sebae2'].map(name=>name+'.png')
const wave3Source=resolve(source,'wave3')
const wave3Files=['mocap','review','interview','quiz','karaoke','signoff'].map(name=>name+'.png')
const webpSheets=['hamma','ch01-debut','ch03-presenter','ch08-sebae','zodiac-kimong',
  'ch02-shrine','ch06-mocap','ch04-review','ch05-interview','ch10-quiz','ch11-karaoke','ch12-signoff','fever-live']
const hammaSheet='fallback/hamma.png'
const rooms=['bg-ch03','bg-ch03-sunset','bg-ch03-night','bg-ch05','bg-sebae','ch-03','ch-05','ch-sebae','ch-remix2',
  'bg-bongpang','bg-ch10','bg-ch11','bg-ch12','ch-bongpang','ch-10','ch-11','ch-12']
const roomFile=new RegExp('^('+rooms.join('|')+')\\.(png|jpe?g|webp)$')
const emoteIds='haikoko raba peek zero giteuk onyx mask ingjja mpose petition'.split(' ')
const emoteFile=new RegExp('^('+emoteIds.join('|')+')\\.(png|gif|webp)$')
const filePattern = /^(rakoko_m1_poses|rakoko_headset|kimong_scv|kimong_m15_reactions|bg_ch01_onair|bg_ch02_occult|bg_ch04_fieldnote|bg_ch06_mocap|bg_ch07_turret|bg_ch07_field)\.(png|jpe?g)$/i
function updateAssets() {
  // A release checkout contains the prepacked art and no Python inputs.
  if (process.env.CI === 'true' || !existsSync(source)) return
  const receipt = 'public/assets/sources.json'
  const packed = existsSync(receipt) ? JSON.parse(readFileSync(receipt,'utf8')) : null
  const emoteFiles=existsSync(emoteSource)?readdirSync(emoteSource).filter(name=>emoteFile.test(name)).map(name=>'emotes/'+name):[]
  const roomFiles=existsSync(roomSource)?readdirSync(roomSource).filter(name=>roomFile.test(name)).map(name=>'backgrounds/'+name):[]
  const poses=existsSync(hammaSource)?readdirSync(hammaSource).filter(name=>hammaFile.test(name)).map(name=>'hamma/'+name):[]
  const incoming = Object.fromEntries([...readdirSync(source).filter(name=>filePattern.test(name)),...emoteFiles,...roomFiles,hammaSheet,...poses,
    ...wave2Files.map(name=>'wave2/'+name),...wave3Files.map(name=>'wave3/'+name)].sort().map(name=>
    [name, createHash('sha256').update(readFileSync(resolve(source,name))).digest('hex')]))
  if (!packed || Object.keys(incoming).length!==Object.keys(packed).length ||
      Object.keys(incoming).some(k=>packed[k]!==incoming[k]) ||
      webpSheets.some(id=>['webp','json'].some(ext=>!existsSync('public/assets/'+id+'.'+ext))) ||
      emoteIds.some(id=>!existsSync('public/assets/emotes/'+id+'.png')) ||
      ['avatar-debut','bg-ch01-chapel','ch01-coffin','ch-01','ch-02','ch-04','ch-06','ch-07','ch-remix1','ch-final','hd-idle','hd-success','bg_ch02_occult',...rooms]
        .some(id=>!existsSync('public/assets/'+id+'.webp')) ||
      ['kimong-mask','kimong-mask-clap'].some(id=>!existsSync('public/assets/'+id+'.png')) ||
      ['bg_ch01_onair','bg_ch04_fieldnote','bg_ch06_mocap','bg_ch07_turret','bg_ch07_field'].some(id=>!existsSync('public/assets/'+id+'.jpg')) ||
      ['rakoko','kimong','kimong-expr','rakoko-turret','kimong-scv'].some(id=>['png','json'].some(ext=>!existsSync('public/assets/atlases/'+id+'-atlas.'+ext))))
    execFileSync('python', ['scripts/pack-assets.py'], {stdio:'inherit'})
}

export const stageArt = (pack = updateAssets): Plugin => ({
  name:'stage-art',
  // Vite indexes public/ before buildStart. Pack first so even a cold start
  // serves newly generated covers and backgrounds on the first request.
  config(_, env) {
    if (env.isPreview) return
    pack()
    // A publish during the initial watcher scan can miss both the index
    // and the add event. Let Vite's static middleware resolve those misses
    // from public/ before the SPA fallback can return index.html.
    if (env.command==='serve') return {
      resolve: { alias: [{find:/^\/(assets|audio)\//,replacement:'/public/$1/'}] }
    }
  },
  configureServer(server) {
    let timer: ReturnType<typeof setTimeout>
    server.watcher.on('all', (_event, file) => {
      const folder=dirname(resolve(file)), name=file.split(/[\\/]/).pop()!
      if (!(folder===source && filePattern.test(name)) && !(folder===emoteSource && emoteFile.test(name)) &&
          !(folder===roomSource && roomFile.test(name)) && !(folder===hammaSource && hammaFile.test(name)) &&
          !(folder===wave2Source && wave2Files.includes(name)) && !(folder===wave3Source && wave3Files.includes(name)) &&
          resolve(file)!==resolve(source,hammaSheet)) return
      clearTimeout(timer)
      timer = setTimeout(() => {
        try {
          pack()
          server.ws.send({type:'full-reload'})
        } catch { server.config.logger.error('Failed to pack stage art. Check the source images.') }
      }, 350)
    })
  },
})

export default defineConfig({
  base: process.env.VITE_BASE ?? './',
  plugins:[stageArt()],
  server: {
    headers: { 'Cache-Control': 'no-store' },
    // Ignore only the private workspace. Vite needs add/unlink events under
    // public/audio to keep the served cue list current after scoped builds.
    watch: { ignored: ['audio','.work'].map(dir=>normalizePath(resolve(dir))+'/**') },
    fs: { deny: ['.env', '.env.*', '**/.env*', '**/*.{crt,pem}', '**/.git/**', '**/audio/voice-overrides/**', '**/audio/voice-defaults/**', '**/audio/raw_secrets/**', '**/audio/approved/**', '**/audio/backup_m15/**', '**/.work/**'] }
  }
})

import { execFileSync, execSync, spawnSync } from 'node:child_process'
import { readdirSync, readFileSync, renameSync, rmSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const size = file => statSync(file, {throwIfNoEntry:false})?.size ?? 0
const mb = bytes => (bytes / 1_000_000).toFixed(6) + ' MB'
const audio = 'public/audio'
const tracks = readdirSync(audio, {withFileTypes:true}).filter(entry => entry.isDirectory())
  .map(entry => entry.name).filter(name => size(`${audio}/${name}/manifest.json`))
const final = JSON.parse(readFileSync(`${audio}/final-remix/manifest.json`, 'utf8'))
if (tracks.length !== 16 || final.chunks?.length !== 14) throw Error('Incomplete v1.0 track list or FINAL playlist')
for (const [i, chunk] of final.chunks.entries()) {
  const name = 'chunk-' + String(i).padStart(2, '0') + '.wav'
  if (chunk.file !== name || !size(`${audio}/final-remix/${name}`)) throw Error('Missing FINAL ' + name)
}

// Sharp guide transients can overshoot after AAC reconstruction. Meter the
// decoded pilot before publishing, retrying at higher quality only if needed.
function passesMeter(file) {
  const {status,stderr}=spawnSync('ffmpeg',['-nostdin','-hide_banner','-i',file,'-af',
    'loudnorm=I=-16:TP=-1.5:print_format=json','-f','null','-'],{encoding:'utf8'})
  if (status!==0) throw Error('Cannot measure '+file)
  const {input_i,input_tp}=JSON.parse(stderr.slice(stderr.lastIndexOf('{'),stderr.lastIndexOf('}')+1))
  return Math.abs(Number(input_i)+16)<=1 && Number(input_tp)<=-1.5
}

let encoded = 0
for (const track of tracks) {
  if (track === 'final-remix') continue
  const main = `${audio}/${track}/main`
  if (!size(main+'.ogg')) throw Error('Missing ' + main + '.ogg')
  const wav = main+'.wav', aac = main+'.m4a'
  // CI checks out the compressed assets only. A freshly rendered local master
  // invalidates the old fallback even when the new edit has the same duration.
  if (size(aac) && (!size(wav) || statSync(aac).mtimeMs >= statSync(wav).mtimeMs)) continue
  if (!size(wav)) throw Error(`Missing ${aac}. Run build:deploy with the local WAV masters and commit the M4As.`)
  const temp = aac + '.' + process.pid + '.tmp'
  try {
    const encode=bitrate=>execFileSync('ffmpeg', ['-nostdin','-y','-v','error','-i',wav,'-map','0:a:0','-map_metadata','-1',
      '-c:a','aac','-b:a',bitrate,'-ac','2','-ar','48000','-movflags','+faststart','-f','ipod',temp], {stdio:'inherit'})
    encode('128k')
    const {segments}=JSON.parse(readFileSync(`${audio}/${track}/tempoMap.json`,'utf8'))
    if (segments[0].bpm!==150 && !passesMeter(temp)) {
      encode('320k')
      if (!passesMeter(temp)) throw Error('AAC failed loudness or true peak limits for '+track)
    }
    renameSync(temp, aac)
    encoded++
  } finally {
    rmSync(temp, {force:true})
  }
}
console.log(`15 AAC fallbacks ready (${encoded} encoded), 14 FINAL chunks ready`)

// Keep the regular build intact for local exports and QA. Prune only its output.
execSync('npm run build', {stdio:'inherit'})
let files = 0, total = 0, largest = 0, largestPath
for (const entry of readdirSync('dist', {recursive:true, withFileTypes:true})) {
  if (!entry.isFile()) continue
  const path = join(entry.parentPath, entry.name)
  const name = relative('dist', path).split(sep).join('/')
  if (/^audio\/(?:[^/]+\/main\.wav|sfx\.wav|final-remix\/main\.ogg)$/.test(name) ||
      /(?:\.(?:bak|tmp|temp|swp)|~)$|\.tmp\.|^(?:tmp[\w-]{8}|\.DS_Store|Thumbs\.db)$/i.test(entry.name)) {
    rmSync(path)
    continue
  }
  if (/^\.env|\.(?:pem|key|p12|pfx)$/i.test(entry.name)) throw Error('Private file in dist: ' + name)
  const bytes = statSync(path).size
  files++
  total += bytes
  if (bytes > largest) { largest = bytes; largestPath = name }
}
console.log(`dist/ ${files} files, ${mb(total)}, largest ${mb(largest)} (${largestPath})`)
if (!files || largest >= 25_000_000) throw Error('Expected a nonempty release with every file below 25 MB')

// Read-only. Before the first commit, ripgrep can apply .gitignore without a repository.
import { execFileSync } from 'node:child_process'
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const git = existsSync('.git')
const list = git
  ? execFileSync('git', ['ls-files','-z','--cached','--others','--exclude-standard','--deduplicate'])
  : execFileSync('rg', ['--files','-0','--hidden','--no-config','--no-require-git','--no-ignore-parent',
      '--no-ignore-global','--no-ignore-dot','-g','!.git'])
const repo = list.toString().split('\0').filter(Boolean).map(p => p.replaceAll('\\','/')).sort()
const dist = readdirSync('dist', {recursive:true}).map(p => 'dist/'+p.replaceAll('\\','/'))
  .filter(p => !lstatSync(p).isDirectory()).sort()

// Compare the actual local values in memory. Never log matched content.
const values = new Set()
function collect(vars) {
  for (const [key, value] of Object.entries(vars)) {
    if (/(?:api_?key|secret|token|password|private_key|access_key|credential)/i.test(key) && value?.length >= 8)
      values.add(value)
  }
}
for (const entry of readdirSync('.', {withFileTypes:true})) {
  if (entry.isFile() && entry.name.startsWith('.env')) collect(parseEnv(readFileSync(entry.name,'utf8')))
}
collect({GEMINI_API_KEY:process.env.GEMINI_API_KEY})
const signatures = [
  /AIza[\w-]{35}|(?:AKIA|ASIA)[A-Z0-9]{16}|gh[pousr]_[\w]{32,}|github_pat_[\w]{40,}/,
  /(?:sk-(?:proj-|ant-)?|xox[baprs]-|npm_)[\w-]{20,}|-----BEGIN (?:[\w ]+ )?PRIVATE KEY-----/,
  /(?:api[_-]?key|access[_-]?key|client[_-]?secret|auth[_-]?token|password|passwd|private[_-]?key)["']?\s*[:=]\s*["']?[\w+/=-]{8,}/i,
  /(?:authorization["']?\s*[:=]\s*["']?(?:bearer|basic)\s+[\w+/=.-]{12,}|https?:\/\/[^/\s:@]+:[^\s/@]+@)/i
]
const clientMarkers = /GEMINI_API_KEY|AIza[\w-]{35}|(?:^|[^\w.])\.env(?:\.|["'\s/]|$)/
const privatePath = /(?:^|\/)(?:\.env[^/]*|\.npmrc|\.aws|\.work|node_modules|__pycache__|assets-src|Rakoko&Kimong-Images|voice-defaults|rakoko-voice-bank|raw_secrets|backup_m15|fixture-build|guides|approved|fixture)(?:\/|$)|\.(?:key|pem|pfx|p12|bak|tmp|temp|log)$/i
const masters = /(?:^|\/)audio\/(?:[^/]+\/main\.wav|sfx\.wav|final-remix\/main\.ogg)$/
const leaks = [], clientLeaks = [], excluded = [], oversized = []
function audit(label, files, limit) {
  if (!files.length) throw Error('No files found for '+label)
  let total = 0, largest = 0, name
  for (const file of files) {
    if (!lstatSync(file).isFile()) throw Error('Unexpected link or special file: '+file)
    if (privatePath.test(file) || masters.test(file) ||
        (file.startsWith('audio/') && file !== 'audio/voice-overrides/README.md')) excluded.push(file)
    const data = readFileSync(file)
    total += data.length
    if (data.length > largest) { largest = data.length; name = file }
    if (data.length >= limit) oversized.push(file)
    const text = data.toString('latin1')
    const secret = [...values].some(value => data.includes(value)) || signatures.some(pattern => pattern.test(text))
    if (secret) leaks.push(file)
    if (/^(?:src\/|public\/|dist\/|index\.html$)/.test(file) && (secret || clientMarkers.test(text))) clientLeaks.push(file)
  }
  console.log(label, files.length, 'files,', total, 'bytes,', (total/1e6).toFixed(6), 'MB, largest', name, largest, 'bytes')
}
audit('Git candidates', repo, 4_000_000)
audit('dist/', dist, 25_000_000)
for (const [name, paths] of Object.entries({SECRET_MATCHES:leaks, CLIENT_SECRET_LEAKS:clientLeaks,
  PRIVATE_FILES:excluded, OVERSIZED_FILES:oversized})) {
  console.log(name+'='+paths.length)
  if (paths.length) { console.error(paths); process.exitCode=1 }
}
for (const required of ['.gitignore','.github/workflows/deploy-pages.yml','audio/voice-overrides/README.md']) {
  if (!repo.includes(required)) throw Error('Missing '+required)
}
for (const [files, prefix] of [[repo,'public/'], [dist,'dist/']]) {
  const audio = files.filter(p => p.startsWith(prefix+'audio/'))
  if (audio.filter(p => p.endsWith('/main.m4a')).length !== 15 ||
      audio.filter(p => p.endsWith('/main.ogg')).length !== 15 ||
      audio.filter(p => /\/final-remix\/chunk-\d\d\.wav$/.test(p)).length !== 14)
    throw Error('Incomplete release audio in '+prefix)
}

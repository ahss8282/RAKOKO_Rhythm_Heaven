import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

// Preserve local capture destinations without publishing machine-specific paths.
export function captureTarget(variable, filename) {
  const config = '.work/capture-directory.txt'
  const folder = existsSync(config) ? readFileSync(config, 'utf8').trim() : 'test-results'
  return process.env[variable] || join(folder, filename)
}

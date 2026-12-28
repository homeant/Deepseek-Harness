import fsp from 'node:fs/promises'
import path from 'node:path'

/** Public asset names and the package-relative files behind them. */
export const PET_ASSETS = new Map([
  ['idle.webm', ['assets/pet/idle.webm', 'video/webm']],
  ['explore.webm', ['assets/pet/explore.webm', 'video/webm']],
  ['sort.webm', ['assets/pet/sort.webm', 'video/webm']],
  ['think.webm', ['assets/pet/think.webm', 'video/webm']],
  ['celebrate.webm', ['assets/pet/celebrate.webm', 'video/webm']],
  ['oops.webm', ['assets/pet/oops.webm', 'video/webm']],
  ['logo.png', ['icon.png', 'image/png']],
  ['main-character.png', ['assets/pet/main-character.png', 'image/png']],
])

/**
 * Read one allow-listed character asset from the plugin package.
 * Unknown names and paths that would leave the package root are refused.
 */
export async function readPetAsset(pluginRoot, name) {
  const entry = PET_ASSETS.get(String(name || ''))
  if (!entry) return null
  const root = path.resolve(pluginRoot)
  const file = path.resolve(root, entry[0])
  if (!file.startsWith(`${root}${path.sep}`)) throw new Error('asset path escapes plugin root')
  return { data: await fsp.readFile(file), contentType: entry[1] }
}

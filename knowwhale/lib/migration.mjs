import path from 'node:path'
import { lstat, rename, symlink } from 'node:fs/promises'

export const legacyExplorer = 'dafeiyu-explorer'
export const legacyDesktop = 'dafeiyu-desktop-pet'

// Move only the old default location, never merge two existing stores. Old DSH
// sessions and external links may still refer to the previous workspace path.
export async function migrateDirectory(previous, target, keepLink = false) {
  const stat = async file => {
    try { return await lstat(file) }
    catch (error) { if (error.code !== 'ENOENT') throw error }
  }
  if (await stat(target) || !(await stat(previous))?.isDirectory()) return false
  await rename(previous, target)
  if (keepLink) {
    try {
      await symlink(target, previous, process.platform === 'win32' ? 'junction' : 'dir')
    } catch (error) {
      await rename(target, previous)
      throw error
    }
  }
  return true
}

// Rebase only structured paths, without changing notes, user prompts or imported documents.
export function migrateState(state, previous, target) {
  let changed = false
  function rebase(item) {
    const value = item?.path
    if (typeof value !== 'string' || (value !== previous && !value.startsWith(previous + path.sep))) return
    item.path = target + value.slice(previous.length)
    changed = true
  }
  for (const root of state.roots) rebase(root)
  for (const item of [...state.memories, ...state.skills]) {
    if (Array.isArray(item.sources)) item.sources.forEach(rebase)
  }
  return changed
}

export function migrateReference(state) {
  for (const model of state.outputProfiles) {
    if (model.address !== 'http://127.0.0.1:8083/v1' || model.name !== 'Qwen3-TTS-12Hz-1.7B-Base-4bit') continue
    const voice = model.voices.find(item => item.id === model.id + ':dafeiyu')
    if (!voice) continue
    if (state.settings.speechOutput === voice.id) state.settings.speechOutput = model.id + ':knowwhale'
    voice.id = model.id + ':knowwhale'
    voice.label = '知鲸 · 淘气小女孩'
  }
}

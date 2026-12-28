import path from 'node:path'
import { createHash } from 'node:crypto'

export const MAX_FILE_BYTES = 512 * 1024
export const MAX_EXCERPT_CHARS = 2200

const TEXT_EXTENSIONS = new Set([
  'md', 'mdx', 'markdown', 'txt', 'rst', 'adoc', 'org',
  'json', 'jsonc', 'json5', 'yaml', 'yml', 'toml', 'ini', 'cfg', 'conf', 'xml', 'plist',
  'js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx', 'mts', 'cts', 'vue', 'svelte', 'astro',
  'py', 'pyi', 'rb', 'php', 'go', 'rs', 'swift', 'm', 'mm', 'java', 'kt', 'kts', 'scala',
  'c', 'h', 'cc', 'cpp', 'cxx', 'hpp', 'hh', 'cs', 'fs', 'lua', 'r', 'jl', 'ex', 'exs',
  'erl', 'hrl', 'clj', 'cljs', 'dart', 'sql', 'graphql', 'gql', 'proto',
  'sh', 'bash', 'zsh', 'fish', 'ps1', 'bat', 'cmd',
  'html', 'htm', 'css', 'scss', 'sass', 'less', 'tex', 'bib', 'csv', 'tsv',
])

const SPECIAL_TEXT_NAMES = new Set([
  'readme', 'license', 'licence', 'copying', 'notice', 'dockerfile', 'containerfile',
  'makefile', 'gnumakefile', 'justfile', 'procfile', 'gemfile', 'rakefile', 'podfile',
  'cmakelists.txt', 'vagrantfile', 'brewfile', 'build', 'workspace',
  '.env.example', '.env.sample', '.env.template', '.editorconfig',
])

const MANIFEST_NAMES = new Set([
  'package.json', 'pyproject.toml', 'cargo.toml', 'go.mod', 'composer.json', 'gemfile',
  'pom.xml', 'build.gradle', 'build.gradle.kts', 'pubspec.yaml', 'package.swift', 'deno.json',
])

const SKIPPED_DIRS = new Set([
  'node_modules', 'bower_components', 'vendor', 'dist', 'build', 'out', 'target', 'coverage',
  'venv', 'env', '__pycache__', '.pytest_cache', '.mypy_cache', '.ruff_cache', '.tox',
  'pods', 'deriveddata', 'library', 'caches', 'cache', 'tmp', 'temp',
  'keychains', 'cookies', 'local storage', 'session storage', 'login data', 'web data',
])

const SENSITIVE_EXACT = new Set([
  '.env', '.npmrc', '.pypirc', '.netrc', '.git-credentials', '.htpasswd', '.pgpass',
  '.authinfo', '.vault-token', 'credentials', 'credentials.json', 'credentials.yaml', 'credentials.yml',
  'secrets.json', 'secrets.yaml', 'secrets.yml', 'secret.json', 'secret.yaml', 'secret.yml',
  'service-account.json', 'service_account.json', 'authorized_keys', 'known_hosts',
  'id_rsa', 'id_dsa', 'id_ecdsa', 'id_ed25519', 'token', 'tokens', 'token.json', 'tokens.json',
])

const SENSITIVE_EXTENSIONS = new Set(['pem', 'key', 'p12', 'pfx', 'jks', 'keystore', 'kdbx', 'gpg', 'asc', 'crt', 'cer'])

const EXCLUDED_SPECIAL_NAMES = new Set(['.env.example', '.env.sample', '.env.template'])

/** Directory names skipped while discovering candidate files. Hidden folders are skipped except `.github`. */
export function isSkippedDirectory(name) {
  const lower = String(name || '').toLowerCase()
  if (lower === '.github') return false
  if (lower.startsWith('.')) return true
  return SKIPPED_DIRS.has(lower)
}

/** Whether a file name looks like a secret-bearing file that must never be read. */
export function isSensitiveFile(name) {
  const lower = String(name || '').toLowerCase()
  if (EXCLUDED_SPECIAL_NAMES.has(lower)) return false
  if (lower === '.env' || lower.startsWith('.env.')) return true
  if (SENSITIVE_EXACT.has(lower)) return true
  if (SENSITIVE_EXTENSIONS.has(path.extname(lower).slice(1))) return true
  if (/^(?:secrets?|credentials?|passwords?|private[-_]?key)(?:[._-].*)?$/.test(lower)) return true
  if (/^(?:id_rsa|id_ed25519|id_ecdsa)(?:\.pub)?$/.test(lower)) return true
  return false
}

function extensionOf(name) {
  const lower = String(name || '').toLowerCase()
  if (lower.startsWith('.env.')) return lower.slice(5)
  return path.extname(lower).slice(1)
}

/** Whether the file is a text file that may be read, after applying secret-name filters. */
export function isIndexableFile(name) {
  if (isSensitiveFile(name)) return false
  const lower = String(name || '').toLowerCase()
  if (SPECIAL_TEXT_NAMES.has(lower) || lower === 'dockerfile' || lower.startsWith('dockerfile.')) return true
  return TEXT_EXTENSIONS.has(extensionOf(name))
}

export function classifyFile(name, relPath = '') {
  const lower = String(name || '').toLowerCase()
  const rel = String(relPath || '').replaceAll('\\', '/').toLowerCase()
  const ext = extensionOf(name)
  if (lower === 'skill.md') return 'skill'
  if (MANIFEST_NAMES.has(lower)) return 'manifest'
  if (['md', 'mdx', 'markdown', 'rst', 'adoc', 'org', 'txt'].includes(ext)) return 'doc'
  if (/^(readme|changelog|contributing|architecture|design|guide|usage|todo)/.test(lower)) return 'doc'
  if (/(^|\/)(docs?|notes?|wiki|guides?)\//.test(rel)) return 'doc'
  if (['json', 'jsonc', 'json5', 'yaml', 'yml', 'toml', 'ini', 'cfg', 'conf', 'xml', 'plist'].includes(ext)) return 'config'
  if (['js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx', 'mts', 'cts', 'vue', 'svelte', 'astro', 'py', 'pyi', 'rb', 'php', 'go', 'rs', 'swift', 'm', 'mm', 'java', 'kt', 'kts', 'scala', 'c', 'h', 'cc', 'cpp', 'cxx', 'hpp', 'hh', 'cs', 'fs', 'lua', 'r', 'jl', 'ex', 'exs', 'dart', 'sql', 'sh', 'bash', 'zsh', 'fish', 'ps1', 'html', 'htm', 'css', 'scss', 'sass', 'less'].includes(ext)) return 'code'
  return 'text'
}

export function shortHash(value, length = 8) {
  return createHash('sha1').update(String(value ?? '')).digest('hex').slice(0, Math.max(4, Math.min(40, length)))
}

export function slugify(value, fallback = 'item') {
  const cleaned = String(value || '')
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  if (!cleaned || !/^[a-z0-9]/.test(cleaned)) return fallback
  return cleaned
}

export function truncate(value, max) {
  const text = String(value ?? '')
  if (!Number.isFinite(max) || max <= 0) return ''
  if (text.length <= max) return text
  return `${text.slice(0, Math.max(0, max - 1)).trimEnd()}…`
}

export function oneLine(value, max = 220) {
  return truncate(String(value ?? '').replace(/\s+/g, ' ').trim(), max)
}

export function uniqueStrings(values, max = 20) {
  const seen = new Set()
  const out = []
  for (const raw of values || []) {
    const value = String(raw ?? '').replace(/\s+/g, ' ').trim()
    if (!value) continue
    const key = value.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(value)
    if (out.length >= max) break
  }
  return out
}

/** Remove common secret shapes before excerpts are stored locally or sent to a model. */
export function redactSecrets(input) {
  let text = String(input ?? '')
  text = text.replace(/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g, '[已脱敏的私钥]')
  text = text.replace(/\b(?:sk|pk|rk|ghp|gho|ghu|ghs|ghr|github_pat|xox[baprs]|AKIA|ASIA|AIza)[A-Za-z0-9_\-]{10,}\b/g, '[已脱敏的令牌]')
  text = text.replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{10,}\b/gi, '$1 [已脱敏]')
  text = text.replace(/(https?:\/\/)([^:@/\s]+):([^@/\s]+)@/gi, '$1[已脱敏]@')
  text = text.replace(
    /(\b[A-Za-z0-9_]*(?:TOKEN|SECRET|PASSWORD|PASSWD|API_KEY|APIKEY|ACCESS_KEY|PRIVATE_KEY|AUTH_KEY)[A-Za-z0-9_]*\s*[:=]\s*)(["']?)([^\s"',;]{6,})\2/gi,
    (match, prefix, quote, value) => {
      if (/^(?:process\.env|\$\{|\$|<|your[_-]?|example|changeme|placeholder|\*{3}|\[已脱敏)/i.test(value)) return match
      return `${prefix}${quote}[已脱敏]${quote}`
    },
  )
  return text
}

export function looksBinary(buffer) {
  if (!buffer || buffer.length === 0) return false
  let control = 0
  const sample = Math.min(buffer.length, 8192)
  for (let i = 0; i < sample; i += 1) {
    const byte = buffer[i]
    if (byte === 0) return true
    if (byte < 9 || (byte > 13 && byte < 32)) control += 1
  }
  return control / sample > 0.08
}

export function parseFrontmatter(text) {
  const raw = String(text ?? '')
  if (!raw.startsWith('---\n') && !raw.startsWith('---\r\n')) return { data: {}, body: raw }
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/)
  if (!match) return { data: {}, body: raw }
  const data = {}
  for (const line of match[1].split(/\r?\n/)) {
    const item = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/)
    if (!item) continue
    let value = item[2].trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    data[item[1]] = value
  }
  return { data, body: raw.slice(match[0].length) }
}

function extractCommands(text) {
  const commands = []
  const fence = /```[^\n]*\n([\s\S]*?)```/g
  let match
  while ((match = fence.exec(text)) && commands.length < 16) {
    for (const rawLine of match[1].split(/\r?\n/)) {
      const line = rawLine.trim().replace(/^\$\s+/, '').replace(/\s+#.*$/, '')
      if (!line || line.length > 180 || line.startsWith('#')) continue
      if (/^(?:npm|pnpm|yarn|bun|bunx|npx|node|deno|python3?|pip3?|pipx|uv|poetry|pytest|cargo|rustc|go|gofmt|make|cmake|swift|swiftc|xcodebuild|docker|docker-compose|kubectl|git|curl|wget|brew|apt|apt-get|bash|sh|zsh|ruby|bundle|gem|php|composer|dotnet|java|mvn|gradle|flutter|dart)\b/.test(line)) {
        commands.push(truncate(oneLine(line, 160), 160))
      }
    }
  }
  return uniqueStrings(commands, 10)
}

function extractSectionLines(text, headingPattern) {
  const lines = String(text ?? '').split(/\r?\n/)
  const out = []
  let active = false
  for (const raw of lines) {
    const line = raw.trim()
    if (/^#{1,6}\s+/.test(line)) {
      active = headingPattern.test(line.replace(/^#{1,6}\s+/, ''))
      continue
    }
    if (!active) continue
    const item = line.match(/^(?:[-*+]|\d+[.)])\s+(.+)$/)
    if (item) out.push(oneLine(item[1].replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[`*_~]/g, ''), 160))
  }
  return uniqueStrings(out, 10)
}

function firstParagraph(text) {
  const lines = String(text ?? '').split(/\r?\n/)
  const collected = []
  let inCode = false
  for (const raw of lines) {
    const line = raw.trim()
    if (line.startsWith('```')) {
      inCode = !inCode
      if (collected.length) break
      continue
    }
    if (inCode) continue
    if (!line) {
      if (collected.length) break
      continue
    }
    if (/^(#|>|!\[|\[!|[-*+]|\d+[.)]|---+$|<!--)/.test(line)) {
      if (collected.length) break
      continue
    }
    collected.push(line)
  }
  return oneLine(collected.join(' ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[`*_~]/g, ''), 240)
}

/** Deterministic metadata used by local rules and AI prompts. */
export function analyzeTextFile(name, relPath, redactedText) {
  const kind = classifyFile(name, relPath)
  const lower = String(name || '').toLowerCase()
  const frontmatter = kind === 'skill' ? parseFrontmatter(redactedText) : { data: {}, body: redactedText }
  const body = frontmatter.body
  let title = ''
  let description = ''
  let projectName = ''
  let headings = []
  let commands = []
  let steps = []
  let pitfalls = []

  const h1 = body.match(/^#\s+(.+?)\s*#*\s*$/m)
  if (h1) title = oneLine(h1[1].replace(/[`*_~]/g, ''), 120)

  if (kind === 'manifest' && lower === 'package.json') {
    try {
      const parsed = JSON.parse(redactedText)
      projectName = typeof parsed.name === 'string' ? oneLine(parsed.name, 80) : ''
      description = typeof parsed.description === 'string' ? oneLine(parsed.description, 240) : ''
      if (parsed.scripts && typeof parsed.scripts === 'object') {
        commands = Object.entries(parsed.scripts)
          .filter(([key, value]) => typeof key === 'string' && typeof value === 'string')
          .slice(0, 12)
          .map(([key]) => {
            const runner = redactedText.includes('"pnpm"') || /pnpm[\w.-]*\.lock/.test(relPath) ? 'pnpm' : 'npm run'
            return `${runner} ${key}`
          })
      }
    } catch {
      description = firstParagraph(redactedText)
    }
  } else if (kind === 'manifest' && lower === 'pyproject.toml') {
    const name = redactedText.match(/^\s*name\s*=\s*["']([^"']+)["']/m)
    const desc = redactedText.match(/^\s*description\s*=\s*["']([^"']+)["']/m)
    projectName = name ? oneLine(name[1], 80) : ''
    description = desc ? oneLine(desc[1], 240) : ''
    commands = uniqueStrings([...(redactedText.includes('poetry') ? ['poetry install'] : []), ...(redactedText.includes('pytest') ? ['pytest'] : []), ...(redactedText.includes('ruff') ? ['ruff check .'] : [])], 8)
  } else if (kind === 'manifest' && lower === 'cargo.toml') {
    const name = redactedText.match(/^\s*name\s*=\s*["']([^"']+)["']/m)
    const desc = redactedText.match(/^\s*description\s*=\s*["']([^"']+)["']/m)
    projectName = name ? oneLine(name[1], 80) : ''
    description = desc ? oneLine(desc[1], 240) : ''
    commands = ['cargo test', 'cargo build']
  } else if (kind === 'manifest' && lower === 'go.mod') {
    const mod = redactedText.match(/^\s*module\s+(\S+)/m)
    projectName = mod ? oneLine(mod[1], 80) : ''
    commands = ['go test ./...', 'go build ./...']
  } else {
    description = firstParagraph(body)
  }

  if (kind === 'skill') {
    if (frontmatter.data.name) projectName = oneLine(frontmatter.data.name, 80)
    if (frontmatter.data.description) description = oneLine(frontmatter.data.description, 300)
    const stepHeading = /(步骤|流程|使用|用法|上手|usage|workflow|quick\s*start|getting\s*started|how\s+to|安装|运行|开发)/i
    const pitfallHeading = /(注意|陷阱|边界|约束|限制|pitfall|caveat|gotcha|guard|warning)/i
    steps = extractSectionLines(body, stepHeading)
    pitfalls = extractSectionLines(body, pitfallHeading)
    if (steps.length < 2) steps = extractSectionLines(body, /.*/)
  }

  if (['doc', 'skill', 'config', 'text'].includes(kind)) {
    headings = uniqueStrings(Array.from(body.matchAll(/^#{1,4}\s+(.+?)\s*#*\s*$/gm)).map(match => oneLine(match[1].replace(/[`*_~]/g, ''), 100)), 10)
  }
  if ((kind === 'doc' || kind === 'skill') && commands.length === 0) commands = extractCommands(body)
  if (!title) title = oneLine(projectName || path.basename(name, path.extname(name)) || name, 120)
  if (kind === 'doc' && !headings.length) headings = []

  return {
    kind,
    title: title || name,
    description: truncate(description, 320),
    projectName: truncate(projectName, 100),
    headings,
    commands: uniqueStrings(commands, 10),
    steps: steps.slice(0, 8),
    pitfalls: pitfalls.slice(0, 4),
    skillName: kind === 'skill' ? truncate(frontmatter.data.name || title || name, 80) : '',
    skillDescription: kind === 'skill' ? truncate(frontmatter.data.description || description || '', 320) : '',
  }
}

/** Keep a deterministic, readable excerpt instead of storing the whole file. */
export function buildExcerpt(redactedText, limit = MAX_EXCERPT_CHARS) {
  const max = Math.max(200, Math.min(MAX_EXCERPT_CHARS * 4, Number(limit) || MAX_EXCERPT_CHARS))
  let text = String(redactedText ?? '').replace(/\r\n/g, '\n').replace(/\u0000/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
  if (text.length <= max) return text
  const clipped = text.slice(0, max)
  const lastBreak = Math.max(clipped.lastIndexOf('\n\n'), clipped.lastIndexOf('\n'))
  return `${(lastBreak > max * 0.6 ? clipped.slice(0, lastBreak) : clipped).trimEnd()}\n…`
}

export function splitSourcePath(pathname) {
  const normalized = String(pathname || '').replaceAll('\\', '/')
  const parts = normalized.split('/')
  return { base: parts[parts.length - 1] || normalized, dir: parts.slice(0, -1).join('/') }
}

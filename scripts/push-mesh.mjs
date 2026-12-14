#!/usr/bin/env node
/**
 * Push a mesh into Mesh→Points inbox and open the preview.
 *
 * Usage:
 *   node scripts/push-mesh.mjs /absolute/path/to/model.glb
 *   npm run push -- /absolute/path/to/model.fbx
 */
import { copyFileSync, mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { basename, extname, resolve, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = resolve(__dirname, '..')
const inboxDir = join(root, 'public', 'inbox')
const PORT = Number(process.env.FBX_POINTS_PORT || 5174)
const HOST = process.env.FBX_POINTS_HOST || '127.0.0.1'

const src = process.argv[2]
if (!src) {
  console.error('Usage: node scripts/push-mesh.mjs <path-to-fbx|glb|gltf>')
  process.exit(1)
}

const abs = resolve(src)
if (!existsSync(abs)) {
  console.error(`File not found: ${abs}`)
  process.exit(1)
}

const ext = extname(abs).toLowerCase()
if (!['.fbx', '.glb', '.gltf'].includes(ext)) {
  console.error(`Unsupported extension: ${ext} (need .fbx / .glb / .gltf)`)
  process.exit(1)
}

mkdirSync(inboxDir, { recursive: true })

const name = basename(abs)
const dest = join(inboxDir, name)
copyFileSync(abs, dest)

const ts = Date.now()
const latest = { file: name, name, ts }
writeFileSync(join(inboxDir, 'latest.json'), JSON.stringify(latest, null, 2) + '\n')

const url = `http://${HOST}:${PORT}/?mesh=/inbox/${encodeURIComponent(name)}&t=${ts}`
console.log(`Copied → ${dest}`)
console.log(`Inbox  → ${join(inboxDir, 'latest.json')}`)
console.log(`Open   → ${url}`)

const openBrowser = process.env.FBX_POINTS_NO_OPEN !== '1'
if (openBrowser) {
  const opener =
    process.platform === 'darwin'
      ? 'open'
      : process.platform === 'win32'
        ? 'start'
        : 'xdg-open'
  spawn(opener, [url], { detached: true, stdio: 'ignore' }).unref()
}

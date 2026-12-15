#!/usr/bin/env node
/** Remove local agent inbox artifacts from dist (must not ship to Netlify). */
import { rmSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const inbox = join(root, 'dist', 'inbox')
if (existsSync(inbox)) {
  rmSync(inbox, { recursive: true, force: true })
}
mkdirSync(inbox, { recursive: true })
writeFileSync(join(inbox, '.gitkeep'), '')
console.log('Cleaned dist/inbox')

#!/usr/bin/env node
/** Write default scene.json for a library item (relative model path). */
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'

const title = process.argv[2]
const out = process.argv[3]
if (!title || !out) {
  console.error('Usage: node scripts/make-default-scene.mjs "Title" path/to/scenes/default.json')
  process.exit(1)
}

const scene = {
  version: 1,
  title,
  model: '../models/model.glb',
  params: {
    count: 100000,
    jitter: 0.02,
    seed: 1,
    shape: 'square',
    sizeX: 3,
    sizeY: 3,
    brightness: 1,
    streaks: true,
    streakOccluded: false,
    streakThreshold: 0.6,
    streakOpacity: 0.05,
    streakWidth: 1,
    upAxis: 'y',
    backfaceCull: true,
    occludedOpacity: 0,
    debugMesh: false,
  },
  camera: {
    position: [2.4, 1.6, 2.8],
    target: [0, 0, 0],
  },
}

mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, `${JSON.stringify(scene, null, 2)}\n`)
console.log('Wrote', out)

/**
 * GET  /.netlify/functions/viewer-defaults → { revision, updatedAt, params } | 404
 * POST /.netlify/functions/viewer-defaults  body: { password, params }
 *   → writes Netlify Blob (shared across devices)
 */
import { getStore } from '@netlify/blobs'

const STORE = 'viewer-defaults'
const KEY = 'display'
const PASSWORD = process.env.VIEWER_DEFAULTS_PASSWORD || '1234'

const PARAM_KEYS = [
  'count',
  'jitter',
  'seed',
  'shape',
  'sizeX',
  'sizeY',
  'brightness',
  'streaks',
  'streakOccluded',
  'streakThreshold',
  'streakDivisor',
  'streakOpacity',
  'streakWidth',
  'streakDirection',
  'streakRandom',
  'upAxis',
  'backfaceCull',
  'occludedOpacity',
  'debugMesh',
]

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  })
}

function sanitizeParams(raw) {
  if (!raw || typeof raw !== 'object') return null
  const out = {}
  for (const key of PARAM_KEYS) {
    if (!(key in raw)) {
      // Backward-compatible default for newly added keys.
      if (key === 'streakDirection' || key === 'streakRandom') {
        out[key] = 0
        continue
      }
      if (key === 'streakDivisor') {
        out[key] = 1
        continue
      }
      return null
    }
    out[key] = raw[key]
  }
  if (out.shape !== 'circle' && out.shape !== 'square') return null
  if (out.upAxis !== 'y' && out.upAxis !== 'z') return null
  let dir = Number(out.streakDirection)
  if (!Number.isFinite(dir)) return null
  dir = ((dir % 360) + 360) % 360
  out.streakDirection = dir
  let rnd = Number(out.streakRandom)
  if (!Number.isFinite(rnd)) return null
  out.streakRandom = Math.min(360, Math.max(0, rnd))
  const div = Math.round(Number(out.streakDivisor))
  out.streakDivisor = div === 2 || div === 3 || div === 4 ? div : 1
  return out
}

export default async (req) => {
  const store = getStore({ name: STORE, consistency: 'strong' })

  if (req.method === 'GET') {
    const raw = await store.get(KEY, { type: 'json', consistency: 'strong' })
    if (!raw || !raw.params) return json(404, { error: 'no defaults yet' })
    return json(200, {
      revision: Number(raw.revision) || 1,
      updatedAt: raw.updatedAt || null,
      params: raw.params,
    })
  }

  if (req.method === 'POST') {
    let body
    try {
      body = await req.json()
    } catch {
      return json(400, { error: 'invalid json' })
    }
    if (body?.password !== PASSWORD) {
      return json(401, { error: 'wrong password' })
    }
    const params = sanitizeParams(body.params)
    if (!params) return json(400, { error: 'invalid params' })

    const prev = (await store.get(KEY, { type: 'json', consistency: 'strong' })) || {}
    const revision = (Number(prev.revision) || 0) + 1
    const payload = {
      revision,
      updatedAt: new Date().toISOString(),
      params,
    }
    await store.setJSON(KEY, payload)
    return json(200, payload)
  }

  return json(405, { error: 'method not allowed' })
}

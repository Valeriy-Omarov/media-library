import { DEFAULT_SCENE_PARAMS, type SceneParams } from './scene'

export type ViewerDefaultsPayload = {
  revision: number
  updatedAt: string | null
  params: SceneParams
}

const API = '/api/viewer-defaults'

/** In-memory active defaults (server or built-in). */
let activeDefaults: SceneParams = { ...DEFAULT_SCENE_PARAMS }
let activeRevision = 0

export function getActiveDisplayDefaults(): SceneParams {
  return { ...activeDefaults }
}

export function setActiveDisplayDefaults(params: SceneParams, revision = activeRevision): void {
  activeDefaults = { ...DEFAULT_SCENE_PARAMS, ...params }
  activeRevision = revision
}

export function getActiveRevision(): number {
  return activeRevision
}

export function snapshotParamsFrom(state: SceneParams): SceneParams {
  return {
    count: state.count,
    jitter: state.jitter,
    seed: state.seed,
    shape: state.shape,
    sizeX: state.sizeX,
    sizeY: state.sizeY,
    brightness: state.brightness,
    streaks: state.streaks,
    streakOccluded: state.streakOccluded,
    streakThreshold: state.streakThreshold,
    streakDivisor: state.streakDivisor,
    streakOpacity: state.streakOpacity,
    streakWidth: state.streakWidth,
    streakDirection: state.streakDirection,
    streakRandom: state.streakRandom,
    upAxis: state.upAxis,
    backfaceCull: state.backfaceCull,
    occludedOpacity: state.occludedOpacity,
    debugMesh: state.debugMesh,
  }
}

/** Load shared defaults from Netlify. Falls back to built-in on miss/error. */
export async function hydrateDisplayDefaultsFromServer(): Promise<'server' | 'builtin'> {
  try {
    const res = await fetch(API, { cache: 'no-store' })
    if (res.status === 404) {
      setActiveDisplayDefaults(DEFAULT_SCENE_PARAMS, 0)
      return 'builtin'
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = (await res.json()) as ViewerDefaultsPayload
    if (!data?.params) throw new Error('empty params')
    setActiveDisplayDefaults(data.params, Number(data.revision) || 1)
    return 'server'
  } catch {
    setActiveDisplayDefaults(DEFAULT_SCENE_PARAMS, 0)
    return 'builtin'
  }
}

export async function saveDisplayDefaultsToServer(
  params: SceneParams,
  password: string,
): Promise<ViewerDefaultsPayload> {
  const res = await fetch(API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password, params }),
  })
  const data = (await res.json().catch(() => ({}))) as ViewerDefaultsPayload & { error?: string }
  if (!res.ok) {
    throw new Error(data.error || `HTTP ${res.status}`)
  }
  setActiveDisplayDefaults(data.params, Number(data.revision) || activeRevision + 1)
  return data
}

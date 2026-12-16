import type { PointShape } from '../shaders/points'

export type UpAxis = 'y' | 'z'

/** Global Mesh → Points display settings (viewer runtime, not scene JSON). */
export type SceneParams = {
  count: number
  jitter: number
  seed: number
  shape: PointShape
  sizeX: number
  sizeY: number
  brightness: number
  streaks: boolean
  /** When false, streaks ignore mesh depth / occluded opacity. */
  streakOccluded: boolean
  streakThreshold: number
  /** Keep 1/N of threshold-passing streaks: 1 | 2 | 3 | 4. */
  streakDivisor: 1 | 2 | 3 | 4
  streakOpacity: number
  streakWidth: number
  /** Degrees: 0 = up, 90 = right, 180 = down, 270 = left. */
  streakDirection: number
  /** Degrees of random spread around direction: 0 = parallel, 360 = fully random. */
  streakRandom: number
  upAxis: UpAxis
  backfaceCull: boolean
  occludedOpacity: number
  debugMesh: boolean
}

export type SceneCamera = {
  position: [number, number, number]
  target: [number, number, number]
}

/**
 * Library scene file.
 * - version 2: title, model, camera — no display params
 * - version 1: may still include deprecated `params` (ignored by the viewer)
 */
export type SceneFile = {
  version: 1 | 2
  title?: string
  /** Absolute site path or relative URL to .glb/.fbx/.gltf */
  model: string
  /** @deprecated Display settings are global; ignored on load. */
  params?: SceneParams
  camera?: SceneCamera
}

export const DEFAULT_SCENE_PARAMS: SceneParams = {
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
  streakDivisor: 1,
  streakOpacity: 0.05,
  streakWidth: 1,
  streakDirection: 0,
  streakRandom: 0,
  upAxis: 'y',
  backfaceCull: true,
  occludedOpacity: 0,
  debugMesh: false,
}

export function resolveSceneUrl(sceneUrl: string, modelPath: string): string {
  if (modelPath.startsWith('http') || modelPath.startsWith('/')) return modelPath
  const pathBase = sceneUrl.replace(/\/[^/]*$/, '/')
  const base = pathBase.startsWith('http')
    ? pathBase
    : `${typeof window !== 'undefined' ? window.location.origin : 'http://local'}${pathBase}`
  return new URL(modelPath, base).pathname
}

/** Strip query/hash; path only. */
function modelPathOnly(modelUrl: string): string {
  return modelUrl.split('?')[0]?.split('#')[0] || modelUrl
}

/**
 * Sibling display GLB: `model.glb` → `model.display.glb`.
 * Returns null if the URL is not a .glb or already a display file.
 */
export function siblingDisplayModelUrl(modelUrl: string): string | null {
  const path = modelPathOnly(modelUrl)
  if (!/\.glb$/i.test(path) || /\.display\.glb$/i.test(path)) return null
  return path.replace(/\.glb$/i, '.display.glb')
}

/** Original Tripo GLB next to a display file (or the URL itself). */
export function siblingOriginalModelUrl(modelUrl: string): string {
  const path = modelPathOnly(modelUrl)
  if (/\.display\.glb$/i.test(path)) return path.replace(/\.display\.glb$/i, '.glb')
  return path
}

export async function urlExists(url: string): Promise<boolean> {
  try {
    const head = await fetch(url, { method: 'HEAD', cache: 'no-store' })
    if (head.ok) return true
    // Some static hosts disallow HEAD — fall back to ranged GET.
    if (head.status === 405 || head.status === 501) {
      const get = await fetch(url, {
        method: 'GET',
        headers: { Range: 'bytes=0-0' },
        cache: 'no-store',
      })
      return get.ok || get.status === 206
    }
    return false
  } catch {
    return false
  }
}

export async function fetchScene(url: string): Promise<SceneFile> {
  const res = await fetch(url, { cache: 'no-store' })
  if (!res.ok) throw new Error(`Scene ${res.status}: ${url}`)
  const data = (await res.json()) as Partial<SceneFile>
  if (!data || (data.version !== 1 && data.version !== 2) || typeof data.model !== 'string' || !data.model) {
    throw new Error('Invalid scene JSON (need version 1|2 and model)')
  }
  return data as SceneFile
}

export function downloadSceneJson(scene: SceneFile, filename: string): void {
  const blob = new Blob([`${JSON.stringify(scene, null, 2)}\n`], {
    type: 'application/json',
  })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  a.click()
  URL.revokeObjectURL(a.href)
}

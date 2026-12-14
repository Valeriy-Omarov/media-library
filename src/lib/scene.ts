import type { PointShape } from '../shaders/points'

export type UpAxis = 'y' | 'z'

/** Serializable Mesh → Points scene for the Netlify library. */
export type SceneParams = {
  count: number
  jitter: number
  seed: number
  shape: PointShape
  sizeX: number
  sizeY: number
  brightness: number
  streaks: boolean
  streakThreshold: number
  streakOpacity: number
  streakWidth: number
  upAxis: UpAxis
  backfaceCull: boolean
  occludedOpacity: number
  debugMesh: boolean
}

export type SceneCamera = {
  position: [number, number, number]
  target: [number, number, number]
}

export type SceneFile = {
  version: 1
  title?: string
  /** Absolute site path or relative URL to .glb/.fbx/.gltf */
  model: string
  params: SceneParams
  camera?: SceneCamera
}

export const DEFAULT_SCENE_PARAMS: SceneParams = {
  count: 50000,
  jitter: 0.02,
  seed: 1,
  shape: 'circle',
  sizeX: 4,
  sizeY: 4,
  brightness: 1.5,
  streaks: true,
  streakThreshold: 0.6,
  streakOpacity: 0.1,
  streakWidth: 2,
  upAxis: 'y',
  backfaceCull: true,
  occludedOpacity: 0.3,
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

export async function fetchScene(url: string): Promise<SceneFile> {
  const res = await fetch(url, { cache: 'no-store' })
  if (!res.ok) throw new Error(`Scene ${res.status}: ${url}`)
  const data = (await res.json()) as SceneFile
  if (!data || data.version !== 1 || !data.model || !data.params) {
    throw new Error('Invalid scene JSON (need version, model, params)')
  }
  return data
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

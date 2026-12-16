import './style.css'
import {
  AmbientLight,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  GreaterDepth,
  Group,
  HemisphereLight,
  LessEqualDepth,
  MathUtils,
  Mesh,
  Object3D,
  PerspectiveCamera,
  Points,
  Scene,
  Texture,
  WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { FIT_TARGET_SIZE, prepareScene, samplePointCloud, type PreparedScene } from './lib/sampling'
import { exportJson, exportNpy, exportPly, type PointCloud } from './lib/export'
import {
  createPointsMaterial,
  setBackfaceCull,
  setPointBrightness,
  setPointOpacity,
  setPointShape,
  type PointShape,
} from './shaders/points'
import {
  createStreakGeometry,
  createStreakMaterial,
  createStreakMesh,
  setStreakBackfaceCull,
  setStreakBrightness,
  setStreakDirection,
  setStreakDivisor,
  setStreakOpacity,
  setStreakRandom,
  setStreakResolution,
  setStreakThreshold,
  setStreakWidth,
} from './shaders/streaks'
import { applyTexturesToObject, loadTextureFiles } from './lib/textures'
import { waitForObjectTextures } from './lib/waitTextures'
import { buildDepthProxy, disposeDepthProxy } from './lib/depthProxy'
import { buildMeshPreview, disposeMeshPreview } from './lib/meshPreview'
import {
  downloadSceneJson,
  fetchScene,
  resolveSceneUrl,
  siblingDisplayModelUrl,
  siblingOriginalModelUrl,
  urlExists,
  type SceneFile,
  type UpAxis,
} from './lib/scene'

type TextureVariant = 'display' | 'original'
import {
  getActiveDisplayDefaults,
  hydrateDisplayDefaultsFromServer,
  saveDisplayDefaultsToServer,
  snapshotParamsFrom,
} from './lib/viewerDefaultsApi'

export type { UpAxis }

type State = {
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
  streakDivisor: 1 | 2 | 3 | 4
  streakOpacity: number
  streakWidth: number
  streakDirection: number
  streakRandom: number
  upAxis: UpAxis
  backfaceCull: boolean
  /** Opacity of points hidden behind the mesh. 0 = fully occluded, 1 = show through. */
  occludedOpacity: number
  /** Show original textured mesh; hide points. */
  debugMesh: boolean
  /** Prefer baked display GLB when available (library sibling `*.display.glb`). */
  textureVariant: TextureVariant
  prepared: PreparedScene | null
  cloud: PointCloud | null
  sourceName: string
  loadedRoot: Object3D | null
  textures: Texture[]
  textureNames: string[]
}

const state: State = {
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
  // FBXLoader usually already converts file up-axis → Three Y-up.
  // Extra Z-up correction double-rotates many files; keep Y as default.
  upAxis: 'y',
  backfaceCull: true,
  occludedOpacity: 0,
  debugMesh: false,
  textureVariant: 'display',
  prepared: null,
  cloud: null,
  sourceName: '',
  loadedRoot: null,
  textures: [],
  textureNames: [],
}

const viewport = document.querySelector<HTMLElement>('#viewport')!
const viewportStage = document.querySelector<HTMLElement>('#viewport-stage') ?? viewport
const sceneLoaderEl = document.querySelector<HTMLElement>('#scene-loader')!
const dropzone = document.querySelector<HTMLLabelElement>('#dropzone')!
const fileInput = document.querySelector<HTMLInputElement>('#file-input')!
const textureDropzone = document.querySelector<HTMLLabelElement>('#texture-dropzone')!
const textureInput = document.querySelector<HTMLInputElement>('#texture-input')!
const textureHint = document.querySelector<HTMLElement>('#texture-hint')!
const metaEl = document.querySelector<HTMLElement>('#meta')!
const regenerateBtn = document.querySelector<HTMLButtonElement>('#regenerate')!
const exportPlyBtn = document.querySelector<HTMLButtonElement>('#export-ply')!
const exportJsonBtn = document.querySelector<HTMLButtonElement>('#export-json')!
const exportNpyBtn = document.querySelector<HTMLButtonElement>('#export-npy')!
const exportSceneBtn = document.querySelector<HTMLButtonElement>('#export-scene')!

const countInput = document.querySelector<HTMLInputElement>('#count')!
const jitterInput = document.querySelector<HTMLInputElement>('#jitter')!
const seedInput = document.querySelector<HTMLInputElement>('#seed')!
const sizeXInput = document.querySelector<HTMLInputElement>('#size-x')!
const sizeYInput = document.querySelector<HTMLInputElement>('#size-y')!
const jitterValue = document.querySelector<HTMLInputElement>('#jitter-value')!
const seedValue = document.querySelector<HTMLInputElement>('#seed-value')!
const sizeXValue = document.querySelector<HTMLInputElement>('#size-x-value')!
const sizeYValue = document.querySelector<HTMLInputElement>('#size-y-value')!
const brightnessInput = document.querySelector<HTMLInputElement>('#brightness')!
const brightnessValue = document.querySelector<HTMLInputElement>('#brightness-value')!
const streaksGroup = document.querySelector<HTMLElement>('#streaks')!
const streakOccludedGroup = document.querySelector<HTMLElement>('#streak-occluded')!
const streakDivisorGroup = document.querySelector<HTMLElement>('#streak-divisor')!
const streakThresholdInput = document.querySelector<HTMLInputElement>('#streak-threshold')!
const streakThresholdValue = document.querySelector<HTMLInputElement>('#streak-threshold-value')!
const streakOpacityInput = document.querySelector<HTMLInputElement>('#streak-opacity')!
const streakOpacityValue = document.querySelector<HTMLInputElement>('#streak-opacity-value')!
const streakWidthInput = document.querySelector<HTMLInputElement>('#streak-width')!
const streakWidthValue = document.querySelector<HTMLInputElement>('#streak-width-value')!
const streakDirectionInput = document.querySelector<HTMLInputElement>('#streak-direction')!
const streakDirectionValue = document.querySelector<HTMLInputElement>('#streak-direction-value')!
const streakRandomInput = document.querySelector<HTMLInputElement>('#streak-random')!
const streakRandomValue = document.querySelector<HTMLInputElement>('#streak-random-value')!
const makeDefaultBtn = document.querySelector<HTMLButtonElement>('#make-default')!
const makeDefaultStatus = document.querySelector<HTMLElement>('#make-default-status')!
const shapeGroup = document.querySelector<HTMLElement>('#shape')!
const upAxisGroup = document.querySelector<HTMLElement>('#up-axis')!
const textureVariantGroup = document.querySelector<HTMLElement>('#texture-variant')!
const backfaceCullGroup = document.querySelector<HTMLElement>('#backface-cull')!
const debugMeshGroup = document.querySelector<HTMLElement>('#debug-mesh')!
const occludedOpacityInput = document.querySelector<HTMLInputElement>('#occluded-opacity')!
const occludedOpacityValue = document.querySelector<HTMLInputElement>('#occluded-opacity-value')!

const scene = new Scene()
scene.background = new Color('#0c0e11')

const camera = new PerspectiveCamera(50, 1, 0.01, 100)
camera.position.set(2.4, 1.6, 2.8)

const renderer = new WebGLRenderer({ antialias: true, alpha: false })
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
viewportStage.appendChild(renderer.domElement)

const controls = new OrbitControls(camera, renderer.domElement)
controls.enableDamping = true
controls.target.set(0, 0, 0)

scene.add(new AmbientLight(0xffffff, 0.45))
scene.add(new HemisphereLight(0xddeeff, 0x1a1510, 0.55))
const key = new DirectionalLight(0xffe2c4, 0.95)
key.position.set(3, 5, 2)
scene.add(key)

const pointsMaterialFront = createPointsMaterial()
pointsMaterialFront.depthFunc = LessEqualDepth

const pointsMaterialBack = createPointsMaterial()
pointsMaterialBack.depthFunc = GreaterDepth

const streakMaterialFront = createStreakMaterial()
streakMaterialFront.depthFunc = LessEqualDepth

const streakMaterialBack = createStreakMaterial()
streakMaterialBack.depthFunc = GreaterDepth

let pointsFront: Points | null = null
let pointsBack: Points | null = null
let streaksFront: Mesh | null = null
let streaksBack: Mesh | null = null
let sharedPointsGeometry: BufferGeometry | null = null
let streakGeometry: BufferGeometry | null = null
let depthProxy: Group | null = null
let meshPreview: Group | null = null

const fbxLoader = new FBXLoader()
const gltfLoader = new GLTFLoader()

function isMeshFile(name: string): boolean {
  return /\.(fbx|glb|gltf)$/i.test(name)
}

function meshBaseName(name: string): string {
  return name.replace(/\.(fbx|glb|gltf)$/i, '') || 'points'
}

function meshFormatFromName(name: string): 'fbx' | 'glb' | 'gltf' | null {
  const lower = name.toLowerCase().split('?')[0] || ''
  if (lower.endsWith('.fbx')) return 'fbx'
  if (lower.endsWith('.glb')) return 'glb'
  if (lower.endsWith('.gltf')) return 'gltf'
  // Magic / fallback: GLB binary often arrives with a display title — sniff header.
  return null
}

async function parseMeshBuffer(buffer: ArrayBuffer, name: string): Promise<Object3D> {
  let kind = meshFormatFromName(name)
  if (!kind && buffer.byteLength >= 4) {
    const mag = String.fromCharCode(...new Uint8Array(buffer.slice(0, 4)))
    if (mag === 'glTF') kind = 'glb'
  }

  if (kind === 'fbx') {
    return fbxLoader.parse(buffer, '')
  }

  if (kind === 'glb' || kind === 'gltf') {
    const gltf = await gltfLoader.parseAsync(buffer, '')
    return gltf.scene
  }

  throw new Error(`Unsupported format: ${name}`)
}

async function parseMeshFile(file: File): Promise<Object3D> {
  return parseMeshBuffer(await file.arrayBuffer(), file.name)
}

function syncStreakResolution(): void {
  const w = renderer.domElement.width
  const h = renderer.domElement.height
  setStreakResolution(streakMaterialFront, w, h)
  setStreakResolution(streakMaterialBack, w, h)
}

function resize(): void {
  const { clientWidth: w, clientHeight: h } = viewportStage
  camera.aspect = w / Math.max(h, 1)
  camera.updateProjectionMatrix()
  renderer.setSize(w, h, false)
  syncStreakResolution()
}

function setExportEnabled(on: boolean): void {
  regenerateBtn.disabled = !on
  exportPlyBtn.disabled = !on
  exportJsonBtn.disabled = !on
  exportNpyBtn.disabled = !on
  exportSceneBtn.disabled = !on
}

/** Display settings are global (server/built-in active defaults), never from scene JSON. */
function applyGlobalDisplayDefaults(): void {
  const p = getActiveDisplayDefaults()
  state.count = p.count
  state.jitter = p.jitter
  state.seed = p.seed
  state.shape = p.shape
  state.sizeX = p.sizeX
  state.sizeY = p.sizeY
  state.brightness = p.brightness
  state.streaks = p.streaks
  state.streakOccluded = p.streakOccluded
  state.streakThreshold = p.streakThreshold
  state.streakDivisor =
    p.streakDivisor === 2 || p.streakDivisor === 3 || p.streakDivisor === 4
      ? p.streakDivisor
      : 1
  state.streakOpacity = p.streakOpacity
  state.streakWidth = p.streakWidth
  state.streakDirection = p.streakDirection
  state.streakRandom = p.streakRandom
  state.upAxis = p.upAxis
  state.backfaceCull = p.backfaceCull
  state.occludedOpacity = p.occludedOpacity
  state.debugMesh = p.debugMesh
}

function syncControlsFromState(): void {
  countInput.value = String(state.count)
  jitterInput.value = String(state.jitter)
  jitterValue.value = state.jitter.toFixed(3)
  seedInput.value = String(state.seed)
  seedValue.value = String(state.seed)
  sizeXInput.value = String(state.sizeX)
  sizeXValue.value = String(state.sizeX)
  sizeYInput.value = String(state.sizeY)
  sizeYValue.value = String(state.sizeY)
  brightnessInput.value = String(state.brightness)
  brightnessValue.value = state.brightness.toFixed(2)
  streakThresholdInput.value = String(state.streakThreshold)
  streakThresholdValue.value = state.streakThreshold.toFixed(2)
  streakOpacityInput.value = String(state.streakOpacity)
  streakOpacityValue.value = state.streakOpacity.toFixed(2)
  streakWidthInput.value = String(state.streakWidth)
  streakWidthValue.value = String(state.streakWidth)
  streakDirectionInput.value = String(state.streakDirection)
  streakDirectionValue.value = String(Math.round(state.streakDirection))
  streakRandomInput.value = String(state.streakRandom)
  streakRandomValue.value = String(Math.round(state.streakRandom))
  occludedOpacityInput.value = String(state.occludedOpacity)
  occludedOpacityValue.value = state.occludedOpacity.toFixed(2)
  syncShapeButtons()
  syncUpAxisButtons()
  syncBackfaceCullButtons()
  syncDebugMeshButtons()
  syncTextureVariantButtons()
  syncStreaksButtons()
  syncStreakOccludedButtons()
  syncStreakDivisorButtons()
}

/** Library scene export (version 2): model + camera, no display params. */
function buildSceneFile(title?: string): SceneFile {
  return {
    version: 2,
    title: title || state.sourceName || 'Untitled scene',
    model: state.sourceName.startsWith('/')
      ? state.sourceName
      : state.sourceName,
    camera: {
      position: [camera.position.x, camera.position.y, camera.position.z],
      target: [controls.target.x, controls.target.y, controls.target.z],
    },
  }
}

/** Scene JSON `model` URL (always the Tripo original when from library). */
let activeSceneOriginalModelUrl = ''
/** True when sibling `*.display.glb` exists for the current scene model. */
let activeSceneDisplayAvailable = false

/** Nested show/hide so scene→mesh loads don't flicker the overlay. */
let sceneLoaderDepth = 0

function setSceneLoader(on: boolean): void {
  sceneLoaderDepth = Math.max(0, sceneLoaderDepth + (on ? 1 : -1))
  sceneLoaderEl.hidden = sceneLoaderDepth === 0
}

function resolveActiveModelUrl(): string {
  if (!activeSceneOriginalModelUrl) return ''
  if (state.textureVariant === 'display' && activeSceneDisplayAvailable) {
    return siblingDisplayModelUrl(activeSceneOriginalModelUrl) || activeSceneOriginalModelUrl
  }
  return siblingOriginalModelUrl(activeSceneOriginalModelUrl)
}

function syncTextureVariantButtons(): void {
  const displayBtn = textureVariantGroup.querySelector<HTMLButtonElement>(
    'button[data-texture="display"]',
  )
  if (displayBtn) {
    displayBtn.disabled = !activeSceneDisplayAvailable
    displayBtn.title = activeSceneDisplayAvailable
      ? 'Baked textures (lift + highlight compress)'
      : 'No model.display.glb next to this model'
  }
  const active =
    state.textureVariant === 'display' && activeSceneDisplayAvailable
      ? 'display'
      : 'original'
  textureVariantGroup.querySelectorAll('button').forEach((btn) => {
    btn.classList.toggle('is-active', btn.getAttribute('data-texture') === active)
  })
}

async function loadSceneFromUrl(sceneUrl: string): Promise<void> {
  metaEl.textContent = `Загрузка сцены…`
  setSceneLoader(true)
  try {
    const absoluteScene = sceneUrl.startsWith('http')
      ? sceneUrl
      : sceneUrl.startsWith('/')
        ? sceneUrl
        : `/${sceneUrl}`
    const sceneFile = await fetchScene(absoluteScene)
    // Ignore deprecated scene.params (v1); display is always global defaults.
    applyGlobalDisplayDefaults()
    syncControlsFromState()
    applyDisplayUniforms()

    const modelUrl = resolveSceneUrl(absoluteScene, sceneFile.model)
    activeSceneOriginalModelUrl = siblingOriginalModelUrl(modelUrl)
    const displayUrl = siblingDisplayModelUrl(activeSceneOriginalModelUrl)
    activeSceneDisplayAvailable = displayUrl ? await urlExists(displayUrl) : false
    if (state.textureVariant === 'display' && !activeSceneDisplayAvailable) {
      state.textureVariant = 'original'
    }
    syncTextureVariantButtons()

    const loadUrl = resolveActiveModelUrl()
    // Parse format from model path — never use scene title (no .glb extension).
    const modelName =
      decodeURIComponent(loadUrl.split('?')[0]?.split('/').pop() || '') || 'model.glb'
    await loadMeshFromUrl(loadUrl, modelName)
    if (!state.prepared) {
      throw new Error(`Модель не загрузилась: ${loadUrl}`)
    }

    if (sceneFile.camera) {
      const [px, py, pz] = sceneFile.camera.position
      const [tx, ty, tz] = sceneFile.camera.target
      camera.position.set(px, py, pz)
      controls.target.set(tx, ty, tz)
      controls.update()
    }
    if (sceneFile.title) state.sourceName = sceneFile.title
    updateMeta(sceneFile.title ? `scene: ${sceneFile.title}` : '')
  } catch (err) {
    console.error(err)
    metaEl.textContent = `Ошибка сцены: ${err instanceof Error ? err.message : String(err)}`
  } finally {
    setSceneLoader(false)
  }
}

function updateMeta(extra = ''): void {
  if (!state.prepared) {
    metaEl.textContent = 'Файл не загружен'
    return
  }
  const texLine = state.textureNames.length
    ? `textures: ${state.textureNames.join(', ')}`
    : 'textures: none (upload below mesh, or use embedded)'
  const lines = [
    `file: ${state.sourceName}`,
    `up axis: ${state.upAxis}-up${state.upAxis === 'z' ? ' → convert to Y' : ''}`,
    `triangles: ${state.prepared.triangles.length}`,
    `fit: longest → ${FIT_TARGET_SIZE} (scale ${state.prepared.fitScale.toFixed(4)})`,
    `points: ${state.cloud?.count ?? 0}`,
    `seed: ${state.seed}  jitter: ${state.jitter.toFixed(3)}`,
    `brightness: ${state.brightness.toFixed(2)}`,
    `occluded opacity: ${state.occludedOpacity.toFixed(2)}`,
    `streaks: ${state.streaks ? `on (thr ${state.streakThreshold.toFixed(2)}, ÷${state.streakDivisor}, dir ${Math.round(state.streakDirection)}°, occluded ${state.streakOccluded ? 'on' : 'off'})` : 'off'}`,
    `debug mesh: ${state.debugMesh ? 'on (points hidden)' : 'off'}`,
    `texture: ${
      state.textureVariant === 'display' && activeSceneDisplayAvailable
        ? 'display'
        : 'original'
    }${activeSceneDisplayAvailable ? '' : ' (no display.glb)'}`,
    texLine,
  ]
  if (extra) lines.push(extra)
  metaEl.textContent = lines.join('\n')
}

function syncShapeButtons(): void {
  shapeGroup.querySelectorAll('button').forEach((btn) => {
    btn.classList.toggle('is-active', btn.getAttribute('data-shape') === state.shape)
  })
}

function syncUpAxisButtons(): void {
  upAxisGroup.querySelectorAll('button').forEach((btn) => {
    btn.classList.toggle('is-active', btn.getAttribute('data-up') === state.upAxis)
  })
}

function syncBackfaceCullButtons(): void {
  const key = state.backfaceCull ? 'on' : 'off'
  backfaceCullGroup.querySelectorAll('button').forEach((btn) => {
    btn.classList.toggle('is-active', btn.getAttribute('data-cull') === key)
  })
}

function syncDebugMeshButtons(): void {
  const key = state.debugMesh ? 'on' : 'off'
  debugMeshGroup.querySelectorAll('button').forEach((btn) => {
    btn.classList.toggle('is-active', btn.getAttribute('data-debug') === key)
  })
}

function syncStreaksButtons(): void {
  const key = state.streaks ? 'on' : 'off'
  streaksGroup.querySelectorAll('button').forEach((btn) => {
    btn.classList.toggle('is-active', btn.getAttribute('data-streaks') === key)
  })
}

function syncStreakOccludedButtons(): void {
  const key = state.streakOccluded ? 'on' : 'off'
  streakOccludedGroup.querySelectorAll('button').forEach((btn) => {
    btn.classList.toggle('is-active', btn.getAttribute('data-streak-occluded') === key)
  })
}

function syncStreakDivisorButtons(): void {
  const key = String(state.streakDivisor)
  streakDivisorGroup.querySelectorAll('button').forEach((btn) => {
    btn.classList.toggle('is-active', btn.getAttribute('data-streak-divisor') === key)
  })
}

function refreshSceneOverlays(): void {
  disposeDepthProxy(depthProxy)
  depthProxy = null
  disposeMeshPreview(meshPreview)
  meshPreview = null

  if (!state.loadedRoot || !state.prepared) {
    syncPointsVisibility()
    return
  }

  if (state.debugMesh) {
    meshPreview = buildMeshPreview(
      state.loadedRoot,
      state.prepared.fitScale,
      state.prepared.fitCenter,
    )
    scene.add(meshPreview)
  } else if (state.occludedOpacity < 1) {
    // Depth mask needed whenever occluded points are not fully visible.
    depthProxy = buildDepthProxy(
      state.loadedRoot,
      state.prepared.fitScale,
      state.prepared.fitCenter,
    )
    scene.add(depthProxy)
  }

  syncPointsVisibility()
}

function syncPointsVisibility(): void {
  const showPoints = !state.debugMesh
  const showStreaks = showPoints && state.streaks
  const soft = state.occludedOpacity > 0 && state.occludedOpacity < 1
  const depthOn = state.occludedOpacity < 1
  const streakDepthOn = state.streakOccluded && depthOn
  const streakSoft = state.streakOccluded && soft

  if (pointsFront) {
    pointsFront.visible = showPoints
    pointsMaterialFront.depthTest = depthOn
    pointsMaterialFront.depthFunc = LessEqualDepth
  }
  if (pointsBack) {
    // Soft pass only when partially showing points behind the mesh.
    pointsBack.visible = showPoints && soft
  }
  if (streaksFront) {
    streaksFront.visible = showStreaks
    streakMaterialFront.depthTest = streakDepthOn
    streakMaterialFront.depthFunc = LessEqualDepth
  }
  if (streaksBack) {
    streaksBack.visible = showStreaks && streakSoft
  }
}

function syncOccludedPointsVisibility(): void {
  syncPointsVisibility()
}

function applyDisplayUniforms(): void {
  for (const mat of [pointsMaterialFront, pointsMaterialBack]) {
    mat.uniforms.uSizeX.value = state.sizeX
    mat.uniforms.uSizeY.value = state.sizeY
    setPointShape(mat, state.shape)
    setBackfaceCull(mat, state.backfaceCull)
    setPointBrightness(mat, state.brightness)
  }
  setPointOpacity(pointsMaterialFront, 1)
  setPointOpacity(pointsMaterialBack, state.occludedOpacity)

  for (const mat of [streakMaterialFront, streakMaterialBack]) {
    setStreakBrightness(mat, state.brightness)
    setStreakThreshold(mat, state.streakThreshold)
    setStreakDivisor(mat, state.streakDivisor)
    setStreakWidth(mat, state.streakWidth)
    setStreakDirection(mat, state.streakDirection)
    setStreakRandom(mat, state.streakRandom)
    setStreakBackfaceCull(mat, state.backfaceCull)
  }
  setStreakOpacity(streakMaterialFront, state.streakOpacity)
  setStreakOpacity(
    streakMaterialBack,
    state.streakOccluded
      ? state.streakOpacity * state.occludedOpacity
      : state.streakOpacity,
  )
  syncStreakResolution()
  syncOccludedPointsVisibility()
}

function applyAxisToRoot(root: Object3D): void {
  root.rotation.set(0, 0, 0)
  if (state.upAxis === 'z') {
    // Z-up (Blender/Max/Maya FBX) → Three.js Y-up
    root.rotation.x = -MathUtils.DEG2RAD * 90
  }
  root.updateMatrixWorld(true)
}

function reprocessScene(): void {
  if (!state.loadedRoot) return
  applyAxisToRoot(state.loadedRoot)
  if (state.textures.length) {
    applyTexturesToObject(state.loadedRoot, state.textures)
  }
  state.prepared = prepareScene(state.loadedRoot, state.sourceName)
  rebuildPoints()
  refreshSceneOverlays()
}

function clearPoints(): void {
  if (pointsFront) {
    scene.remove(pointsFront)
    pointsFront = null
  }
  if (pointsBack) {
    scene.remove(pointsBack)
    pointsBack = null
  }
  if (streaksFront) {
    scene.remove(streaksFront)
    streaksFront = null
  }
  if (streaksBack) {
    scene.remove(streaksBack)
    streaksBack = null
  }
  if (sharedPointsGeometry) {
    sharedPointsGeometry.dispose()
    sharedPointsGeometry = null
  }
  if (streakGeometry) {
    streakGeometry.dispose()
    streakGeometry = null
  }
}

function rebuildPoints(): void {
  if (!state.prepared) return
  const t0 = performance.now()
  state.cloud = samplePointCloud(state.prepared, state.count, state.seed, state.jitter)
  const ms = performance.now() - t0

  clearPoints()

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(state.cloud.positions, 3))
  geometry.setAttribute('color', new BufferAttribute(state.cloud.colors, 3))
  // Custom name — avoids Three.js reserved `normal` binding quirks on Points
  geometry.setAttribute('aNormal', new BufferAttribute(state.cloud.normals, 3))
  sharedPointsGeometry = geometry

  pointsFront = new Points(geometry, pointsMaterialFront)
  pointsFront.renderOrder = 1
  scene.add(pointsFront)

  // Second pass: points behind the mesh depth, with soft opacity.
  pointsBack = new Points(geometry, pointsMaterialBack)
  pointsBack.renderOrder = 2
  scene.add(pointsBack)

  // Screen-space quads anchored to the same (jittered) positions as points.
  streakGeometry = createStreakGeometry(
    state.cloud.positions,
    state.cloud.colors,
    state.cloud.normals,
    state.cloud.count,
  )
  streaksFront = createStreakMesh(streakGeometry, streakMaterialFront)
  streaksFront.renderOrder = 3
  scene.add(streaksFront)

  streaksBack = createStreakMesh(streakGeometry, streakMaterialBack)
  streaksBack.renderOrder = 4
  scene.add(streaksBack)

  applyDisplayUniforms()
  syncPointsVisibility()
  updateMeta(`build: ${ms.toFixed(1)} ms`)
}

function disposeTextures(textures: Texture[]): void {
  for (const tex of textures) {
    const url = tex.userData.objectUrl as string | undefined
    if (url) URL.revokeObjectURL(url)
    tex.dispose()
  }
}

async function loadMeshObject(object: Object3D, sourceName: string): Promise<void> {
  state.sourceName = sourceName
  state.loadedRoot = object

  // Embedded maps decode asynchronously — first sample used to race and look gray.
  metaEl.textContent = 'Жду текстуры…'
  const readyMaps = await waitForObjectTextures(object)
  textureHint.textContent = state.textureNames.length
    ? state.textureNames.join(', ')
    : readyMaps
      ? `embedded maps ready: ${readyMaps}`
      : 'png / jpg / webp — можно несколько (или встроенные в модель)'

  reprocessScene()
  setExportEnabled(true)
  controls.target.set(0, 0, 0)
  camera.position.set(2.4, 1.6, 2.8)
  controls.update()
}

async function loadMesh(file: File): Promise<void> {
  metaEl.textContent = `Загрузка ${file.name}…`
  setExportEnabled(false)
  setSceneLoader(true)
  activeSceneOriginalModelUrl = ''
  activeSceneDisplayAvailable = false
  syncTextureVariantButtons()

  try {
    const object = await parseMeshFile(file)
    await loadMeshObject(object, file.name)
  } catch (err) {
    console.error(err)
    metaEl.textContent = `Ошибка загрузки: ${err instanceof Error ? err.message : String(err)}`
    setExportEnabled(false)
  } finally {
    setSceneLoader(false)
  }
}

async function loadMeshFromUrl(url: string, displayName?: string): Promise<void> {
  const name =
    displayName ||
    decodeURIComponent(url.split('?')[0]?.split('/').pop() || 'model.glb')
  metaEl.textContent = `Загрузка ${name}…`
  setExportEnabled(false)
  setSceneLoader(true)

  try {
    // Bypass browser HTTP cache: same /models/model.glb URL after remesh must reload.
    const fetchUrl = url.includes('?') ? `${url}&_=${Date.now()}` : `${url}?_=${Date.now()}`
    const res = await fetch(fetchUrl, { cache: 'no-store' })
    if (!res.ok) throw new Error(`${res.status} ${res.statusText} — ${url}`)
    const buffer = await res.arrayBuffer()
    const object = await parseMeshBuffer(buffer, name)
    await loadMeshObject(object, name)
  } catch (err) {
    console.error(err)
    metaEl.textContent = `Ошибка загрузки: ${err instanceof Error ? err.message : String(err)}`
    setExportEnabled(false)
  } finally {
    setSceneLoader(false)
  }
}

type InboxLatest = {
  file: string
  name?: string
  ts: number
}

let lastInboxTs = 0

async function tryLoadInboxLatest(force = false): Promise<void> {
  try {
    const res = await fetch(`/inbox/latest.json?t=${Date.now()}`, { cache: 'no-store' })
    if (!res.ok) return
    const data = (await res.json()) as InboxLatest
    if (!data?.file || typeof data.ts !== 'number') return
    if (!force && data.ts === lastInboxTs) return
    lastInboxTs = data.ts
    const name = data.name || data.file
    await loadMeshFromUrl(`/inbox/${encodeURIComponent(data.file)}?t=${data.ts}`, name)
  } catch {
    // Inbox empty / server not serving — ignore while polling.
  }
}

function startInboxWatcher(loadInitial: boolean): void {
  if (loadInitial) void tryLoadInboxLatest(true)
  window.setInterval(() => {
    void tryLoadInboxLatest(false)
  }, 1500)
}

/** Only for local agent push — never fight with ?scene= / ?mesh=. */
function maybeStartInboxWatcher(enabled: boolean): void {
  if (!enabled) return
  startInboxWatcher(true)
}

async function loadTextures(files: File[]): Promise<void> {
  if (!files.length) return
  textureHint.textContent = 'Загрузка текстур…'
  const textures = await loadTextureFiles(files)
  if (!textures.length) {
    textureHint.textContent = 'Не удалось прочитать изображения'
    return
  }

  disposeTextures(state.textures)
  state.textures = textures
  state.textureNames = textures.map((t) => String(t.userData.sourceName ?? 'texture'))
  textureHint.textContent = state.textureNames.join(', ')

  if (state.loadedRoot) {
    reprocessScene()
  } else {
    updateMeta()
  }
}

function bindDropzone(
  zone: HTMLElement,
  input: HTMLInputElement,
  onFiles: (files: File[]) => void,
): void {
  zone.addEventListener('dragover', (e) => {
    e.preventDefault()
    zone.classList.add('is-dragover')
  })
  zone.addEventListener('dragleave', () => zone.classList.remove('is-dragover'))
  zone.addEventListener('drop', (e) => {
    e.preventDefault()
    zone.classList.remove('is-dragover')
    const list = e.dataTransfer?.files
    if (list?.length) onFiles(Array.from(list))
  })
  input.addEventListener('change', () => {
    const list = input.files
    if (list?.length) onFiles(Array.from(list))
  })
}

function bindPanelToggle(): void {
  const app = document.querySelector<HTMLElement>('#app')
  const toggle = document.querySelector<HTMLButtonElement>('#menu-toggle')
  const closeBtn = document.querySelector<HTMLButtonElement>('#panel-close')
  const backdrop = document.querySelector<HTMLElement>('#panel-backdrop')
  if (!app || !toggle) return

  const setOpen = (open: boolean) => {
    app.classList.toggle('is-panel-open', open)
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false')
    toggle.setAttribute('aria-label', open ? 'Закрыть настройки' : 'Открыть настройки')
    if (backdrop) backdrop.hidden = !open
  }

  toggle.addEventListener('click', () => {
    setOpen(!app.classList.contains('is-panel-open'))
  })
  closeBtn?.addEventListener('click', () => setOpen(false))
  backdrop?.addEventListener('click', () => setOpen(false))
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') setOpen(false)
  })
}

function bindDeviceSwitch(): void {
  const app = document.querySelector<HTMLElement>('#app')
  const switchRoot = document.querySelector<HTMLElement>('#device-switch')
  if (!app || !switchRoot) return

  const buttons = [...switchRoot.querySelectorAll<HTMLButtonElement>('[data-device]')]

  const apply = (mode: 'desktop' | 'mobile') => {
    app.classList.toggle('is-device-mobile', mode === 'mobile')
    buttons.forEach((btn) => {
      const active = btn.getAttribute('data-device') === mode
      btn.classList.toggle('is-active', active)
      btn.setAttribute('aria-pressed', active ? 'true' : 'false')
    })
    try {
      localStorage.setItem('mesh-points-device', mode)
    } catch {
      /* ignore */
    }
    // Stage size changes in mobile preview — refresh WebGL viewport.
    requestAnimationFrame(() => resize())
  }

  switchRoot.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-device]')
    if (!btn) return
    const mode = btn.getAttribute('data-device')
    if (mode !== 'desktop' && mode !== 'mobile') return
    apply(mode)
  })

  let initial: 'desktop' | 'mobile' = 'desktop'
  try {
    const saved = localStorage.getItem('mesh-points-device')
    if (saved === 'mobile' || saved === 'desktop') initial = saved
  } catch {
    /* ignore */
  }
  apply(initial)
}

function bindUi(): void {
  bindPanelToggle()
  bindDeviceSwitch()
  let rebuildTimer: number | null = null
  const scheduleRebuild = () => {
    if (!state.prepared) return
    if (rebuildTimer !== null) window.clearTimeout(rebuildTimer)
    rebuildTimer = window.setTimeout(() => {
      rebuildTimer = null
      rebuildPoints()
    }, 120)
  }

  const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

  const commitCount = () => {
    const raw = Number(countInput.value)
    if (!Number.isFinite(raw)) {
      countInput.value = String(state.count)
      return
    }
    const n = Math.round(clamp(raw, 1, 2_000_000))
    state.count = n
    countInput.value = String(n)
    if (state.prepared) rebuildPoints()
    else updateMeta()
  }

  countInput.addEventListener('change', commitCount)
  countInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      countInput.blur()
    }
  })

  /** Slider + editable number. Slider may debounce rebuild; number commits on change/Enter. */
  const bindSliderWithNumber = (opts: {
    slider: HTMLInputElement
    number: HTMLInputElement
    format: (n: number) => string
    parse: (raw: number) => number
    get: () => number
    onChange: (n: number) => void
    rebuild: boolean
  }) => {
    const sliderMin = Number(opts.slider.min)
    const sliderMax = Number(opts.slider.max)
    const numberMin = Number(opts.number.min)
    const numberMax = Number(opts.number.max)

    const applyValue = (n: number, fromSlider: boolean) => {
      const next = opts.parse(n)
      opts.onChange(next)
      opts.number.value = opts.format(next)
      opts.slider.value = String(clamp(next, sliderMin, sliderMax))
      if (opts.rebuild) {
        if (fromSlider) scheduleRebuild()
        else if (state.prepared) rebuildPoints()
        else updateMeta()
      } else {
        applyDisplayUniforms()
        updateMeta()
      }
    }

    opts.slider.addEventListener('input', () => {
      applyValue(Number(opts.slider.value), true)
    })

    const commitNumber = () => {
      const raw = Number(opts.number.value)
      if (!Number.isFinite(raw)) {
        opts.number.value = opts.format(opts.get())
        return
      }
      applyValue(clamp(raw, numberMin, numberMax), false)
    }

    opts.number.addEventListener('change', commitNumber)
    opts.number.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault()
        opts.number.blur()
      }
    })
  }

  bindSliderWithNumber({
    slider: jitterInput,
    number: jitterValue,
    format: (n) => n.toFixed(3),
    parse: (n) => n,
    get: () => state.jitter,
    onChange: (n) => { state.jitter = n },
    rebuild: true,
  })
  bindSliderWithNumber({
    slider: seedInput,
    number: seedValue,
    format: (n) => String(Math.round(n)),
    parse: (n) => Math.round(n),
    get: () => state.seed,
    onChange: (n) => { state.seed = n },
    rebuild: true,
  })
  bindSliderWithNumber({
    slider: sizeXInput,
    number: sizeXValue,
    format: (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1)),
    parse: (n) => n,
    get: () => state.sizeX,
    onChange: (n) => { state.sizeX = n },
    rebuild: false,
  })
  bindSliderWithNumber({
    slider: sizeYInput,
    number: sizeYValue,
    format: (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1)),
    parse: (n) => n,
    get: () => state.sizeY,
    onChange: (n) => { state.sizeY = n },
    rebuild: false,
  })
  bindSliderWithNumber({
    slider: brightnessInput,
    number: brightnessValue,
    format: (n) => n.toFixed(2),
    parse: (n) => n,
    get: () => state.brightness,
    onChange: (n) => { state.brightness = n },
    rebuild: false,
  })

  streaksGroup.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest('button')
    if (!btn) return
    const mode = btn.getAttribute('data-streaks')
    if (mode !== 'on' && mode !== 'off') return
    state.streaks = mode === 'on'
    syncStreaksButtons()
    syncPointsVisibility()
    updateMeta()
  })
  syncStreaksButtons()

  streakOccludedGroup.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest('button')
    if (!btn) return
    const mode = btn.getAttribute('data-streak-occluded')
    if (mode !== 'on' && mode !== 'off') return
    state.streakOccluded = mode === 'on'
    syncStreakOccludedButtons()
    applyDisplayUniforms()
    updateMeta()
  })
  syncStreakOccludedButtons()

  bindSliderWithNumber({
    slider: streakThresholdInput,
    number: streakThresholdValue,
    format: (n) => n.toFixed(2),
    parse: (n) => n,
    get: () => state.streakThreshold,
    onChange: (n) => {
      state.streakThreshold = n
      updateMeta()
    },
    rebuild: false,
  })
  streakDivisorGroup.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest('button')
    if (!btn) return
    const raw = btn.getAttribute('data-streak-divisor')
    const n = raw ? Number(raw) : NaN
    if (n !== 1 && n !== 2 && n !== 3 && n !== 4) return
    state.streakDivisor = n
    syncStreakDivisorButtons()
    applyDisplayUniforms()
    updateMeta()
  })
  syncStreakDivisorButtons()
  bindSliderWithNumber({
    slider: streakOpacityInput,
    number: streakOpacityValue,
    format: (n) => n.toFixed(2),
    parse: (n) => n,
    get: () => state.streakOpacity,
    onChange: (n) => { state.streakOpacity = n },
    rebuild: false,
  })
  bindSliderWithNumber({
    slider: streakWidthInput,
    number: streakWidthValue,
    format: (n) => (Number.isInteger(n) ? String(n) : n.toFixed(2)),
    parse: (n) => n,
    get: () => state.streakWidth,
    onChange: (n) => { state.streakWidth = n },
    rebuild: false,
  })
  bindSliderWithNumber({
    slider: streakDirectionInput,
    number: streakDirectionValue,
    format: (n) => String(Math.round(n)),
    parse: (n) => {
      let d = n % 360
      if (d < 0) d += 360
      return d
    },
    get: () => state.streakDirection,
    onChange: (n) => {
      state.streakDirection = n
    },
    rebuild: false,
  })
  bindSliderWithNumber({
    slider: streakRandomInput,
    number: streakRandomValue,
    format: (n) => String(Math.round(n)),
    parse: (n) => Math.min(360, Math.max(0, n)),
    get: () => state.streakRandom,
    onChange: (n) => {
      state.streakRandom = n
    },
    rebuild: false,
  })

  makeDefaultBtn.addEventListener('click', () => {
    void (async () => {
      const password = window.prompt('Пароль для записи дефолтов')
      if (password === null) return
      makeDefaultBtn.disabled = true
      makeDefaultStatus.hidden = false
      makeDefaultStatus.textContent = 'Сохраняю…'
      try {
        const params = snapshotParamsFrom(state)
        const saved = await saveDisplayDefaultsToServer(params, password)
        applyGlobalDisplayDefaults()
        syncControlsFromState()
        applyDisplayUniforms()
        makeDefaultStatus.textContent = `Сохранено (rev ${saved.revision}) — на всех устройствах`
      } catch (err) {
        makeDefaultStatus.textContent =
          err instanceof Error ? err.message : 'Ошибка сохранения'
      } finally {
        makeDefaultBtn.disabled = false
      }
    })()
  })

  shapeGroup.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest('button')
    if (!btn) return
    const shape = btn.getAttribute('data-shape') as PointShape | null
    if (!shape) return
    state.shape = shape
    syncShapeButtons()
    applyDisplayUniforms()
  })
  syncShapeButtons()

  backfaceCullGroup.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest('button')
    if (!btn) return
    const cull = btn.getAttribute('data-cull')
    if (cull !== 'on' && cull !== 'off') return
    state.backfaceCull = cull === 'on'
    syncBackfaceCullButtons()
    applyDisplayUniforms()
  })
  syncBackfaceCullButtons()

  debugMeshGroup.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest('button')
    if (!btn) return
    const mode = btn.getAttribute('data-debug')
    if (mode !== 'on' && mode !== 'off') return
    state.debugMesh = mode === 'on'
    syncDebugMeshButtons()
    refreshSceneOverlays()
    updateMeta()
  })
  syncDebugMeshButtons()

  textureVariantGroup.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest('button')
    if (!btn || btn.disabled) return
    const mode = btn.getAttribute('data-texture')
    if (mode !== 'display' && mode !== 'original') return
    if (mode === 'display' && !activeSceneDisplayAvailable) return
    if (mode === state.textureVariant) return
    const prevCam = {
      position: camera.position.clone(),
      target: controls.target.clone(),
    }
    state.textureVariant = mode
    syncTextureVariantButtons()
    const url = resolveActiveModelUrl()
    if (!url) {
      updateMeta()
      return
    }
    const modelName =
      decodeURIComponent(url.split('?')[0]?.split('/').pop() || '') || 'model.glb'
    void (async () => {
      setSceneLoader(true)
      try {
        await loadMeshFromUrl(url, modelName)
        camera.position.copy(prevCam.position)
        controls.target.copy(prevCam.target)
        controls.update()
        updateMeta()
      } catch (err) {
        console.error(err)
        metaEl.textContent = `Ошибка текстуры: ${err instanceof Error ? err.message : String(err)}`
      } finally {
        setSceneLoader(false)
      }
    })()
  })
  syncTextureVariantButtons()

  bindSliderWithNumber({
    slider: occludedOpacityInput,
    number: occludedOpacityValue,
    format: (n) => n.toFixed(2),
    parse: (n) => n,
    get: () => state.occludedOpacity,
    onChange: (n) => {
      state.occludedOpacity = n
      setPointOpacity(pointsMaterialBack, n)
      syncOccludedPointsVisibility()
      refreshSceneOverlays()
      updateMeta()
    },
    rebuild: false,
  })

  upAxisGroup.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest('button')
    if (!btn) return
    const up = btn.getAttribute('data-up') as UpAxis | null
    if (!up || up === state.upAxis) return
    state.upAxis = up
    syncUpAxisButtons()
    if (state.loadedRoot) reprocessScene()
    else updateMeta()
  })
  syncUpAxisButtons()

  regenerateBtn.addEventListener('click', () => rebuildPoints())

  exportPlyBtn.addEventListener('click', () => {
    if (!state.cloud) return
    exportPly(state.cloud, `${baseName(state.sourceName)}.ply`)
  })
  exportJsonBtn.addEventListener('click', () => {
    if (!state.cloud) return
    exportJson(state.cloud, `${baseName(state.sourceName)}.json`)
  })
  exportNpyBtn.addEventListener('click', () => {
    if (!state.cloud) return
    exportNpy(state.cloud, `${baseName(state.sourceName)}.npy`)
  })
  exportSceneBtn.addEventListener('click', () => {
    if (!state.cloud) return
    const scene = buildSceneFile()
    // Prefer library original model URL when opened via ?scene=
    if (activeSceneOriginalModelUrl) scene.model = activeSceneOriginalModelUrl
    downloadSceneJson(scene, `${baseName(state.sourceName) || 'scene'}.scene.json`)
  })

  bindDropzone(dropzone, fileInput, (files) => {
    const mesh = files.find((f) => isMeshFile(f.name))
    const images = files.filter((f) => !isMeshFile(f.name))
    if (mesh) void loadMesh(mesh)
    if (images.length) void loadTextures(images)
  })

  bindDropzone(textureDropzone, textureInput, (files) => {
    void loadTextures(files)
  })
}

function baseName(name: string): string {
  return meshBaseName(name)
}

const frame = (): void => {
  controls.update()
  renderer.render(scene, camera)
  requestAnimationFrame(frame)
}

window.addEventListener('resize', resize)
if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(() => resize()).observe(viewportStage)
}
bindUi()
resize()
setExportEnabled(false)
updateMeta()
requestAnimationFrame(frame)

void (async () => {
  await hydrateDisplayDefaultsFromServer()
  applyGlobalDisplayDefaults()
  syncControlsFromState()
  applyDisplayUniforms()

  const bootParams = new URLSearchParams(window.location.search)
  const sceneParam = bootParams.get('scene')
  const meshParam = bootParams.get('mesh')
  const meshTs = Number(bootParams.get('t') || 0)
  if (Number.isFinite(meshTs) && meshTs > 0) lastInboxTs = meshTs

  if (sceneParam) {
    await loadSceneFromUrl(sceneParam)
  } else if (meshParam) {
    const absolute = meshParam.startsWith('http')
      ? meshParam
      : meshParam.startsWith('/')
        ? meshParam
        : `/${meshParam}`
    await loadMeshFromUrl(absolute)
  }

  // Inbox watcher is local-only helper; must not override library scenes.
  maybeStartInboxWatcher(!sceneParam && !meshParam)
})()

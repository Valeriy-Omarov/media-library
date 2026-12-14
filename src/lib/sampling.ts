import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Color,
  Matrix4,
  Mesh,
  Object3D,
  Vector2,
  Vector3,
  type Material,
  type MeshStandardMaterial,
  type MeshPhongMaterial,
  type Texture,
} from 'three'
import { createRng, randomUnitVector } from './rng'
import type { PointCloud } from './export'

export const FIT_TARGET_SIZE = 2

type TriangleSampleSource = {
  a: Vector3
  b: Vector3
  c: Vector3
  normal: Vector3
  uvA: Vector2
  uvB: Vector2
  uvC: Vector2
  area: number
  texture: Texture | null
  solidColor: Color
}

type TextureCanvas = {
  width: number
  height: number
  data: Uint8ClampedArray
}

const _box = new Box3()
const _size = new Vector3()
const _center = new Vector3()
const _dir = [0, 0, 0] as [number, number, number]
const _color = new Color()

function asSingleMaterial(material: Material | Material[] | undefined, index = 0): Material | null {
  if (!material) return null
  if (Array.isArray(material)) return material[index] ?? material[0] ?? null
  return material
}

function getDiffuseTexture(material: Material | null): Texture | null {
  if (!material) return null
  const m = material as MeshStandardMaterial & MeshPhongMaterial & { map?: Texture | null }
  return m.map ?? null
}

function getSolidColor(material: Material | null): Color {
  const fallback = new Color(0.75, 0.75, 0.75)
  if (!material) return fallback
  const m = material as MeshStandardMaterial & MeshPhongMaterial & { color?: Color }
  return m.color?.clone() ?? fallback
}

/** Resolve material for a triangle using BufferGeometry.groups (multi-material meshes). */
function materialForTriangle(mesh: Mesh, triIndex: number): Material | null {
  const materials = mesh.material
  if (!Array.isArray(materials)) return asSingleMaterial(materials)

  const geometry = mesh.geometry as BufferGeometry
  const groups = geometry.groups
  if (!groups.length) return asSingleMaterial(materials, 0)

  // Group start/count are in index-buffer units (or vertex units if non-indexed).
  const start = triIndex * 3
  for (let g = 0; g < groups.length; g++) {
    const group = groups[g]
    if (start >= group.start && start < group.start + group.count) {
      return asSingleMaterial(materials, group.materialIndex ?? 0)
    }
  }
  return asSingleMaterial(materials, 0)
}

/** Apply Three.js texture UV transform (offset / repeat / rotation / center). */
function applyTextureUvTransform(texture: Texture, u: number, v: number, out: Vector2): Vector2 {
  const { offset, repeat, center, rotation } = texture
  let x = u
  let y = v
  if (rotation !== 0 || center.x !== 0 || center.y !== 0) {
    x -= center.x
    y -= center.y
    const c = Math.cos(rotation)
    const s = Math.sin(rotation)
    const rx = c * x - s * y
    const ry = s * x + c * y
    x = rx + center.x
    y = ry + center.y
  }
  out.set(x * repeat.x + offset.x, y * repeat.y + offset.y)
  return out
}

function ensureUv(geometry: BufferGeometry): BufferAttribute {
  let uv = geometry.getAttribute('uv') as BufferAttribute | undefined
  if (uv) return uv
  const count = geometry.getAttribute('position').count
  const arr = new Float32Array(count * 2)
  uv = new BufferAttribute(arr, 2)
  geometry.setAttribute('uv', uv)
  return uv
}

function textureToCanvas(texture: Texture): TextureCanvas | null {
  const image = texture.image as
    | HTMLImageElement
    | HTMLCanvasElement
    | ImageBitmap
    | { data: Uint8ClampedArray; width: number; height: number }
    | undefined
  if (!image) return null

  if ('data' in image && image.data && 'width' in image) {
    return {
      width: image.width,
      height: image.height,
      data: image.data,
    }
  }

  const width =
    'width' in image ? (image as HTMLImageElement | HTMLCanvasElement | ImageBitmap).width : 0
  const height =
    'height' in image ? (image as HTMLImageElement | HTMLCanvasElement | ImageBitmap).height : 0
  if (!width || !height) return null

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.drawImage(image as CanvasImageSource, 0, 0)
  const imgData = ctx.getImageData(0, 0, width, height)
  return { width, height, data: imgData.data }
}

function sampleTexture(
  canvas: TextureCanvas | null,
  u: number,
  v: number,
  solid: Color,
  out: Color,
  flipY: boolean,
): void {
  if (!canvas) {
    out.copy(solid)
    return
  }
  // Repeat wrap. Canvas ImageData has y=0 at the top.
  // Three with flipY=true uploads flipped (OpenGL V=0 at bottom) → invert V for CPU.
  // GLTF sets flipY=false → V=0 is top of image → do not invert.
  let uu = u - Math.floor(u)
  let vv = v - Math.floor(v)
  if (flipY) vv = 1 - vv
  const x = Math.min(canvas.width - 1, Math.max(0, Math.floor(uu * canvas.width)))
  const y = Math.min(canvas.height - 1, Math.max(0, Math.floor(vv * canvas.height)))
  const idx = (y * canvas.width + x) * 4
  // map * material.color (same as Three's basic diffuse)
  out.setRGB(
    (canvas.data[idx] / 255) * solid.r,
    (canvas.data[idx + 1] / 255) * solid.g,
    (canvas.data[idx + 2] / 255) * solid.b,
  )
}

export type PreparedScene = {
  triangles: TriangleSampleSource[]
  totalArea: number
  fitScale: number
  fitCenter: Vector3
  textureCache: Map<Texture, TextureCanvas | null>
  sourceFile: string
}

/** Bake world transforms, fit longest bbox side to FIT_TARGET_SIZE, collect triangles. */
export function prepareScene(root: Object3D, sourceFile: string): PreparedScene {
  root.updateMatrixWorld(true)

  _box.setFromObject(root)
  _box.getSize(_size)
  _box.getCenter(_center)
  const fitCenter = _center.clone()
  const longest = Math.max(_size.x, _size.y, _size.z, 1e-8)
  const fitScale = FIT_TARGET_SIZE / longest

  // Center + scale into a temporary matrix applied while collecting
  const fitMatrix = new Matrix4()
    .makeScale(fitScale, fitScale, fitScale)
    .multiply(new Matrix4().makeTranslation(-fitCenter.x, -fitCenter.y, -fitCenter.z))

  const triangles: TriangleSampleSource[] = []
  const textureCache = new Map<Texture, TextureCanvas | null>()
  let totalArea = 0

  const _uvTmp = new Vector2()

  root.traverse((obj) => {
    const mesh = obj as Mesh
    if (!mesh.isMesh) return
    const geometry = mesh.geometry as BufferGeometry
    if (!geometry?.getAttribute('position')) return

    const pos = geometry.getAttribute('position') as BufferAttribute
    const uv = ensureUv(geometry)
    const index = geometry.getIndex()

    const world = new Matrix4().multiplyMatrices(fitMatrix, mesh.matrixWorld)

    const triCount = index ? index.count / 3 : pos.count / 3
    for (let t = 0; t < triCount; t++) {
      const i0 = index ? index.getX(t * 3) : t * 3
      const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1
      const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2

      const mat = materialForTriangle(mesh, t)
      const texture = getDiffuseTexture(mat)
      const solidColor = getSolidColor(mat)

      if (texture && !textureCache.has(texture)) {
        textureCache.set(texture, textureToCanvas(texture))
      }

      const a = new Vector3().fromBufferAttribute(pos, i0).applyMatrix4(world)
      const b = new Vector3().fromBufferAttribute(pos, i1).applyMatrix4(world)
      const c = new Vector3().fromBufferAttribute(pos, i2).applyMatrix4(world)

      const ab = new Vector3().subVectors(b, a)
      const ac = new Vector3().subVectors(c, a)
      // CCW winding → outward normal for typical Three/FBX meshes
      const normal = new Vector3().crossVectors(ab, ac)
      const len = normal.length()
      const area = len * 0.5
      if (area < 1e-12) continue
      normal.multiplyScalar(1 / len)

      const uvA = new Vector2().fromBufferAttribute(uv, i0)
      const uvB = new Vector2().fromBufferAttribute(uv, i1)
      const uvC = new Vector2().fromBufferAttribute(uv, i2)
      if (texture) {
        applyTextureUvTransform(texture, uvA.x, uvA.y, _uvTmp)
        uvA.copy(_uvTmp)
        applyTextureUvTransform(texture, uvB.x, uvB.y, _uvTmp)
        uvB.copy(_uvTmp)
        applyTextureUvTransform(texture, uvC.x, uvC.y, _uvTmp)
        uvC.copy(_uvTmp)
      }

      triangles.push({
        a,
        b,
        c,
        normal,
        uvA,
        uvB,
        uvC,
        area,
        texture,
        solidColor,
      })
      totalArea += area
    }
  })

  return { triangles, totalArea, fitScale, fitCenter, textureCache, sourceFile }
}

function pickTriangle(triangles: TriangleSampleSource[], totalArea: number, rng: () => number): TriangleSampleSource {
  let r = rng() * totalArea
  for (let i = 0; i < triangles.length; i++) {
    r -= triangles[i].area
    if (r <= 0) return triangles[i]
  }
  return triangles[triangles.length - 1]
}

export function samplePointCloud(
  prepared: PreparedScene,
  count: number,
  seed: number,
  jitter: number,
): PointCloud {
  const { triangles, totalArea, fitScale, textureCache, sourceFile } = prepared
  if (!triangles.length || totalArea <= 0) {
    return {
      positions: new Float32Array(0),
      colors: new Float32Array(0),
      normals: new Float32Array(0),
      count: 0,
      meta: {
        sourceFile,
        seed,
        jitter,
        fitTargetSize: FIT_TARGET_SIZE,
        fitScale,
      },
    }
  }

  const rng = createRng(seed >>> 0 || 1)
  const positions = new Float32Array(count * 3)
  const colors = new Float32Array(count * 3)
  const normals = new Float32Array(count * 3)

  for (let i = 0; i < count; i++) {
    const tri = pickTriangle(triangles, totalArea, rng)

    // Uniform barycentric
    let u = rng()
    let v = rng()
    if (u + v > 1) {
      u = 1 - u
      v = 1 - v
    }
    const w = 1 - u - v

    let x = tri.a.x * w + tri.b.x * u + tri.c.x * v
    let y = tri.a.y * w + tri.b.y * u + tri.c.y * v
    let z = tri.a.z * w + tri.b.z * u + tri.c.z * v

    if (jitter > 0) {
      randomUnitVector(rng, _dir)
      x += _dir[0] * jitter
      y += _dir[1] * jitter
      z += _dir[2] * jitter
    }

    const i3 = i * 3
    positions[i3] = x
    positions[i3 + 1] = y
    positions[i3 + 2] = z

    // Face normal in the same fitted space as positions (after up-axis / fit).
    normals[i3] = tri.normal.x
    normals[i3 + 1] = tri.normal.y
    normals[i3 + 2] = tri.normal.z

    const su = tri.uvA.x * w + tri.uvB.x * u + tri.uvC.x * v
    const sv = tri.uvA.y * w + tri.uvB.y * u + tri.uvC.y * v
    const canvas = tri.texture ? textureCache.get(tri.texture) ?? null : null
    const flipY = tri.texture?.flipY !== false
    sampleTexture(canvas, su, sv, tri.solidColor, _color, flipY)
    colors[i3] = _color.r
    colors[i3 + 1] = _color.g
    colors[i3 + 2] = _color.b
  }

  return {
    positions,
    colors,
    normals,
    count,
    meta: {
      sourceFile,
      seed,
      jitter,
      fitTargetSize: FIT_TARGET_SIZE,
      fitScale,
    },
  }
}

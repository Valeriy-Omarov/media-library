import { Mesh, Object3D, type Material, type Texture } from 'three'

function materialMaps(material: Material | Material[]): Texture[] {
  const list = Array.isArray(material) ? material : [material]
  const out: Texture[] = []
  for (const mat of list) {
    if (!mat) continue
    const m = mat as Material & { map?: Texture | null }
    if (m.map) out.push(m.map)
  }
  return out
}

function isImageReady(image: unknown): boolean {
  if (!image || typeof image !== 'object') return false
  const img = image as {
    width?: number
    height?: number
    complete?: boolean
    data?: ArrayLike<number>
  }
  if (img.data && img.width && img.height) return true
  if ((img.width ?? 0) > 0 && (img.height ?? 0) > 0) {
    if (typeof img.complete === 'boolean') return img.complete
    return true
  }
  return false
}

function waitOneTexture(texture: Texture, timeoutMs = 8000): Promise<void> {
  if (isImageReady(texture.image)) return Promise.resolve()

  return new Promise((resolve) => {
    let done = false
    const finish = () => {
      if (done) return
      done = true
      resolve()
    }

    const onLoad = () => {
      texture.needsUpdate = true
      finish()
    }

    // Three Texture may already have an image element still loading.
    const image = texture.image as HTMLImageElement | undefined
    if (image && typeof image.addEventListener === 'function') {
      if (image.complete && image.width > 0) {
        finish()
        return
      }
      image.addEventListener('load', onLoad, { once: true })
      image.addEventListener('error', finish, { once: true })
    }

    // Poll — FBXLoader sometimes fills image asynchronously without events.
    const started = performance.now()
    const tick = () => {
      if (done) return
      if (isImageReady(texture.image) || performance.now() - started > timeoutMs) {
        texture.needsUpdate = true
        finish()
        return
      }
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
}

/** Wait until embedded/assigned material maps have decodable image data. */
export async function waitForObjectTextures(root: Object3D): Promise<number> {
  const textures: Texture[] = []
  root.traverse((obj) => {
    const mesh = obj as Mesh
    if (!mesh.isMesh) return
    textures.push(...materialMaps(mesh.material))
  })

  const unique = [...new Set(textures)]
  await Promise.all(unique.map((t) => waitOneTexture(t)))
  return unique.filter((t) => isImageReady(t.image)).length
}

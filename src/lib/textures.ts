import {
  Mesh,
  Object3D,
  SRGBColorSpace,
  Texture,
  type Material,
  type MeshPhongMaterial,
  type MeshStandardMaterial,
} from 'three'

function basename(path: string): string {
  const name = path.split(/[/\\]/).pop() ?? path
  return name.trim().toLowerCase()
}

function stem(path: string): string {
  return basename(path).replace(/\.[^.]+$/, '')
}

async function fileToTexture(file: File): Promise<Texture> {
  const url = URL.createObjectURL(file)
  try {
    const img = await createImageBitmap(file)
    const texture = new Texture(img as unknown as HTMLImageElement)
    texture.colorSpace = SRGBColorSpace
    texture.flipY = false // FBX/UV typically expect this off for embedded-like maps
    texture.needsUpdate = true
    // Keep object URL alive for the texture lifetime
    ;(texture as Texture & { userData: Record<string, unknown> }).userData.objectUrl = url
    ;(texture as Texture & { userData: Record<string, unknown> }).userData.sourceName = file.name
    return texture
  } catch {
    // Fallback via HTMLImageElement
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => reject(new Error(`Failed to load ${file.name}`))
      img.src = url
    })
    const texture = new Texture(image)
    texture.colorSpace = SRGBColorSpace
    texture.flipY = false
    texture.needsUpdate = true
    ;(texture as Texture & { userData: Record<string, unknown> }).userData.objectUrl = url
    ;(texture as Texture & { userData: Record<string, unknown> }).userData.sourceName = file.name
    return texture
  }
}

export async function loadTextureFiles(files: File[]): Promise<Texture[]> {
  const images = files.filter((f) => /\.(png|jpe?g|webp|bmp|gif)$/i.test(f.name) || f.type.startsWith('image/'))
  return Promise.all(images.map(fileToTexture))
}

function setMaterialMap(material: Material, texture: Texture): void {
  const m = material as MeshStandardMaterial & MeshPhongMaterial & { map?: Texture | null }
  if ('map' in m) {
    m.map = texture
    m.needsUpdate = true
  }
}

/**
 * Assign uploaded textures onto mesh materials.
 * - If one texture: apply to every mesh
 * - If many: match by full filename or stem against material.map name / material.name
 * - Unmatched meshes get the first texture as fallback when nothing matched
 */
export function applyTexturesToObject(root: Object3D, textures: Texture[]): number {
  if (!textures.length) return 0

  const byBase = new Map<string, Texture>()
  const byStem = new Map<string, Texture>()
  for (const tex of textures) {
    const name = String(tex.userData.sourceName ?? '')
    if (!name) continue
    byBase.set(basename(name), tex)
    byStem.set(stem(name), tex)
  }

  let assigned = 0

  root.traverse((obj) => {
    const mesh = obj as Mesh
    if (!mesh.isMesh) return
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]

    for (const mat of materials) {
      if (!mat) continue
      const m = mat as MeshStandardMaterial & MeshPhongMaterial & { map?: Texture | null }
      const mapName = m.map?.name || String(m.map?.userData?.sourceName ?? '')
      const matName = mat.name || ''

      let chosen: Texture | null = null
      if (textures.length === 1) {
        chosen = textures[0]
      } else {
        const keys = [mapName, matName].filter(Boolean)
        for (const key of keys) {
          chosen = byBase.get(basename(key)) ?? byStem.get(stem(key)) ?? null
          if (chosen) break
        }
        if (!chosen) {
          // Try mesh name
          chosen = byBase.get(basename(mesh.name)) ?? byStem.get(stem(mesh.name)) ?? null
        }
        if (!chosen) chosen = textures[0]
      }

      if (chosen) {
        setMaterialMap(mat, chosen)
        assigned++
      }
    }
  })

  return assigned
}

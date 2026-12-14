import {
  Group,
  Matrix4,
  Mesh,
  Object3D,
  Vector3,
} from 'three'

/**
 * Visible textured mesh in the same fitted space as the point cloud / depth proxy.
 * Materials and textures are shared with the source (clone by reference).
 */
export function buildMeshPreview(
  sourceRoot: Object3D,
  fitScale: number,
  fitCenter: Vector3,
): Group {
  const group = new Group()
  group.name = 'mesh-preview'
  group.matrixAutoUpdate = false
  group.matrix.copy(
    new Matrix4()
      .makeScale(fitScale, fitScale, fitScale)
      .multiply(new Matrix4().makeTranslation(-fitCenter.x, -fitCenter.y, -fitCenter.z)),
  )

  const clone = sourceRoot.clone(true)
  clone.traverse((obj) => {
    const mesh = obj as Mesh
    if (!mesh.isMesh) return
    mesh.frustumCulled = true
    mesh.castShadow = false
    mesh.receiveShadow = false
  })
  group.add(clone)
  group.updateMatrixWorld(true)
  return group
}

export function disposeMeshPreview(preview: Object3D | null): void {
  if (!preview) return
  // Shared geometries/materials with source — do not dispose them.
  preview.removeFromParent()
}

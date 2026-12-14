import {
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Vector3,
} from 'three'

const depthMaterial = new MeshBasicMaterial({
  colorWrite: false,
  depthWrite: true,
  depthTest: true,
  // Push mesh depth slightly away so surface points win the depth test.
  polygonOffset: true,
  polygonOffsetFactor: 1,
  polygonOffsetUnits: 1,
})

/**
 * Invisible mesh that only fills the depth buffer, in the same fitted space as points.
 */
export function buildDepthProxy(
  sourceRoot: Object3D,
  fitScale: number,
  fitCenter: Vector3,
): Group {
  const group = new Group()
  group.name = 'depth-proxy'
  group.matrixAutoUpdate = false
  group.matrix.copy(
    new Matrix4()
      .makeScale(fitScale, fitScale, fitScale)
      .multiply(new Matrix4().makeTranslation(-fitCenter.x, -fitCenter.y, -fitCenter.z)),
  )
  group.renderOrder = -10

  const clone = sourceRoot.clone(true)
  clone.traverse((obj) => {
    const mesh = obj as Mesh
    if (!mesh.isMesh) return
    mesh.material = depthMaterial
    mesh.frustumCulled = true
    mesh.renderOrder = -10
  })
  group.add(clone)
  group.updateMatrixWorld(true)
  return group
}

export function disposeDepthProxy(proxy: Object3D | null): void {
  if (!proxy) return
  proxy.traverse((obj) => {
    const mesh = obj as Mesh
    if (!mesh.isMesh) return
    // Shared depthMaterial — do not dispose it here.
    mesh.geometry = mesh.geometry // keep; clone may share geometry with source
  })
  proxy.removeFromParent()
}

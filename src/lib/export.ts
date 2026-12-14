export type PointCloud = {
  positions: Float32Array // xyz
  colors: Float32Array // rgb 0..1
  normals: Float32Array // nx ny nz
  count: number
  meta: {
    sourceFile: string
    seed: number
    jitter: number
    fitTargetSize: number
    fitScale: number
  }
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function exportPly(cloud: PointCloud, filename = 'points.ply'): void {
  const { positions, colors, normals, count } = cloud
  const header = [
    'ply',
    'format binary_little_endian 1.0',
    `element vertex ${count}`,
    'property float x',
    'property float y',
    'property float z',
    'property float nx',
    'property float ny',
    'property float nz',
    'property uchar red',
    'property uchar green',
    'property uchar blue',
    'end_header\n',
  ].join('\n')

  const headerBytes = new TextEncoder().encode(header)
  // 3*float pos + 3*float normal + 3*uchar color
  const body = new ArrayBuffer(count * (24 + 3))
  const view = new DataView(body)
  let offset = 0
  for (let i = 0; i < count; i++) {
    const i3 = i * 3
    view.setFloat32(offset, positions[i3], true)
    view.setFloat32(offset + 4, positions[i3 + 1], true)
    view.setFloat32(offset + 8, positions[i3 + 2], true)
    view.setFloat32(offset + 12, normals[i3], true)
    view.setFloat32(offset + 16, normals[i3 + 1], true)
    view.setFloat32(offset + 20, normals[i3 + 2], true)
    offset += 24
    view.setUint8(offset++, Math.min(255, Math.max(0, Math.round(colors[i3] * 255))))
    view.setUint8(offset++, Math.min(255, Math.max(0, Math.round(colors[i3 + 1] * 255))))
    view.setUint8(offset++, Math.min(255, Math.max(0, Math.round(colors[i3 + 2] * 255))))
  }

  const out = new Uint8Array(headerBytes.length + body.byteLength)
  out.set(headerBytes, 0)
  out.set(new Uint8Array(body), headerBytes.length)
  downloadBlob(new Blob([out], { type: 'application/octet-stream' }), filename)
}

export function exportJson(cloud: PointCloud, filename = 'points.json'): void {
  const { positions, colors, normals, count, meta } = cloud
  const points = new Array<number[]>(count)
  for (let i = 0; i < count; i++) {
    const i3 = i * 3
    points[i] = [
      positions[i3],
      positions[i3 + 1],
      positions[i3 + 2],
      colors[i3],
      colors[i3 + 1],
      colors[i3 + 2],
      normals[i3],
      normals[i3 + 1],
      normals[i3 + 2],
    ]
  }
  const payload = {
    format: 'fbx-points/v2',
    count,
    columns: ['x', 'y', 'z', 'r', 'g', 'b', 'nx', 'ny', 'nz'],
    meta,
    points,
  }
  downloadBlob(
    new Blob([JSON.stringify(payload)], { type: 'application/json' }),
    filename,
  )
}

/** Write NumPy .npy float32 array of shape (N, 9): xyz rgb nxyz */
export function exportNpy(cloud: PointCloud, filename = 'points.npy'): void {
  const { positions, colors, normals, count } = cloud
  const data = new Float32Array(count * 9)
  for (let i = 0; i < count; i++) {
    const i3 = i * 3
    const i9 = i * 9
    data[i9] = positions[i3]
    data[i9 + 1] = positions[i3 + 1]
    data[i9 + 2] = positions[i3 + 2]
    data[i9 + 3] = colors[i3]
    data[i9 + 4] = colors[i3 + 1]
    data[i9 + 5] = colors[i3 + 2]
    data[i9 + 6] = normals[i3]
    data[i9 + 7] = normals[i3 + 1]
    data[i9 + 8] = normals[i3 + 2]
  }

  const dict =
    `{'descr': '<f4', 'fortran_order': False, 'shape': (${count}, 9), }`
  let header = dict
  const preamble = 10
  while ((preamble + header.length) % 16 !== 0) {
    header += ' '
  }
  header = header.slice(0, -1) + '\n'

  const headerLen = header.length
  const out = new Uint8Array(preamble + headerLen + data.byteLength)
  out[0] = 0x93
  out.set(new TextEncoder().encode('NUMPY'), 1)
  out[6] = 1
  out[7] = 0
  out[8] = headerLen & 0xff
  out[9] = (headerLen >> 8) & 0xff
  out.set(new TextEncoder().encode(header), 10)
  out.set(new Uint8Array(data.buffer, data.byteOffset, data.byteLength), preamble + headerLen)

  downloadBlob(new Blob([out], { type: 'application/octet-stream' }), filename)
}

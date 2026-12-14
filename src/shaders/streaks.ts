import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Mesh,
  ShaderMaterial,
  Vector2,
  type IUniform,
} from 'three'

/**
 * Screen-space vertical streaks as expanded quads (4 verts / point):
 * bottom edge locked to the point's projected position, top at NDC y ≈ +1.
 * Avoids gl_PointSize clamp and InstancedBufferGeometry quirks.
 */
export function createStreakMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthTest: true,
    depthWrite: false,
    vertexColors: true,
    side: DoubleSide,
    uniforms: {
      uBrightness: { value: 1.5 } as IUniform<number>,
      uThreshold: { value: 0.6 } as IUniform<number>,
      uOpacity: { value: 0.1 } as IUniform<number>,
      uLineWidth: { value: 2 } as IUniform<number>,
      uResolution: { value: new Vector2(1, 1) },
      uBackfaceCull: { value: 1 } as IUniform<number>,
      uCullFade: { value: 0.18 } as IUniform<number>,
      uDepthBias: { value: 0.0012 } as IUniform<number>,
    },
    vertexShader: /* glsl */ `
      attribute vec3 aNormal;
      attribute vec2 aUv;

      uniform float uBrightness;
      uniform float uThreshold;
      uniform float uLineWidth;
      uniform vec2 uResolution;
      uniform float uDepthBias;

      varying vec3 vColor;
      varying float vFacing;
      varying float vAlong;
      varying float vAlive;

      void main() {
        vColor = color * uBrightness;
        float luma = dot(color, vec3(0.299, 0.587, 0.114)) * uBrightness;
        vAlive = luma >= uThreshold ? 1.0 : 0.0;

        vec3 worldPos = (modelMatrix * vec4(position, 1.0)).xyz;
        vec3 worldNormal = normalize(mat3(modelMatrix) * aNormal);
        vec3 viewDir = normalize(cameraPosition - worldPos);
        vFacing = dot(worldNormal, viewDir);

        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        mvPosition.z += uDepthBias;
        vec4 clip = projectionMatrix * mvPosition;

        if (vAlive < 0.5 || abs(clip.w) < 1e-6 || uResolution.x < 1.0) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          vAlong = 0.0;
          return;
        }

        float invW = 1.0 / clip.w;
        float ndcX = clip.x * invW;
        float ndcY = clip.y * invW;
        float ndcZ = clip.z * invW;

        // aUv.y: 0 at point, 1 at top of screen.
        float topY = 1.02;
        float y = mix(ndcY, topY, aUv.y);
        vAlong = aUv.y;

        float halfW = (uLineWidth * 0.5) * (2.0 / max(uResolution.x, 1.0));
        float x = ndcX + (aUv.x - 0.5) * 2.0 * halfW;

        gl_Position = vec4(x * clip.w, y * clip.w, ndcZ * clip.w, clip.w);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      uniform float uBackfaceCull;
      uniform float uCullFade;

      varying vec3 vColor;
      varying float vFacing;
      varying float vAlong;
      varying float vAlive;

      void main() {
        if (vAlive < 0.5) discard;

        float facingAlpha = 1.0;
        if (uBackfaceCull > 0.5) {
          float fade = max(uCullFade, 1e-4);
          facingAlpha = smoothstep(-fade, fade, vFacing);
          if (facingAlpha < 0.004) discard;
        }

        float along = mix(1.0, 0.12, vAlong);
        float alpha = uOpacity * along * facingAlpha;
        if (alpha < 0.004) discard;

        gl_FragColor = vec4(vColor, alpha);
      }
    `,
  })
}

/** Expand each point into a screen-space quad (4 verts + 2 tris). */
export function createStreakGeometry(
  positions: Float32Array,
  colors: Float32Array,
  normals: Float32Array,
  count: number,
): BufferGeometry {
  const vertCount = count * 4
  const pos = new Float32Array(vertCount * 3)
  const col = new Float32Array(vertCount * 3)
  const nrm = new Float32Array(vertCount * 3)
  const uv = new Float32Array(vertCount * 2)
  const index = new Uint32Array(count * 6)

  const corners: Array<[number, number]> = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ]

  for (let i = 0; i < count; i++) {
    const i3 = i * 3
    const base = i * 4
    for (let c = 0; c < 4; c++) {
      const vi = base + c
      const v3 = vi * 3
      const v2 = vi * 2
      pos[v3] = positions[i3]
      pos[v3 + 1] = positions[i3 + 1]
      pos[v3 + 2] = positions[i3 + 2]
      col[v3] = colors[i3]
      col[v3 + 1] = colors[i3 + 1]
      col[v3 + 2] = colors[i3 + 2]
      nrm[v3] = normals[i3]
      nrm[v3 + 1] = normals[i3 + 1]
      nrm[v3 + 2] = normals[i3 + 2]
      uv[v2] = corners[c][0]
      uv[v2 + 1] = corners[c][1]
    }
    const ib = i * 6
    index[ib] = base
    index[ib + 1] = base + 1
    index[ib + 2] = base + 2
    index[ib + 3] = base
    index[ib + 4] = base + 2
    index[ib + 5] = base + 3
  }

  const geo = new BufferGeometry()
  geo.setAttribute('position', new BufferAttribute(pos, 3))
  geo.setAttribute('color', new BufferAttribute(col, 3))
  geo.setAttribute('aNormal', new BufferAttribute(nrm, 3))
  geo.setAttribute('aUv', new BufferAttribute(uv, 2))
  geo.setIndex(new BufferAttribute(index, 1))
  return geo
}

export function createStreakMesh(geometry: BufferGeometry, material: ShaderMaterial): Mesh {
  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  return mesh
}

export function setStreakThreshold(material: ShaderMaterial, threshold: number): void {
  material.uniforms.uThreshold.value = threshold
}

export function setStreakOpacity(material: ShaderMaterial, opacity: number): void {
  material.uniforms.uOpacity.value = opacity
}

export function setStreakWidth(material: ShaderMaterial, widthPx: number): void {
  material.uniforms.uLineWidth.value = Math.max(widthPx, 0.25)
}

export function setStreakBrightness(material: ShaderMaterial, brightness: number): void {
  material.uniforms.uBrightness.value = Math.max(brightness, 0)
}

export function setStreakBackfaceCull(material: ShaderMaterial, enabled: boolean): void {
  material.uniforms.uBackfaceCull.value = enabled ? 1 : 0
}

export function setStreakResolution(material: ShaderMaterial, width: number, height: number): void {
  ;(material.uniforms.uResolution.value as Vector2).set(width, height)
}

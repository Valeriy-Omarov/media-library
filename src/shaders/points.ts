import {
  ShaderMaterial,
  type IUniform,
} from 'three'

export type PointShape = 'circle' | 'square'

export function createPointsMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthTest: true,
    // Mesh depth-prepass owns occlusion; points shouldn't punch holes in it.
    depthWrite: false,
    uniforms: {
      uSizeX: { value: 4 } as IUniform<number>,
      uSizeY: { value: 4 } as IUniform<number>,
      uShape: { value: 0 } as IUniform<number>, // 0 circle, 1 square
      uOpacity: { value: 1 } as IUniform<number>,
      uBrightness: { value: 1.5 } as IUniform<number>,
      uBackfaceCull: { value: 1 } as IUniform<number>,
      // Soft width around silhouette: fade alpha across facing ∈ [-fade, +fade].
      uCullFade: { value: 0.18 } as IUniform<number>,
      // Pull points slightly toward the camera to avoid z-fighting with depth mesh.
      uDepthBias: { value: 0.0015 } as IUniform<number>,
    },
    vertexShader: /* glsl */ `
      attribute vec3 color;
      attribute vec3 aNormal;
      uniform float uSizeX;
      uniform float uSizeY;
      uniform float uDepthBias;
      uniform float uBrightness;
      varying vec3 vColor;
      varying float vFacing;

      void main() {
        vColor = color * uBrightness;

        vec3 worldPos = (modelMatrix * vec4(position, 1.0)).xyz;
        vec3 worldNormal = normalize(mat3(modelMatrix) * aNormal);
        vec3 viewDir = normalize(cameraPosition - worldPos);
        vFacing = dot(worldNormal, viewDir);

        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        // Toward camera in view space (camera looks down -Z).
        mvPosition.z += uDepthBias;

        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = max(uSizeX, uSizeY);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uSizeX;
      uniform float uSizeY;
      uniform float uShape;
      uniform float uOpacity;
      uniform float uBackfaceCull;
      uniform float uCullFade;
      varying vec3 vColor;
      varying float vFacing;

      void main() {
        float facingAlpha = 1.0;
        if (uBackfaceCull > 0.5) {
          float fade = max(uCullFade, 1e-4);
          facingAlpha = smoothstep(-fade, fade, vFacing);
          if (facingAlpha < 0.004) discard;
        }

        vec2 uv = gl_PointCoord - 0.5;
        float maxSize = max(uSizeX, uSizeY);
        float sx = uSizeX / maxSize;
        float sy = uSizeY / maxSize;
        uv.x /= max(sx, 1e-5);
        uv.y /= max(sy, 1e-5);

        if (uShape < 0.5) {
          if (dot(uv, uv) > 0.25) discard;
        } else {
          if (abs(uv.x) > 0.5 || abs(uv.y) > 0.5) discard;
        }

        gl_FragColor = vec4(vColor, uOpacity * facingAlpha);
      }
    `,
  })
}

export function setPointShape(material: ShaderMaterial, shape: PointShape): void {
  material.uniforms.uShape.value = shape === 'circle' ? 0 : 1
}

export function setBackfaceCull(material: ShaderMaterial, enabled: boolean): void {
  material.uniforms.uBackfaceCull.value = enabled ? 1 : 0
}

export function setCullFade(material: ShaderMaterial, fade: number): void {
  material.uniforms.uCullFade.value = Math.max(fade, 0)
}

export function setPointOpacity(material: ShaderMaterial, opacity: number): void {
  material.uniforms.uOpacity.value = opacity
}

export function setPointBrightness(material: ShaderMaterial, brightness: number): void {
  material.uniforms.uBrightness.value = Math.max(brightness, 0)
}

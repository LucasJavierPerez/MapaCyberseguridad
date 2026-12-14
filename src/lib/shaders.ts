/** GLSL sources for the globe. Kept separate so the scene code stays readable. */

export const baseSphereShader = {
  vertex: /* glsl */ `
    varying vec3 vNormalV;
    varying vec3 vViewDir;
    void main() {
      vNormalV = normalize(normalMatrix * normal);
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vViewDir = normalize(-mv.xyz);
      gl_Position = projectionMatrix * mv;
    }
  `,
  fragment: /* glsl */ `
    varying vec3 vNormalV;
    varying vec3 vViewDir;
    void main() {
      float ndv = max(dot(normalize(vNormalV), normalize(vViewDir)), 0.0);
      float rim = pow(1.0 - ndv, 2.6);
      float key = pow(max(dot(normalize(vNormalV), normalize(vec3(-0.45, 0.65, 0.6))), 0.0), 1.6);
      // Literal display-space colours: the base sphere intentionally skips colour-space conversion.
      vec3 deep = vec3(0.016, 0.043, 0.082);
      vec3 lit = vec3(0.045, 0.125, 0.19);
      vec3 col = mix(deep, lit, key) + vec3(0.06, 0.45, 0.42) * rim * 0.55;
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

/** Thin front-facing fresnel shell just above the surface. */
export const rimShader = {
  vertex: baseSphereShader.vertex,
  fragment: /* glsl */ `
    varying vec3 vNormalV;
    varying vec3 vViewDir;
    uniform vec3 uColor;
    void main() {
      float ndv = max(dot(normalize(vNormalV), normalize(vViewDir)), 0.0);
      float f = pow(1.0 - ndv, 3.2);
      gl_FragColor = vec4(uColor, f * 0.65);
      #include <colorspace_fragment>
    }
  `,
};

/** Back-face shell that produces the soft outer atmosphere. */
export const atmosphereShader = {
  vertex: baseSphereShader.vertex,
  fragment: /* glsl */ `
    varying vec3 vNormalV;
    varying vec3 vViewDir;
    uniform vec3 uColor;
    uniform float uNorm;
    void main() {
      float c = dot(normalize(vNormalV), normalize(vViewDir));
      float k = clamp(-c / uNorm, 0.0, 1.0);
      float glow = pow(k, 3.4);
      gl_FragColor = vec4(uColor, glow * 0.7);
      #include <colorspace_fragment>
    }
  `,
};

/** Round glowing point sprites, dimmed towards the limb of the globe. */
export const landPointsShader = {
  vertex: /* glsl */ `
    uniform float uSize;
    uniform float uPixelRatio;
    varying float vFacing;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mv;
      vFacing = dot(normalize(position), normalize(cameraPosition - position));
      gl_PointSize = uSize * uPixelRatio * (3.0 / -mv.z);
    }
  `,
  fragment: /* glsl */ `
    uniform vec3 uColor;
    uniform float uOpacity;
    varying float vFacing;
    void main() {
      float d = length(gl_PointCoord - 0.5);
      float core = smoothstep(0.5, 0.05, d);
      float f = smoothstep(-0.05, 0.65, vFacing);
      gl_FragColor = vec4(uColor, core * core * uOpacity * (0.2 + 0.8 * f));
      #include <colorspace_fragment>
    }
  `,
};

/** Pulsing ring at the base of critical incidents (instanced). */
export const pulseRingShader = {
  vertex: /* glsl */ `
    attribute float aPhase;
    uniform float uTime;
    varying float vAlpha;
    void main() {
      float t = fract(uTime * 0.5 + aPhase);
      float s = 1.0 + t * 3.4;
      vAlpha = (1.0 - t) * (1.0 - t);
      vec4 p = instanceMatrix * vec4(position.x * s, position.y, position.z * s, 1.0);
      gl_Position = projectionMatrix * modelViewMatrix * p;
    }
  `,
  fragment: /* glsl */ `
    uniform vec3 uColor;
    varying float vAlpha;
    void main() {
      gl_FragColor = vec4(uColor, vAlpha * 0.9);
      #include <colorspace_fragment>
    }
  `,
};

/** Glowing moving pulses with per-vertex colour and size (arc travellers, satellites). */
export const travellerShader = {
  vertex: /* glsl */ `
    attribute float aSize;
    attribute float aAlpha;
    attribute vec3 aColor;
    uniform float uPixelRatio;
    varying float vAlpha;
    varying vec3 vColor;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = aSize * uPixelRatio * (3.0 / -mv.z);
      vAlpha = aAlpha;
      vColor = aColor;
    }
  `,
  fragment: /* glsl */ `
    varying float vAlpha;
    varying vec3 vColor;
    void main() {
      float d = length(gl_PointCoord - 0.5);
      float g = smoothstep(0.5, 0.0, d);
      gl_FragColor = vec4(vColor, g * g * vAlpha);
      #include <colorspace_fragment>
    }
  `,
};

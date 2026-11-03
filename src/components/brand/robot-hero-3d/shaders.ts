/**
 * GLSL shaders for the 2.5D depth-displaced robot mesh.
 *
 * Vertex shader: reads depth texture to displace vertices along Z,
 * applies mouse-driven parallax rotation, and passes UVs + worldPosition.
 *
 * Fragment shader: samples the color texture, applies the mask for alpha,
 * adds subtle metallic rim lighting, pulsating eye glow and energy effects.
 */

export const robotVertexShader = /* glsl */ `
  uniform sampler2D uDepthMap;
  uniform float uDepthScale;
  uniform vec2 uMouse;         // normalized mouse position [-1, 1]
  uniform float uTime;
  uniform float uFloatPhase;   // gentle floating motion phase

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vDepth;

  void main() {
    vUv = uv;
    vNormal = normal;

    // Sample depth – white = close, black = far
    float depth = texture2D(uDepthMap, uv).r;
    vDepth = depth;

    // Displace along Z based on depth
    vec3 pos = position;
    pos.z += depth * uDepthScale;

    // Gentle floating motion
    pos.y += sin(uFloatPhase) * 0.008;

    // Mouse-driven subtle perspective shift
    float parallaxStrength = 0.04;
    pos.x += uMouse.x * depth * parallaxStrength;
    pos.y += uMouse.y * depth * parallaxStrength * 0.6;

    vWorldPos = (modelMatrix * vec4(pos, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

export const robotFragmentShader = /* glsl */ `
  uniform sampler2D uColorMap;
  uniform sampler2D uMaskMap;
  uniform vec2 uMouse;
  uniform float uTime;
  uniform float uDissolve;       // 0 = fully visible, 1 = fully dissolved
  uniform vec3 uRimColor;        // orange/red rim light color
  uniform float uRimIntensity;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vDepth;

  // Simplex-style noise for dissolve
  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    vec4 color = texture2D(uColorMap, vUv);
    float mask = texture2D(uMaskMap, vUv).r;

    // Discard fully transparent pixels (outside robot silhouette)
    if (mask < 0.02) discard;

    // Subtle metallic rim lighting based on mouse position
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float rim = 1.0 - max(dot(viewDir, vec3(0.0, 0.0, 1.0)), 0.0);
    rim = pow(rim, 3.0);

    // Mouse-responsive rim direction
    float mouseInfluence = (uMouse.x * 0.3 + 0.5);
    rim *= mix(0.4, 1.0, mouseInfluence);

    // Eye glow region detection (approximate eye area in UV space)
    // The robot's visor/eye is roughly at UV (0.25-0.55, 0.24-0.34)
    vec2 eyeCenter = vec2(0.38, 0.30);
    float eyeDist = length((vUv - eyeCenter) * vec2(1.0, 1.6));
    float eyeGlow = smoothstep(0.18, 0.02, eyeDist);
    float eyePulse = 0.6 + 0.4 * sin(uTime * 1.8);
    vec3 eyeColor = vec3(1.0, 0.15, 0.08); // bright orange-red

    // Combine
    vec3 finalColor = color.rgb;
    finalColor += uRimColor * rim * uRimIntensity * vDepth;
    finalColor += eyeColor * eyeGlow * eyePulse * 0.5;

    // Dissolve effect
    if (uDissolve > 0.001) {
      float noiseVal = noise(vUv * 12.0 + uTime * 0.3);
      noiseVal = noiseVal * 0.5 + vDepth * 0.5; // depth-influenced dissolve
      float dissolveEdge = smoothstep(uDissolve - 0.08, uDissolve, noiseVal);

      // Glowing edge during dissolve
      float edgeGlow = smoothstep(uDissolve - 0.12, uDissolve - 0.04, noiseVal)
                      - smoothstep(uDissolve - 0.04, uDissolve, noiseVal);
      finalColor += uRimColor * edgeGlow * 3.0;

      if (dissolveEdge < 0.01) discard;
      mask *= dissolveEdge;
    }

    // Soft edge feathering
    float alpha = smoothstep(0.02, 0.15, mask);

    gl_FragColor = vec4(finalColor, alpha);
  }
`;

/* ─── Particle system shaders ─── */

export const particleVertexShader = /* glsl */ `
  attribute vec3 aOriginalPos;
  attribute float aRandom;
  attribute float aSize;

  uniform float uTime;
  uniform float uDissolve;
  uniform vec2 uMouse;
  uniform float uPixelRatio;

  varying float vAlpha;
  varying vec3 vColor;

  float hash(float n) {
    return fract(sin(n) * 43758.5453123);
  }

  void main() {
    // Dissolve animation: particles move from original position to scattered position
    float progress = uDissolve;

    // Scattered position – particles flow outward in waves
    float angle = aRandom * 6.28318;
    float radius = 0.5 + aRandom * 1.5;
    float wavePhase = uTime * 0.8 + aRandom * 6.28;

    vec3 scatteredPos = aOriginalPos + vec3(
      cos(angle) * radius * progress + sin(wavePhase) * 0.15,
      sin(angle) * radius * 0.6 * progress + cos(wavePhase * 0.7) * 0.1,
      sin(aRandom * 12.0 + uTime) * 0.3 * progress
    );

    // Interpolate between original and scattered
    vec3 pos = mix(aOriginalPos, scatteredPos, smoothstep(0.0, 1.0, progress));

    // Mouse influence on particles
    pos.x += uMouse.x * 0.02 * (1.0 + progress);
    pos.y += uMouse.y * 0.015 * (1.0 + progress);

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    // Size attenuation
    float size = aSize * uPixelRatio * (200.0 / -mvPosition.z);
    gl_PointSize = max(size, 1.0);

    // Alpha based on dissolve state
    vAlpha = smoothstep(0.0, 0.3, progress) * (1.0 - smoothstep(0.8, 1.0, progress));
    vAlpha *= 0.4 + 0.6 * sin(uTime * 2.0 + aRandom * 6.28) * 0.5 + 0.5;

    // Color: mix between warm orange and white
    float colorMix = hash(aRandom * 100.0);
    vColor = mix(
      vec3(1.0, 0.35, 0.08),  // orange
      vec3(1.0, 0.9, 0.85),   // warm white
      colorMix * 0.6
    );
  }
`;

export const particleFragmentShader = /* glsl */ `
  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    // Circular soft particle
    float dist = length(gl_PointCoord - vec2(0.5));
    if (dist > 0.5) discard;
    float alpha = smoothstep(0.5, 0.1, dist) * vAlpha;

    gl_FragColor = vec4(vColor, alpha);
  }
`;

/* ─── Ambient particle shaders ─── */

export const ambientParticleVertexShader = /* glsl */ `
  attribute float aRandom;
  attribute float aSize;
  attribute vec3 aVelocity;

  uniform float uTime;
  uniform vec2 uMouse;
  uniform float uPixelRatio;

  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    vec3 pos = position;

    // Animate particles drifting
    float t = uTime * 0.3 + aRandom * 100.0;
    pos += aVelocity * mod(t, 20.0);

    // Wrap around bounds
    pos.x = mod(pos.x + 1.5, 3.0) - 1.5;
    pos.y = mod(pos.y + 1.5, 3.0) - 1.5;
    pos.z = mod(pos.z + 0.5, 1.0) - 0.5;

    // Mouse repulsion
    vec2 mouseOffset = pos.xy - uMouse * 0.3;
    float mouseDist = length(mouseOffset);
    float repulsion = smoothstep(0.5, 0.0, mouseDist) * 0.15;
    pos.xy += normalize(mouseOffset + 0.001) * repulsion;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float size = aSize * uPixelRatio * (180.0 / -mvPosition.z);
    gl_PointSize = max(size, 0.8);

    // Twinkling alpha
    vAlpha = 0.15 + 0.25 * sin(uTime * 1.2 + aRandom * 6.28);
    vAlpha *= smoothstep(0.5, 0.3, abs(pos.z)); // fade at z edges

    // Color: subtle orange and white mix
    float cm = fract(sin(aRandom * 543.21) * 12345.6);
    vColor = mix(
      vec3(1.0, 0.4, 0.1),
      vec3(1.0, 1.0, 0.95),
      cm * 0.7
    );
  }
`;

export const ambientParticleFragmentShader = /* glsl */ `
  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    float dist = length(gl_PointCoord - vec2(0.5));
    if (dist > 0.5) discard;
    float alpha = smoothstep(0.5, 0.05, dist) * vAlpha;
    gl_FragColor = vec4(vColor, alpha);
  }
`;

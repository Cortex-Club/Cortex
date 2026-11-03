/**
 * GLSL shaders for the 2.5D depth-displaced robot mesh.
 *
 * Vertex shader: reads depth texture to displace vertices along Z,
 * applies depth displacement, and passes UVs + worldPosition.
 *
 * Fragment shader: samples the color texture, applies the mask for alpha,
 * adds subtle metallic rim lighting, pulsating eye glow and energy effects.
 */

export const atmosphereVertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/** A small procedural smoke and ember field composed behind the robot. */
export const atmosphereFragmentShader = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uProgress;
  uniform float uDark;
  uniform vec2 uFocus;
  varying vec2 vUv;

  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    vec2 uv = vUv;
    vec2 p = uv - uFocus;
    float travel = uProgress * 1.7;
    float time = uTime * 0.12 + travel;
    float cloud = mix(
      noise(uv * vec2(3.0, 4.6) + vec2(time * 0.16, -time * 0.22)),
      noise(uv * vec2(7.0, 8.5) - vec2(time * 0.08, time * 0.12)),
      0.28
    );
    float cloud2 = noise(uv * vec2(5.0, 2.5) + vec2(-time * 0.11, time * 0.18));

    // A broad halo and a torn, slow-moving ribbon place the robot inside a scene.
    float halo = exp(-dot(p * vec2(2.1, 1.45), p * vec2(2.1, 1.45)) * 2.6);
    float ribbonY = uFocus.y + (cloud2 - 0.5) * 0.18 + 0.035 * sin(uv.x * 8.0 + time);
    float ribbonOffset = (uv.y - ribbonY) * 13.0;
    float ribbon = exp(-ribbonOffset * ribbonOffset);
    ribbon *= smoothstep(0.02, 0.3, uv.x) * (1.0 - smoothstep(0.7, 1.0, uv.x));

    // Fine ember points drift with scroll progress rather than following the pointer.
    vec2 grid = uv * vec2(16.0, 12.0) + vec2(time * -0.24, time * 0.08);
    vec2 cell = fract(grid) - 0.5;
    float seed = hash(floor(grid));
    float embers = (1.0 - smoothstep(0.015, 0.07, length(cell))) * step(0.965, seed);
    embers *= 0.45 + 0.55 * sin(uTime * 1.8 + seed * 24.0);

    // Soft ground shadow keeps the cutout from floating over the section background.
    float groundY = (uv.y - (uFocus.y - 0.43)) * 16.0;
    float groundX = (uv.x - uFocus.x) * 2.8;
    float ground = exp(-groundY * groundY - groundX * groundX);
    float haze = halo * (0.12 + cloud * 0.16) + ribbon * 0.16 + embers * 0.16;
    float alpha = clamp(haze * mix(0.68, 1.0, uDark) + ground * 0.22, 0.0, 0.4);

    vec3 emberColor = mix(vec3(0.78, 0.11, 0.055), vec3(0.46, 0.025, 0.012), uDark);
    vec3 smokeColor = mix(vec3(0.22, 0.045, 0.035), vec3(0.09, 0.008, 0.006), uDark);
    vec3 color = mix(smokeColor, emberColor, clamp(0.22 + cloud * 0.48 + ribbon * 0.3, 0.0, 1.0));
    color = mix(color, vec3(0.006, 0.006, 0.008), ground * 0.7);
    color += vec3(1.0, 0.2, 0.08) * embers * 0.45;

    gl_FragColor = vec4(color, alpha);
  }
`;

export const robotVertexShader = /* glsl */ `
  uniform sampler2D uDepthMap;
  uniform float uDepthScale;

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

    vWorldPos = (modelMatrix * vec4(pos, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

export const robotFragmentShader = /* glsl */ `
  uniform sampler2D uColorMap;
  uniform sampler2D uMaskMap;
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
    float sourceMask = texture2D(uMaskMap, vUv).r;
    vec2 frameDistance = min(vUv, vec2(1.0) - vUv);
    float frameFade = smoothstep(0.0, 0.055, frameDistance.x) * smoothstep(0.0, 0.055, frameDistance.y);
    float mask = sourceMask * frameFade;

    // Expand a soft light just beyond the silhouette and fade the source art at its cropped edges.
    vec2 edgeStep = vec2(0.009, 0.01);
    float expandedMask = max(
      max(texture2D(uMaskMap, vUv + vec2(edgeStep.x, 0.0)).r, texture2D(uMaskMap, vUv - vec2(edgeStep.x, 0.0)).r),
      max(texture2D(uMaskMap, vUv + vec2(0.0, edgeStep.y)).r, texture2D(uMaskMap, vUv - vec2(0.0, edgeStep.y)).r)
    );
    float contour = clamp(expandedMask - sourceMask, 0.0, 1.0) * frameFade;

    if (mask < 0.02) {
      float edgeAlpha = contour * 0.2;
      if (edgeAlpha < 0.008) discard;
      gl_FragColor = vec4(vec3(1.0, 0.045, 0.018), edgeAlpha);
      return;
    }

    // Fixed metallic rim light keeps the cutout grounded in the shared scene.
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float rim = 1.0 - max(dot(viewDir, vec3(0.0, 0.0, 1.0)), 0.0);
    rim = pow(rim, 3.0);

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

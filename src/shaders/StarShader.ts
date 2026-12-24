/**
 * Dual-mode 3D Instanced Sphere shader:
 *  - uNeuralMode = 0.0: Luminous Galactic Star Orb
 *  - uNeuralMode = 1.0: Bio-Luminescent Neuron Soma (glowing nucleus + translucent membrane + organic pulse)
 * Smoothly morphs between both styles while preserving vivid Obsidian Graph View tag colors.
 */
export const SPHERE_STAR_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aColor;
  attribute float aPhase;
  attribute float aImportance;
  attribute float aBirthTime;
  attribute float aFocus;

  uniform float uTime;
  uniform float uTimeline;
  uniform float uHasFocus;
  uniform float uNeuralMode;
  uniform float uSynapseSpeed;

  varying vec3 vColor;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  varying float vAlpha;
  varying float vEnergy;
  varying float vFocus;
  varying float vSynapseFire;

  void main() {
    vColor = aColor;
    vFocus = aFocus;

    float isPresent = step(0.999, uTimeline);
    float age = uTimeline - aBirthTime;
    if (age < 0.0 && isPresent < 0.5) {
      vAlpha = 0.0;
      vEnergy = 0.0;
      vSynapseFire = 0.0;
      vNormalView = vec3(0.0, 0.0, 1.0);
      vViewPos = vec3(0.0, 0.0, 1.0);
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }

    float birthScale = mix(smoothstep(0.0, 0.022, age), 1.0, isPresent);
    float supernova = exp(-max(0.0, age) * 38.0) * step(age, 0.14) * (1.0 - isPresent);

    float pulse = 0.92 + 0.08 * sin(uTime * (1.2 + aPhase * 1.7) + aPhase * 6.28318);

    // Periodic bio-electric neuron firing spike in Neural mode
    float fireCycle = fract(uTime * (0.22 + aImportance * 0.25) * uSynapseSpeed + aPhase * 4.7);
    float fireSpike = exp(-fireCycle * 18.0) * uNeuralMode;
    vSynapseFire = fireSpike;

    float focusScale = aFocus > 1.5 ? 1.28 : (aFocus > 0.5 ? 1.08 : mix(1.0, 0.78, uHasFocus));
    float finalScale = birthScale * focusScale * (1.0 + supernova * 0.7 + fireSpike * 0.14);

    // Subtle organic cellular membrane undulation in Neural mode
    vec3 organicPos = position;
    if (uNeuralMode > 0.01) {
      float wave = sin(position.x * 4.5 + uTime * 2.1 + aPhase * 6.28)
                 * cos(position.y * 4.5 - uTime * 1.7 + aPhase * 3.14)
                 * sin(position.z * 4.5 + uTime * 1.9);
      organicPos += normal * (wave * 0.065 * uNeuralMode);
    }

    vAlpha = birthScale * mix(1.0, aFocus > 0.5 ? 1.0 : 0.18, uHasFocus);
    vEnergy = pulse * (1.0 + supernova * 2.2) * (aFocus > 1.5 ? 1.35 : 1.0);

    vec4 localPos = vec4(organicPos * finalScale, 1.0);
    vec4 mvPosition = modelViewMatrix * instanceMatrix * localPos;
    vViewPos = -mvPosition.xyz;
    vNormalView = normalize(normalMatrix * mat3(instanceMatrix) * normal);

    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const SPHERE_STAR_FRAGMENT_SHADER = /* glsl */ `
  uniform float uNeuralMode;

  varying vec3 vColor;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  varying float vAlpha;
  varying float vEnergy;
  varying float vFocus;
  varying float vSynapseFire;

  void main() {
    if (vAlpha <= 0.01) discard;

    vec3 N = normalize(vNormalView);
    vec3 V = normalize(vViewPos);
    float ndotv = clamp(dot(N, V), 0.0, 1.0);

    // --- 1. GALAXY STAR ORB SHADING ---
    float coreGlow = pow(ndotv, 1.6);
    float rim = pow(1.0 - ndotv, 2.4);
    vec3 lightDir = normalize(vec3(0.45, 0.65, 0.75));
    float spec = pow(max(dot(N, lightDir), 0.0), 12.0) * 0.28;

    vec3 innerTint = mix(vColor, vec3(1.0, 0.99, 0.97), 0.34 * coreGlow + spec);
    vec3 rimTint = vColor * 1.45 + vec3(0.08);
    vec3 galaxyCol = mix(innerTint, rimTint, rim * 0.55);
    float galaxyDrive = (0.95 + coreGlow * 0.42 + rim * 0.35 + (vFocus > 1.5 ? 0.3 : 0.0)) * vEnergy;
    vec3 finalGalaxy = galaxyCol * galaxyDrive;

    // --- 2. BIO-LUMINESCENT NEURON SOMA SHADING ---
    // Distinct glowing cell nucleus at center + translucent dark cytoplasm + electric Fresnel membrane
    float nucleus = pow(ndotv, 4.8);
    float membrane = pow(1.0 - ndotv, 1.75);
    float cytoplasm = (1.0 - nucleus) * (1.0 - membrane);

    vec3 bioCore = mix(vColor * 1.35, vec3(0.95, 0.99, 1.0), 0.55 + vSynapseFire * 0.4);
    vec3 bioBody = vColor * 0.42;
    vec3 bioMembrane = vColor * 1.65 + vec3(0.10, 0.16, 0.22);

    vec3 neuralCol = bioBody * cytoplasm + bioCore * nucleus * 1.45 + bioMembrane * membrane * 1.35;
    float neuralDrive = (0.92 + vSynapseFire * 0.85 + (vFocus > 1.5 ? 0.42 : 0.0)) * vEnergy;
    vec3 finalNeural = neuralCol * neuralDrive;

    vec3 blended = mix(finalGalaxy, finalNeural, uNeuralMode);
    gl_FragColor = vec4(blended, vAlpha);
  }
`;

/**
 * Perfectly circular radial atmospheric corona / synaptic soma glow.
 */
export const HALO_VERTEX_SHADER = /* glsl */ `
  attribute float aSize;
  attribute vec3 aColor;
  attribute float aPhase;
  attribute float aBirthTime;
  attribute float aFocus;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uScale;
  uniform float uTimeline;
  uniform float uSizeScale;
  uniform float uHasFocus;
  uniform float uNeuralMode;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vColor = aColor;

    float isPresent = step(0.999, uTimeline);
    float age = uTimeline - aBirthTime;
    if (age < 0.0 && isPresent < 0.5) {
      vAlpha = 0.0;
      gl_PointSize = 0.0;
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }

    float birthIn = mix(smoothstep(0.0, 0.025, age), 1.0, isPresent);
    float supernova = exp(-max(0.0, age) * 38.0) * step(age, 0.14) * (1.0 - isPresent);
    float twinkle = 0.88 + 0.12 * sin(uTime * (1.1 + aPhase * 1.6) + aPhase * 6.28318);
    float focusAlpha = mix(1.0, aFocus > 0.5 ? 1.0 : 0.10, uHasFocus);
    float focusScale = aFocus > 1.5 ? 1.45 : (aFocus > 0.5 ? 1.15 : mix(1.0, 0.7, uHasFocus));

    // Slightly tighter, softer synaptic aura in Neural mode
    float modeAlpha = mix(0.42, 0.30, uNeuralMode);
    float modeScale = mix(1.0, 0.82, uNeuralMode);

    vAlpha = birthIn * focusAlpha * twinkle * (modeAlpha + supernova * 0.65);

    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    float dist = max(16.0, -mvPosition.z);

    float computed = aSize * uSizeScale * focusScale * modeScale * (1.0 + supernova * 1.2);
    gl_PointSize = clamp(computed * uPixelRatio * (uScale / dist), 4.0, 160.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const HALO_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    if (vAlpha <= 0.004) discard;

    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv) * 2.0;
    if (d >= 1.0) discard;

    float edgeFade = smoothstep(0.96, 0.0, d);
    float glow = pow(edgeFade, 2.8);

    gl_FragColor = vec4(vColor * glow * 1.1, glow * vAlpha);
  }
`;

/**
 * Strictly circular background stars (dim softly into micro-particles in Neural mode).
 */
export const BG_STAR_VERTEX_SHADER = /* glsl */ `
  attribute float aSize;
  attribute vec3 aColor;
  attribute float aPhase;

  uniform float uTime;
  uniform float uPixelRatio;

  varying vec3 vColor;
  varying float vTwinkle;

  void main() {
    vColor = aColor;
    vTwinkle = 0.55 + 0.45 * sin(uTime * (0.4 + aPhase * 0.9) + aPhase * 6.28318);
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp(aSize * uPixelRatio * (520.0 / max(100.0, -mvPosition.z)), 2.0, 6.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const BG_STAR_FRAGMENT_SHADER = /* glsl */ `
  uniform float uNeuralMode;

  varying vec3 vColor;
  varying float vTwinkle;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv) * 2.0;
    if (d >= 1.0) discard;
    float circle = smoothstep(1.0, 0.15, d);
    float opacity = mix(0.78, 0.18, uNeuralMode);
    gl_FragColor = vec4(vColor, circle * circle * vTwinkle * opacity);
  }
`;

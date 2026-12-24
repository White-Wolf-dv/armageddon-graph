export const EDGE_VERTEX_SHADER = /* glsl */ `
  attribute float aProgress;
  attribute float aHighlight;
  attribute float aBirthTime;
  attribute float aSeed;
  attribute vec3 aCurveOffset;

  uniform float uTime;
  uniform float uTimeline;
  uniform float uNeuralMode;

  varying float vProgress;
  varying float vHighlight;
  varying float vVisible;
  varying float vSeed;

  void main() {
    vProgress = aProgress;
    vHighlight = aHighlight;
    vSeed = aSeed;
    float isPresent = step(0.999, uTimeline);
    vVisible = mix(smoothstep(aBirthTime, aBirthTime + 0.025, uTimeline), 1.0, isPresent);

    // Smoothly morph straight galactic lines into curved organic nerve axons
    float arc = 4.0 * aProgress * (1.0 - aProgress);
    vec3 displaced = position + aCurveOffset * (arc * uNeuralMode);

    // Subtle living nerve-fiber undulation in Neural mode (anchored cleanly at both ends)
    if (uNeuralMode > 0.01) {
      float sway = sin(uTime * 1.4 + aProgress * 6.28318 + aSeed * 19.0) * 1.25 * arc * uNeuralMode;
      displaced.y += sway;
    }

    gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
  }
`;

export const EDGE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uEdgeColor;
  uniform vec3 uPulseColor;
  uniform float uHasFocus;
  uniform float uEdgeOpacity;
  uniform float uNeuralMode;
  uniform float uSynapseSpeed;
  uniform float uIntroAlpha;

  varying float vProgress;
  varying float vHighlight;
  varying float vVisible;
  varying float vSeed;

  void main() {
    if (vVisible <= 0.005 || uIntroAlpha <= 0.005 || (uEdgeOpacity <= 0.002 && vHighlight < 0.5 && uNeuralMode < 0.05)) discard;

    // In Neural mode, axons remain organically visible with electric myelin sheen
    float neuralBase = max(uEdgeOpacity * 1.45, 0.16);
    float baseIdle = mix(uEdgeOpacity, neuralBase, uNeuralMode);
    float idleOpacity = mix(baseIdle, baseIdle * 0.15, uHasFocus);
    float activeOpacity = max(0.62, baseIdle * 1.9);
    float baseAlpha = mix(idleOpacity, activeOpacity, vHighlight);

    // Traveling light wave (Galaxy) -> rapid electric Action Potential spark (Neural)
    float baseSpeed = mix(0.18, 0.72, vHighlight);
    float neuralSpeed = mix(0.38, 1.15, vHighlight) * uSynapseSpeed;
    float speed = mix(baseSpeed, neuralSpeed, uNeuralMode);

    float wave = fract(vProgress - uTime * speed + vSeed * 3.17);
    float galaxyPulse = smoothstep(0.76, 0.95, wave) * (1.0 - smoothstep(0.95, 1.0, wave));

    // Sharp bi-phasic synaptic spark with glowing tail
    float sparkHead = smoothstep(0.84, 0.96, wave) * (1.0 - smoothstep(0.96, 1.0, wave));
    float sparkTail = smoothstep(0.55, 0.94, wave) * (1.0 - step(0.96, wave)) * 0.45;
    float neuralPulse = sparkHead * 1.55 + sparkTail;

    float pulse = mix(galaxyPulse, neuralPulse, uNeuralMode);

    // Secondary opposing dendrite signal on highlighted nerves
    float reverseWave = fract(1.0 - vProgress - uTime * neuralSpeed * 0.78 + vSeed * 7.3);
    float reverseSpark = smoothstep(0.86, 0.97, reverseWave) * (1.0 - smoothstep(0.97, 1.0, reverseWave));
    pulse += reverseSpark * uNeuralMode * mix(0.18, 0.85, vHighlight);

    float endFade = smoothstep(0.0, 0.06, vProgress) * smoothstep(0.0, 0.06, 1.0 - vProgress);

    float idleBoost = mix(uEdgeOpacity * 0.7, 0.72, uNeuralMode);
    float pulseBoost = pulse * mix(idleBoost, 1.45, vHighlight);

    vec3 nerveTint = mix(uEdgeColor, vec3(0.32, 0.88, 1.0), 0.35 * uNeuralMode);
    vec3 sparkTint = mix(uPulseColor, vec3(0.92, 0.99, 1.0), 0.5 * uNeuralMode);
    vec3 color = mix(nerveTint, sparkTint, clamp(pulse * 0.88 + vHighlight * 0.28, 0.0, 1.0));

    float alpha = (baseAlpha + pulseBoost * 0.6) * endFade * vVisible * uIntroAlpha;
    gl_FragColor = vec4(color * (1.0 + pulseBoost), clamp(alpha, 0.0, 0.98));
  }
`;

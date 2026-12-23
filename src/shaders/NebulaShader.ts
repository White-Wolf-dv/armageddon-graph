export const NEBULA_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const NEBULA_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uSeed;

  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);

    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));

    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float value = 0.0;
    float amplitude = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      value += amplitude * noise(p);
      p = rot * p * 2.05 + vec2(1.7, 9.2);
      amplitude *= 0.5;
    }
    return value;
  }

  void main() {
    vec2 centered = (vUv - 0.5) * 2.0;
    float dist = length(centered);
    if (dist >= 1.0) discard;

    float radialMask = pow(max(0.0, 1.0 - dist), 2.35);

    vec2 p = centered * 2.1 + vec2(uSeed * 13.7, uSeed * 7.3);
    float t = uTime * 0.035;

    vec2 warp = vec2(fbm(p + vec2(t, -t * 0.6)), fbm(p + vec2(-t * 0.7, t)));
    float cloud = fbm(p + warp * 1.15);

    float wisps = smoothstep(0.22, 0.85, cloud);
    float alpha = wisps * radialMask * uOpacity;

    vec3 col = mix(uColor, uColor * 1.35 + vec3(0.06, 0.06, 0.09), wisps * 0.42);
    gl_FragColor = vec4(col, alpha);
  }
`;

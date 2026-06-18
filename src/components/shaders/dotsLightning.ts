export const FRAGMENT_SHADER = `
precision mediump float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float speed = 1.0;
const float brightness = 1.5;
const float dotSize = 1.0;
const float gridDensity = 1.0;
const float patternScale = 1.0;
const float vignette = 1.0;
const vec3 tint = vec3(0.7, 0.8, 1.0);
const vec3 background = vec3(0.01, 0.01, 0.03);

float hash(float n) {
  return fract(sin(n) * 43758.5453123);
}

float hash2(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

// Transparent-background support: when transparentBg is enabled, the
// background is dropped and the effect is emitted with premultiplied alpha
// so it composites over whatever sits behind the canvas. When disabled this
// is a no-op and the original opaque output is preserved exactly.
vec4 composite(vec3 color) {
  if (transparentBg < 0.5) return vec4(color, 1.0);
  vec3 fg = max(color - background, 0.0);
  float a = clamp(max(max(fg.r, fg.g), fg.b), 0.0, 1.0);
  return vec4(fg, a);
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution.xy;
  vec2 aspect = vec2(u_resolution.x / u_resolution.y, 1.0);
  vec2 pos = uv * aspect;

  float gridSize = 40.0 * gridDensity * patternScale;
  vec2 gridPos = pos * gridSize;
  vec2 cell = floor(gridPos);
  vec2 cellUV = fract(gridPos) - 0.5;

  float dist = length(cellUV);
  float radius = 0.15 * dotSize;
  float mask = smoothstep(radius, radius - 0.05, dist);

  // Lightning bolts
  float t = u_time * speed;
  float lightning = 0.0;

  for (int i = 0; i < 5; i++) {
    float fi = float(i);

    // Each bolt has a quantized lifetime
    float boltTime = floor(t * 3.0 + fi * 1.7);
    float boltLife = fract(t * 3.0 + fi * 1.7);

    // Flicker: bolt visible only during first part of its life
    float flicker = smoothstep(1.0, 0.0, boltLife) * step(0.0, 0.7 - boltLife + 0.3 * hash(boltTime + fi * 100.0));

    // Random bolt origin and angle
    float originX = hash(boltTime * 13.0 + fi * 7.0);
    float originY = hash(boltTime * 17.0 + fi * 11.0);
    vec2 origin = vec2(originX, originY) * aspect;

    float boltAngle = hash(boltTime * 23.0 + fi * 3.0) * 6.2831853;
    vec2 dir = vec2(cos(boltAngle), sin(boltAngle));
    vec2 perp = vec2(-dir.y, dir.x);

    // Project position onto bolt direction
    vec2 delta = pos - origin;
    float along = dot(delta, dir);
    float across = dot(delta, perp);

    // Zigzag path: jagged offset based on position along bolt
    float segments = 20.0;
    float segPos = along * segments;
    float segIndex = floor(segPos);
    float segFract = fract(segPos);

    float offset1 = (hash(segIndex * 3.7 + boltTime * 5.0 + fi) - 0.5) * 0.08;
    float offset2 = (hash((segIndex + 1.0) * 3.7 + boltTime * 5.0 + fi) - 0.5) * 0.08;
    float zigzag = mix(offset1, offset2, segFract);

    // Distance from pixel to bolt path
    float boltDist = abs(across - zigzag);

    // Sharp falloff
    float boltIntensity = exp(-boltDist * boltDist * 200.0);

    // Only show bolt in forward direction and limit length
    float boltLength = 0.3 + 0.4 * hash(boltTime + fi * 50.0);
    boltIntensity *= smoothstep(-0.02, 0.05, along) * smoothstep(boltLength, boltLength * 0.7, along);

    // Flicker intensity per bolt
    float flickerIntensity = 0.5 + 0.5 * hash(boltTime * 31.0 + fi * 19.0);

    lightning += boltIntensity * flicker * flickerIntensity;

    // Branching: add a secondary branch
    float branchStart = 0.1 + 0.15 * hash(boltTime * 41.0 + fi);
    if (along > branchStart && along < boltLength * 0.9) {
      float branchAngle = (hash(boltTime * 53.0 + fi) - 0.5) * 1.2;
      vec2 branchDir = vec2(cos(boltAngle + branchAngle), sin(boltAngle + branchAngle));
      vec2 branchPerp = vec2(-branchDir.y, branchDir.x);

      vec2 branchDelta = pos - (origin + dir * branchStart);
      float branchAlong = dot(branchDelta, branchDir);
      float branchAcross = dot(branchDelta, branchPerp);

      float branchSegPos = branchAlong * segments * 1.5;
      float branchSegIndex = floor(branchSegPos);
      float branchSegFract = fract(branchSegPos);

      float bOffset1 = (hash(branchSegIndex * 5.1 + boltTime * 7.0 + fi) - 0.5) * 0.05;
      float bOffset2 = (hash((branchSegIndex + 1.0) * 5.1 + boltTime * 7.0 + fi) - 0.5) * 0.05;
      float branchZigzag = mix(bOffset1, bOffset2, branchSegFract);

      float branchDist = abs(branchAcross - branchZigzag);
      float branchIntensity = exp(-branchDist * branchDist * 200.0);

      float branchLength = 0.1 + 0.1 * hash(boltTime * 67.0 + fi);
      branchIntensity *= smoothstep(-0.01, 0.02, branchAlong) * smoothstep(branchLength, branchLength * 0.5, branchAlong);

      lightning += branchIntensity * flicker * flickerIntensity * 0.6;
    }
  }

  // Ambient glow
  float glow = lightning * 0.3;

  // Combine: dot color influenced by lightning
  vec3 dotColor = background + tint * lightning * brightness;
  vec3 glowColor = tint * glow * 0.5;

  vec3 color = background + glowColor;
  color = mix(color, dotColor, mask);

  // Vignette
  vec2 vigUV = uv - 0.5;
  float vig = 1.0 - dot(vigUV, vigUV) * vignette * 1.5;
  color *= vig;

  gl_FragColor = composite(color);
}
`;

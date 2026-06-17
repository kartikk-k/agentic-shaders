export const FRAGMENT_SHADER = `
precision mediump float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float speed = 1.0;
const float brightness = 1.3;
const vec3 tint = vec3(0.3, 0.6, 1.0);
const vec3 background = vec3(0.01, 0.01, 0.03);
const float dotSize = 1.0;
const float gridDensity = 1.0;
const float patternScale = 1.0;
const float vignette = 1.0;

float hash(vec2 p) {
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
  vec2 coords = uv * aspect;

  float t = u_time * speed;

  // Hex grid parameters
  float hexW = 0.08 / gridDensity * patternScale;
  float hexH = hexW * 0.866; // sqrt(3)/2

  // Determine hex row and column
  float row = floor(coords.y / hexH);
  float offset = mod(row, 2.0) * 0.5 * hexW; // offset every other row by half spacing
  float col = floor((coords.x + offset) / hexW);

  // Hex center
  vec2 hexCenter = vec2(col * hexW - offset + hexW * 0.5, row * hexH + hexH * 0.5);

  // Distance to hex center for dot mask
  float dist = length(coords - hexCenter);
  float dotRadius = hexW * 0.3 * dotSize;
  float dot = smoothstep(dotRadius, dotRadius * 0.6, dist);

  // Hex edge detection: distance to nearest hex boundary for outline glow
  float edgeDist = min(
    min(abs(coords.x - (col * hexW - offset)), abs(coords.x - ((col + 1.0) * hexW - offset))),
    min(abs(coords.y - row * hexH), abs(coords.y - (row + 1.0) * hexH))
  );
  float edgeGlow = smoothstep(0.003, 0.0, edgeDist) * 0.15;

  // Activation wave: radial wave from center, lights up hexes as it passes
  vec2 center = aspect * 0.5;
  float hexDist = length(hexCenter - center);
  float waveR = mod(t * 0.8, 3.0);
  float active = smoothstep(waveR + 0.3, waveR, hexDist) * smoothstep(waveR - 1.0, waveR - 0.5, hexDist);

  // Per-hex random brightness variation from hash
  float randBright = hash(vec2(col, row)) * 0.5 + 0.5;

  // Combine
  float intensity = dot * active * randBright * brightness;
  vec3 color = background + tint * intensity + vec3(edgeGlow) * active;

  // Vignette
  float vig = 1.0 - length(uv - 0.5) * vignette * 1.2;
  vig = clamp(vig, 0.0, 1.0);
  color *= vig;

  gl_FragColor = composite(color);
}
`;

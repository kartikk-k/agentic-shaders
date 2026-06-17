export const FRAGMENT_SHADER = `
precision mediump float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float speed = 1.0;
const float brightness = 1.3;
const vec3 tint = vec3(0.9, 0.7, 0.4);
const vec3 background = vec3(0.02, 0.01, 0.02);
const float dotSize = 1.0;
const float gridDensity = 1.0;
const float patternScale = 1.0;
const float vignette = 1.0;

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
  vec2 pos = (uv - 0.5) * aspect * 2.0;

  float t = u_time * speed;

  // Grid setup
  float gridSize = 30.0 * gridDensity;
  vec2 gridPos = pos * gridSize * patternScale;
  vec2 cell = floor(gridPos) + 0.5;
  vec2 localPos = fract(gridPos) - 0.5;

  // Cell center in world space
  vec2 cellWorld = cell / (gridSize * patternScale);

  // Distance from center for this cell
  float r = length(cellWorld);

  // Keplerian rotation: inner dots rotate faster
  float rotAngle = t / (r + 0.3);

  // Rotate the cell position around center
  vec2 rotatedCell;
  rotatedCell.x = cellWorld.x * cos(rotAngle) - cellWorld.y * sin(rotAngle);
  rotatedCell.y = cellWorld.x * sin(rotAngle) + cellWorld.y * cos(rotAngle);

  // Spiral arm brightness in rotated space
  float armAngle = atan(rotatedCell.y, rotatedCell.x);
  float bright = pow(sin(armAngle * 2.0 + r * 3.0) * 0.5 + 0.5, 2.0);

  // Fade with distance
  bright *= exp(-r * 0.4) + 0.1;

  // Bright core
  bright += exp(-r * r * 8.0) * 0.6;

  bright *= brightness;

  // Dot rendering
  float dotRadius = 0.35 * dotSize;
  float dist = length(localPos);
  float dot = smoothstep(dotRadius, dotRadius - 0.1, dist);

  // Final color
  vec3 color = background + tint * bright * dot;

  // Vignette
  float vig = 1.0 - length(uv - 0.5) * vignette;
  vig = clamp(vig, 0.0, 1.0);
  color *= vig;

  gl_FragColor = composite(color);
}
`;

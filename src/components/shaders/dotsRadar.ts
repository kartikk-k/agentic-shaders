export const FRAGMENT_SHADER = `
precision mediump float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float speed = 1.0;
const float brightness = 1.3;
const vec3 tint = vec3(0.2, 1.0, 0.4);
const vec3 background = vec3(0.01, 0.02, 0.01);
const float dotSize = 1.0;
const float gridDensity = 1.0;
const float patternScale = 1.0;
const float vignette = 1.0;

const float PI = 3.14159265359;
const float TWO_PI = 6.28318530718;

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
  vec2 center = (gl_FragCoord.xy - u_resolution.xy * 0.5) / min(u_resolution.x, u_resolution.y);
  center *= patternScale;

  float t = u_time;

  // Dot grid setup
  float gridScale = 40.0 * gridDensity;
  vec2 gridUV = center * gridScale;
  vec2 cellID = floor(gridUV);
  vec2 cellUV = fract(gridUV) - 0.5;

  // Dot mask
  float dist = length(cellUV);
  float dotRadius = 0.08 * dotSize;
  float dot = smoothstep(dotRadius, dotRadius - 0.03, dist);

  // Cell polar coordinates
  vec2 cellCenter = (cellID + 0.5) / gridScale;
  float r = length(cellCenter);
  float cellAngle = atan(cellCenter.y, cellCenter.x);

  // Sweep line
  float sweepAngle = t * speed * 1.2;
  float angleDiff = mod(cellAngle - sweepAngle + PI, TWO_PI) - PI;
  float sweep = exp(-angleDiff * angleDiff * 20.0) * smoothstep(0.6, 0.0, abs(angleDiff));

  // Trail behind sweep that fades
  float trailAngle = mod(sweepAngle - cellAngle + PI, TWO_PI) - PI;
  float trail = 0.0;
  if (trailAngle > 0.0 && trailAngle < 2.0) {
    trail = (1.0 - trailAngle / 2.0) * 0.3;
  }

  // Concentric rings
  float rings = smoothstep(0.02, 0.005, abs(mod(r * 5.0, 1.0) - 0.5));

  // Random blips
  float blipHash = hash(cellID);
  float blipThreshold = 0.85;
  float blip = 0.0;
  if (blipHash > blipThreshold) {
    float blipAngle = hash(cellID + 100.0) * TWO_PI;
    float timeSinceSweep = mod(t * speed * 1.2 - blipAngle + PI, TWO_PI);
    blip = smoothstep(3.0, 0.0, timeSinceSweep) * smoothstep(0.0, 0.1, timeSinceSweep);
    blip *= step(0.1, r);
  }

  // Cross-hair lines at 0/90/180/270
  float crossH = smoothstep(0.015, 0.005, abs(cellCenter.y)) * 0.4;
  float crossV = smoothstep(0.015, 0.005, abs(cellCenter.x)) * 0.4;
  float crosshair = max(crossH, crossV);

  // Combine
  float intensity = sweep + trail + rings * 0.3 + blip * 1.5 + crosshair;
  intensity *= dot;
  intensity *= brightness;

  // Vignette
  float vig = 1.0 - length(center) * vignette * 0.7;
  vig = clamp(vig, 0.0, 1.0);
  intensity *= vig;

  // Outer boundary fade
  float boundary = smoothstep(0.55, 0.45, r);
  intensity *= boundary;

  vec3 color = background + tint * intensity;

  gl_FragColor = composite(color);
}
`;

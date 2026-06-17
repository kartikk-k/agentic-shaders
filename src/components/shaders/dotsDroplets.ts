export const FRAGMENT_SHADER = `
precision mediump float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float speed = 1.0;
const float brightness = 1.3;
const vec3 tint = vec3(0.3, 0.6, 0.9);
const vec3 background = vec3(0.01, 0.02, 0.04);
const float dotSize = 1.0;
const float gridDensity = 1.0;
const float patternScale = 1.0;
const float vignette = 1.0;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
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
  float aspect = u_resolution.x / u_resolution.y;
  vec2 coord = uv * vec2(aspect, 1.0);

  float t = u_time * speed;

  // Grid
  float gridSize = 40.0 * gridDensity;
  vec2 gridUV = coord * gridSize * patternScale;
  vec2 cell = floor(gridUV);
  vec2 frac_pos = fract(gridUV) - 0.5;

  // Dot mask
  float dist = length(frac_pos);
  float radius = 0.3 * dotSize;
  float mask = smoothstep(radius, radius - 0.05, dist);

  // Droplet sources - 4 ripple centers
  vec2 center1 = vec2(
    0.5 * aspect + 0.3 * sin(t * 0.7 + 1.0),
    0.5 + 0.3 * cos(t * 0.5 + 2.0)
  );
  vec2 center2 = vec2(
    0.5 * aspect + 0.25 * cos(t * 0.6 + 3.0),
    0.5 + 0.25 * sin(t * 0.8 + 4.0)
  );
  vec2 center3 = vec2(
    0.5 * aspect + 0.35 * sin(t * 0.4 + 5.0),
    0.5 + 0.2 * cos(t * 0.9 + 6.0)
  );
  vec2 center4 = vec2(
    0.5 * aspect + 0.2 * cos(t * 0.5 + 7.0),
    0.5 + 0.35 * sin(t * 0.6 + 8.0)
  );

  // Calculate ripples from each source
  float d1 = length(coord - center1);
  float d2 = length(coord - center2);
  float d3 = length(coord - center3);
  float d4 = length(coord - center4);

  float ripple1 = sin(d1 * 20.0 - t * 4.0) * exp(-d1 * 0.5);
  float ripple2 = sin(d2 * 20.0 - t * 4.0) * exp(-d2 * 0.5);
  float ripple3 = sin(d3 * 20.0 - t * 4.0) * exp(-d3 * 0.5);
  float ripple4 = sin(d4 * 20.0 - t * 4.0) * exp(-d4 * 0.5);

  // Sum and shape ripples
  float rippleSum = ripple1 + ripple2 + ripple3 + ripple4;
  float pattern = pow(abs(rippleSum), 1.5);

  // Color
  vec3 color = background + tint * pattern * brightness;

  // Apply dot mask
  color *= mask;

  // Vignette
  vec2 vigUV = uv - 0.5;
  float vig = 1.0 - dot(vigUV, vigUV) * vignette;
  color *= vig;

  gl_FragColor = composite(color);
}
`;

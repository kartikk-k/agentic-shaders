export const FRAGMENT_SHADER = `
precision mediump float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float speed = 1.0;
const float brightness = 1.2;
const vec3 tint = vec3(0.2, 0.8, 0.9);
const vec3 background = vec3(0.02, 0.02, 0.04);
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
    float aspect = u_resolution.x / u_resolution.y;
    vec2 pos = uv;
    pos.x *= aspect;

    float t = u_time * speed;

    float grid = 0.018 / gridDensity;
    vec2 cell = floor(pos / grid) * grid + grid * 0.5;
    vec2 offset = pos - cell;
    float dist = length(offset);
    float radius = grid * 0.3 * dotSize;
    float mask = smoothstep(radius, radius * 0.6, dist);

    float wave1 = sin((cell.x + cell.y) * 8.0 * patternScale + t * 2.0) * 0.5 + 0.5;
    float wave2 = sin((cell.x - cell.y) * 6.0 * patternScale - t * 1.5) * 0.5 + 0.5;
    float wave3 = sin(cell.x * 10.0 * patternScale + t * 1.0) * 0.5 + 0.5;

    float bright = wave1 * 0.4 + wave2 * 0.35 + wave3 * 0.25;
    bright = pow(bright, 2.0);
    bright *= brightness;

    // Vignette
    vec2 vc = uv - 0.5;
    float vig = 1.0 - dot(vc, vc) * vignette * 2.0;
    vig = clamp(vig, 0.0, 1.0);

    vec3 color = mix(background, tint * bright, mask);
    color *= vig;

    gl_FragColor = composite(color);
}
`;

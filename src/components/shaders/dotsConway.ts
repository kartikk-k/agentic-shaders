export const FRAGMENT_SHADER = `
precision mediump float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float speed = 1.0;
const float brightness = 1.3;
const vec3 tint = vec3(0.3, 1.0, 0.5);
const vec3 background = vec3(0.01, 0.02, 0.02);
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
    vec2 pos = uv * aspect;

    float t = u_time;

    float grid = 0.02 / gridDensity;
    vec2 cell = pos * patternScale;
    vec2 cellId = floor(cell / grid + 0.5);
    vec2 cellCenter = cellId * grid;
    vec2 diff = cell - cellCenter;
    float dist = length(diff);
    float mask = smoothstep(grid * 0.4 * dotSize, grid * 0.2 * dotSize, dist);

    float genSpeed = speed * 0.25;
    float generation = floor(t * genSpeed);
    float cellState = hash(cellId + generation * 0.1);
    float alive = step(0.55, cellState);

    float nextState = hash(cellId + (generation + 1.0) * 0.1);
    float nextAlive = step(0.55, nextState);
    float genFrac = fract(t * genSpeed);
    // Smooth full-cycle fade: ease in and out over the entire period
    float transition = smoothstep(0.0, 1.0, genFrac);
    float bright = mix(alive, nextAlive, transition);

    // Neighbor glow
    float n1 = hash(cellId + vec2(1.0, 0.0) + generation * 0.1) > 0.55 ? 1.0 : 0.0;
    float n2 = hash(cellId + vec2(-1.0, 0.0) + generation * 0.1) > 0.55 ? 1.0 : 0.0;
    float n3 = hash(cellId + vec2(0.0, 1.0) + generation * 0.1) > 0.55 ? 1.0 : 0.0;
    float neighborCount = n1 + n2 + n3;
    bright += neighborCount * 0.1 * alive;

    bright *= brightness;

    // Vignette
    vec2 center = uv - 0.5;
    float vig = 1.0 - dot(center, center) * 2.0 * vignette;
    vig = clamp(vig, 0.0, 1.0);

    vec3 color = mix(background, tint * bright, mask * bright);
    color *= vig;

    gl_FragColor = composite(color);
}
`;

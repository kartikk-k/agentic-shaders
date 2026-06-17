export const FRAGMENT_SHADER: string = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float speed = 1.0;
const float brightness = 1.4;
const vec3 tint = vec3(0.1, 0.9, 0.3);
const vec3 background = vec3(0.01, 0.02, 0.01);
const float dotSize = 1.0;
const float gridDensity = 1.0;
const float patternScale = 1.0;
const float vignette = 1.0;

float hash(float n) {
    return fract(sin(n) * 43758.5453);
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
    float t = u_time * speed;

    vec2 position = gl_FragCoord.xy;
    position.y = u_resolution.y - position.y;

    vec2 uv = (position - 0.5 * u_resolution) / u_resolution.y;

    float grid = 0.020 / max(gridDensity, 0.01);
    vec2 cell = floor(uv / grid + 0.5) * grid;

    float distToDot = length(uv - cell);
    float pxR = (1.4 / u_resolution.y) * dotSize;
    float mask = smoothstep(pxR * 1.4, pxR * 0.6, distToDot);

    float colId = floor(cell.x / grid);
    float colHash = hash(colId);
    float colSpeed = 0.5 + colHash * 2.0;

    float dropPos = fract(t * colSpeed * 0.3 + colHash * 10.0);

    float cellY = (cell.y / u_resolution.y * u_resolution.y * 0.5 + 0.5);
    cellY = (cell.y + 0.5) / 1.0;
    cellY = fract(cell.y * 10.0 * patternScale + colHash * 5.0);

    float dist = abs(cellY - dropPos);
    dist = min(dist, 1.0 - dist);

    float head = exp(-dist * dist * 20.0);
    float trail = smoothstep(0.3, 0.0, dist) * 0.4;

    float bright = head + trail;
    bright *= brightness;

    vec3 headColor = vec3(0.6, 1.0, 0.7);
    vec3 trailColor = tint;
    vec3 dotColor = mix(trailColor, headColor, head / max(head + trail, 0.001));

    vec2 center = u_resolution * 0.5;
    float vDist = length(position - center) / length(u_resolution * 0.5);
    float vig = 1.0 - vignette * vDist * vDist * 0.5;
    vig = clamp(vig, 0.0, 1.0);

    vec3 color = mix(background, dotColor, bright * mask);
    color *= vig;

    gl_FragColor = composite(color);
}
`;

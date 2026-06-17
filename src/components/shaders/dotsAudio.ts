export const FRAGMENT_SHADER = `
precision mediump float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float speed = 1.0;
const float brightness = 1.4;
const vec3 tint = vec3(0.2, 0.9, 0.5);
const vec3 background = vec3(0.01, 0.02, 0.01);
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
    float t = u_time * speed;

    // Grid setup
    float cells = 30.0 * gridDensity * patternScale;
    vec2 gridUV = vec2(uv.x * aspect, uv.y) * cells;
    vec2 cell = floor(gridUV);
    vec2 frac = fract(gridUV);

    // Dot mask
    float dist = length(frac - 0.5);
    float radius = 0.35 * dotSize;
    float mask = smoothstep(radius, radius - 0.05, dist);

    // Column index for frequency band
    float colIdx = cell.x;

    // Pseudo audio bar height (normalized 0-1 range mapped to grid rows)
    float barHeight = abs(sin(colIdx * 1.7 + t * 2.0) * sin(colIdx * 0.3 + t * 0.8));
    barHeight += sin(colIdx * 3.5 - t * 1.5) * 0.3;
    barHeight = clamp(barHeight, 0.0, 1.0);

    // Scale bar height to grid rows
    float maxRows = cells;
    float barTop = barHeight * maxRows;

    // Dot is lit if cell.y is below bar height (from bottom up)
    float lit = step(cell.y, barTop) * step(0.0, cell.y);

    // Gradient color: bottom = green/tint, top of bar = yellow/white
    float heightRatio = cell.y / barTop;
    vec3 barColor = mix(tint, vec3(1.0, 1.0, 0.8), heightRatio * heightRatio);
    barColor *= brightness;

    // Combine
    vec3 color = mix(background, barColor, lit * mask);

    // Vignette
    vec2 vigUV = uv - 0.5;
    float vig = 1.0 - dot(vigUV, vigUV) * vignette * 1.5;
    color *= clamp(vig, 0.0, 1.0);

    gl_FragColor = composite(color);
}
`;

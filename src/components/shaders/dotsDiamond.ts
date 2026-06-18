export const FRAGMENT_SHADER = `
precision mediump float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float speed = 1.0;
const float brightness = 1.3;
const vec3 tint = vec3(0.9, 0.7, 0.3);
const vec3 background = vec3(0.03, 0.02, 0.01);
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
    vec2 pos = uv * 2.0 - 1.0;
    pos.x *= aspect;

    float t = u_time * speed;

    // Grid setup
    float gd = gridDensity * 20.0;
    vec2 grid = pos * gd;
    vec2 gridId = floor(grid);
    vec2 cell = fract(grid) - 0.5;

    // Dot mask using L2 for circular dots
    float dist = length(cell);
    float mask = smoothstep(dotSize * 0.4, dotSize * 0.1, dist);

    // Diamond pattern using L1 (Manhattan) distance
    float ps = patternScale;
    float diamondDist = abs(cell.x * ps) + abs(cell.y * ps);

    // Multiple nested diamonds
    float bright = sin(diamondDist * 6.0 - t * 2.0) * 0.5 + 0.5;

    // Second layer with rotated 45-degree coordinates
    vec2 rotCell = vec2(cell.x + cell.y, cell.x - cell.y) * 0.7071;
    float diamondDist2 = abs(rotCell.x * ps) + abs(rotCell.y * ps);
    float bright2 = sin(diamondDist2 * 8.0 + t * 1.5) * 0.5 + 0.5;

    // Combine both layers
    float combined = bright * 0.6 + bright2 * 0.4;

    // Global diamond wave based on grid position
    float globalDiamond = abs(gridId.x) + abs(gridId.y);
    float wave = sin(globalDiamond * 0.3 - t * 1.0) * 0.5 + 0.5;
    combined *= wave;

    // Apply brightness
    combined *= brightness;

    // Final color
    vec3 color = mix(background, tint, combined * mask);

    // Vignette
    float vig = 1.0 - length(pos / vec2(aspect, 1.0)) * 0.5 * vignette;
    vig = clamp(vig, 0.0, 1.0);
    color *= vig;

    gl_FragColor = composite(color);
}
`;

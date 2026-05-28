export const FRAGMENT_SHADER: string = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;

const float speed = 1.0;
const float brightness = 1.2;
const vec3 tint = vec3(0.8, 0.4, 1.0);
const vec3 background = vec3(0.02, 0.02, 0.05);
const float dotSize = 1.0;
const float gridDensity = 1.0;
const float patternScale = 1.0;
const float vignette = 1.0;

void main() {
    float t = u_time * speed;
    float ps = patternScale;

    vec2 position = gl_FragCoord.xy;
    position.y = u_resolution.y - position.y;

    vec2 uv = (position - 0.5 * u_resolution) / u_resolution.y;

    float grid = 0.018 / max(gridDensity, 0.01);
    vec2 cell = floor(uv / grid + 0.5) * grid;

    float distToDot = length(uv - cell);
    float pxR = (1.6 / u_resolution.y) * dotSize;
    float mask = smoothstep(pxR * 1.4, pxR * 0.6, distToDot);

    float v = sin(cell.x * 8.0 * ps + t * 1.3)
            + sin(cell.y * 8.0 * ps + t * 1.1)
            + sin((cell.x + cell.y) * 6.0 * ps + t * 1.5)
            + sin(length(cell) * 10.0 * ps - t * 1.8);

    v *= 0.25;
    float bright = clamp(0.5 + 0.5 * v, 0.0, 1.0);
    bright = pow(bright, 2.5);

    bright *= brightness;

    vec2 center = u_resolution * 0.5;
    float vDist = length(position - center) / length(u_resolution * 0.5);
    float vig = 1.0 - vignette * vDist * vDist * 0.5;
    vig = clamp(vig, 0.0, 1.0);

    vec3 color = mix(background, tint, bright * mask);
    color *= vig;

    gl_FragColor = vec4(color, 1.0);
}
`;

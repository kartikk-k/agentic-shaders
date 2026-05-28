export const FRAGMENT_SHADER: string = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;

void main() {
    float speed = 1.0;
    float brightness = 1.2;
    vec3 tint = vec3(0.4, 1.0, 0.7);
    vec3 background = vec3(0.02, 0.02, 0.05);
    float dotSize = 1.0;
    float gridDensity = 1.0;
    float patternScale = 1.0;
    float vignetteStrength = 1.0;

    float t = u_time * speed;
    float ps = patternScale;

    vec2 position = gl_FragCoord.xy;
    position.y = u_resolution.y - position.y;

    vec2 uv = (position - 0.5 * u_resolution) / u_resolution.y;

    float grid = 0.018 / max(gridDensity, 0.01);
    vec2 cell = floor(uv / grid + 0.5) * grid;

    float distToDot = length(uv - cell);
    float pxR = (1.5 / u_resolution.y) * dotSize;
    float mask = smoothstep(pxR * 1.4, pxR * 0.6, distToDot);

    float angle = sin(cell.x * 4.0 * ps + t * 0.6) * 1.2
                + cos(cell.y * 4.0 * ps - t * 0.5) * 1.2
                + sin((cell.x + cell.y) * 3.0 * ps + t * 0.9);

    vec2 flow = vec2(cos(angle), sin(angle));

    float phase = dot(cell, flow) * 12.0 * ps - t * 4.0;
    float bright = 0.5 + 0.5 * sin(phase);
    bright = pow(bright, 4.0);

    bright *= brightness;

    vec2 center = u_resolution * 0.5;
    float vDist = length(position - center) / length(u_resolution * 0.5);
    float vignette = 1.0 - vignetteStrength * vDist * vDist * 0.5;
    vignette = clamp(vignette, 0.0, 1.0);

    vec3 color = mix(background, tint, bright * mask);
    color *= vignette;

    gl_FragColor = vec4(color, 1.0);
}
`;

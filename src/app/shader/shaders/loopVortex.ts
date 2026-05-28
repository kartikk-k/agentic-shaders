export const FRAGMENT_SHADER: string = `
precision mediump float;

uniform vec2 u_resolution;
uniform float u_time;

void main() {
  float speed = 0.35;
  float lineWidth = 0.001;
  float lines = 8.0;
  float spacing = 4.5;
  float channelOffset = 0.03;
  float patternMod = 0.5;
  float rotation = 0.0;
  float scale = 0.35;
  vec2 center = vec2(0.0);
  vec3 color1 = vec3(0.0, 0.8, 1.0);
  vec3 color2 = vec3(0.8, 0.0, 1.0);
  vec3 color3 = vec3(1.0, 0.5, 0.0);
  vec3 background = vec3(0.0);
  float INCREMENT = 0.01;

  // UV setup: center, scale, rotate
  vec2 uv = (gl_FragCoord.xy * 2.0 - u_resolution) / min(u_resolution.x, u_resolution.y);
  uv /= scale;
  uv -= center;
  float cs = cos(rotation);
  float sn = sin(rotation);
  uv = vec2(uv.x * cs - uv.y * sn, uv.x * sn + uv.y * cs);

  // Vortex distance: length + angle twist
  float r = length(uv);
  float angle = atan(uv.y, uv.x);
  float d = r + angle * 0.3;
  float m = mod(uv.x * uv.y, patternMod);

  float t = u_time * speed;

  // Channel 1
  float acc1 = 0.0;
  for (int i = 0; i < 32; i++) {
    if (float(i) >= lines) break;
    float fi = float(i);
    float f = fract(t - channelOffset * 0.0 + INCREMENT * fi) * spacing - d + m;
    acc1 += lineWidth * fi * fi / max(abs(f), 0.00001);
  }

  // Channel 2
  float acc2 = 0.0;
  for (int i = 0; i < 32; i++) {
    if (float(i) >= lines) break;
    float fi = float(i);
    float f = fract(t - channelOffset * 1.0 + INCREMENT * fi) * spacing - d + m;
    acc2 += lineWidth * fi * fi / max(abs(f), 0.00001);
  }

  // Channel 3
  float acc3 = 0.0;
  for (int i = 0; i < 32; i++) {
    if (float(i) >= lines) break;
    float fi = float(i);
    float f = fract(t - channelOffset * 2.0 + INCREMENT * fi) * spacing - d + m;
    acc3 += lineWidth * fi * fi / max(abs(f), 0.00001);
  }

  vec3 col = background + color1 * acc1 + color2 * acc2 + color3 * acc3;
  gl_FragColor = vec4(col, 1.0);
}
`;

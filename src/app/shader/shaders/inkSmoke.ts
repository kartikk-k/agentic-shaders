export const FRAGMENT_SHADER: string = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 345.45));
  p += dot(p, p + 34.345);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);

  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));

  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float value = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    value += a * noise(p);
    p *= 2.0;
    a *= 0.5;
  }
  return value;
}

void main() {
  float speed = 1.0;
  float scale = 2.5;
  float warp = 3.0;
  float highlight = 1.5;
  vec3 ink1 = vec3(0.05, 0.02, 0.1);
  vec3 ink2 = vec3(0.1, 0.05, 0.2);
  vec3 ink3 = vec3(0.2, 0.1, 0.3);
  vec3 ink4 = vec3(0.05, 0.15, 0.2);
  vec3 glow = vec3(0.5, 0.3, 0.7);

  vec2 position = gl_FragCoord.xy;
  position.y = u_resolution.y - gl_FragCoord.y;

  vec2 uv = (position * 2.0 - u_resolution) / min(u_resolution.x, u_resolution.y);
  float t = u_time * speed * 0.2;

  vec2 p = uv * scale;

  vec2 q = vec2(
    fbm(p + vec2(t * 0.4, t * 0.3)),
    fbm(p + vec2(t * 0.2, -t * 0.4))
  );

  vec2 r2 = vec2(
    fbm(p + q * warp + vec2(1.7, 9.2) + t * 0.15),
    fbm(p + q * warp + vec2(8.3, 2.8) - t * 0.1)
  );

  float f = fbm(p + r2 * 2.0);

  vec3 col = mix(ink1, ink2, clamp(f * 2.0, 0.0, 1.0));
  col = mix(col, ink3, clamp(q.x * 1.5, 0.0, 1.0));
  col = mix(col, ink4, clamp(r2.y * 0.8, 0.0, 1.0));

  float wisp = pow(clamp(f * 1.5, 0.0, 1.0), 3.0);
  col += glow * wisp * highlight;

  gl_FragColor = vec4(col, 1.0);
}
`;

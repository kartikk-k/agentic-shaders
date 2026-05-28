export const FRAGMENT_SHADER: string = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;

float plasmaHash(vec2 p) {
  p = vec2(dot(p, vec2(91.31, 47.79)), dot(p, vec2(31.07, 73.13)));
  return fract(sin(p.x + p.y) * 19357.713);
}

float plasmaVNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  vec2 u = f*f*(3.0-2.0*f);
  float a = plasmaHash(i);
  float b = plasmaHash(i + vec2(1.0, 0.0));
  float c = plasmaHash(i + vec2(0.0, 1.0));
  float d = plasmaHash(i + vec2(1.0, 1.0));
  return mix(mix(a,b,u.x), mix(c,d,u.x), u.y);
}

float plasmaFBM3(vec2 p) {
  return plasmaVNoise(p)*0.5 + plasmaVNoise(p*2.0)*0.3 + plasmaVNoise(p*4.0)*0.2 - 0.5;
}

vec3 pal5(float t, vec3 c1, vec3 c2, vec3 c3, vec3 c4, vec3 c5) {
  t = clamp(t, 0.0, 1.0);
  if (t < 0.25) return mix(c1, c2, smoothstep(0.0, 0.25, t));
  if (t < 0.5) return mix(c2, c3, smoothstep(0.25, 0.5, t));
  if (t < 0.75) return mix(c3, c4, smoothstep(0.5, 0.75, t));
  return mix(c4, c5, smoothstep(0.75, 1.0, t));
}

void main() {
  float scale = 3.0;
  float intensity = 1.0;
  float distortion = 1.5;
  vec3 c1 = vec3(0.1, 0.0, 0.15);
  vec3 c2 = vec3(0.3, 0.0, 0.5);
  vec3 c3 = vec3(0.0, 0.5, 0.8);
  vec3 c4 = vec3(0.0, 0.9, 0.4);
  vec3 c5 = vec3(1.0, 0.8, 0.0);

  vec2 uv = gl_FragCoord.xy / u_resolution;
  float aspect = u_resolution.x / u_resolution.y;
  vec2 p = (uv - 0.5);
  p.x *= aspect;
  p *= scale;

  float time = u_time;

  float a = time * 0.22 + 1.57;
  vec2 d = vec2(cos(a), sin(a));

  float v1 = sin(dot(p + vec2(0.0, 0.045), d) * 2.4 + plasmaFBM3((p + vec2(0.0, 0.045)) * 1.5 + time * 0.07) * distortion * 4.0 + time * 0.4);
  float v2 = sin(dot(p, d) * 2.4 + plasmaFBM3(p * 1.5 + time * 0.07) * distortion * 4.0 + time * 0.4);
  float v3 = sin(dot(p + vec2(0.0, -0.045), d) * 2.4 + plasmaFBM3((p + vec2(0.0, -0.045)) * 1.5 + time * 0.07) * distortion * 4.0 + time * 0.4);

  vec3 ca = pal5(v1 * 0.5 + 0.5, c1, c2, c3, c4, c5);
  vec3 cb = pal5(v2 * 0.5 + 0.5, c1, c2, c3, c4, c5);
  vec3 cc = pal5(v3 * 0.5 + 0.5, c1, c2, c3, c4, c5);

  vec3 col = vec3(ca.r, cb.g, cc.b) * intensity * 1.15;
  col = min(col, vec3(1.6));

  gl_FragColor = vec4(col, 1.0);
}
`;

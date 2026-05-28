export const FRAGMENT_SHADER = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float hash3(vec3 p) {
  return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p *= 2.0;
    a *= 0.5;
  }
  return v;
}

// Rounded box SDF
float sdRoundBox(vec3 p, vec3 b, float r) {
  vec3 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r;
}

// Scene: multiple ice cubes
float mapScene(vec3 p) {
  float d = 999.0;
  // 5 ice cubes at different positions, rotations, sizes
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    vec3 cubePos = vec3(
      sin(fi * 2.1 + 0.5) * 1.8,
      -0.3 + fi * 0.08,
      fi * 0.7 - 1.0 + cos(fi * 1.7) * 0.5
    );
    vec3 cubeSize = vec3(0.4 + hash(vec2(fi, 0.0)) * 0.25,
                         0.35 + hash(vec2(fi, 1.0)) * 0.2,
                         0.4 + hash(vec2(fi, 2.0)) * 0.2);

    // Slight rotation per cube
    float angle = fi * 0.4 + u_time * 0.02;
    float ca = cos(angle);
    float sa = sin(angle);
    vec3 rp = p - cubePos;
    rp.xz = vec2(rp.x * ca - rp.z * sa, rp.x * sa + rp.z * ca);

    float cube = sdRoundBox(rp, cubeSize, 0.06);
    d = min(d, cube);
  }
  // Ground plane
  d = min(d, p.y + 0.65);
  return d;
}

vec3 calcNormal(vec3 p) {
  vec2 e = vec2(0.001, 0.0);
  return normalize(vec3(
    mapScene(p + e.xyy) - mapScene(p - e.xyy),
    mapScene(p + e.yxy) - mapScene(p - e.yxy),
    mapScene(p + e.yyx) - mapScene(p - e.yyx)
  ));
}

float softShadow(vec3 ro, vec3 rd, float tmin, float tmax) {
  float res = 1.0;
  float t = tmin;
  for (int i = 0; i < 24; i++) {
    float h = mapScene(ro + rd * t);
    res = min(res, 8.0 * h / t);
    t += clamp(h, 0.02, 0.2);
    if (h < 0.001 || t > tmax) break;
  }
  return clamp(res, 0.0, 1.0);
}

float ambientOcclusion(vec3 p, vec3 n) {
  float occ = 0.0;
  float sca = 1.0;
  for (int i = 0; i < 5; i++) {
    float h = 0.01 + 0.12 * float(i);
    float d = mapScene(p + h * n);
    occ += (h - d) * sca;
    sca *= 0.95;
  }
  return clamp(1.0 - 3.0 * occ, 0.0, 1.0);
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / u_resolution.y;
  float t = u_time;

  // Camera — slowly orbiting
  float camAngle = t * 0.08;
  vec3 ro = vec3(sin(camAngle) * 3.5, 1.2 + sin(t * 0.1) * 0.2, cos(camAngle) * 3.5);
  vec3 ta = vec3(0.0, -0.1, 0.0);
  vec3 ww = normalize(ta - ro);
  vec3 uu = normalize(cross(ww, vec3(0.0, 1.0, 0.0)));
  vec3 vv = cross(uu, ww);
  vec3 rd = normalize(uv.x * uu + uv.y * vv + 1.8 * ww);

  // Background — dark cold gradient
  vec3 col = mix(vec3(0.02, 0.03, 0.06), vec3(0.05, 0.07, 0.12), uv.y + 0.5);

  // Raymarching
  float totalDist = 0.0;
  float hitDist = 0.0;
  bool hit = false;
  for (int i = 0; i < 80; i++) {
    vec3 p = ro + rd * totalDist;
    hitDist = mapScene(p);
    if (hitDist < 0.001) { hit = true; break; }
    if (totalDist > 20.0) break;
    totalDist += hitDist;
  }

  if (hit) {
    vec3 p = ro + rd * totalDist;
    vec3 n = calcNormal(p);

    // Determine if we hit ice or ground
    float groundD = p.y + 0.65;
    bool isGround = groundD < 0.002;

    // Lighting
    vec3 lightDir = normalize(vec3(0.5, 0.8, -0.3));
    vec3 lightColor = vec3(0.8, 0.85, 1.0);
    float diff = max(dot(n, lightDir), 0.0);
    float shadow = softShadow(p + n * 0.01, lightDir, 0.02, 4.0);
    float ao = ambientOcclusion(p, n);

    // Specular — sharp for ice
    vec3 viewDir = normalize(ro - p);
    vec3 halfDir = normalize(lightDir + viewDir);
    float spec = pow(max(dot(n, halfDir), 0.0), 64.0);
    float spec2 = pow(max(dot(n, halfDir), 0.0), 256.0); // extra sharp highlight

    // Fresnel — ice is more reflective at grazing angles
    float fresnel = pow(1.0 - max(dot(n, viewDir), 0.0), 4.0);

    if (isGround) {
      // Frozen ground with frost pattern
      vec2 gp = p.xz * 4.0;
      float frostPattern = fbm(gp + t * 0.02);
      float frostDetail = fbm(gp * 3.0 + vec2(t * 0.01, 0.0));
      float frost = smoothstep(0.3, 0.6, frostPattern) * 0.3 + frostDetail * 0.1;

      vec3 groundCol = mix(vec3(0.06, 0.08, 0.12), vec3(0.25, 0.3, 0.4), frost);
      // Subtle blue caustic pattern from ice refraction
      float caustic = pow(noise(gp * 5.0 + t * 0.15), 2.0) * 0.15;
      groundCol += vec3(0.1, 0.15, 0.25) * caustic;

      col = groundCol * (0.3 + 0.7 * diff * shadow) * ao;
      col += lightColor * spec * 0.2 * shadow;
    } else {
      // Ice material
      // Internal color — slightly blue, translucent
      vec3 iceBase = vec3(0.6, 0.75, 0.9);

      // Frost on the surface — varies with noise
      vec2 sp = p.xz * 8.0 + p.y * 4.0;
      float surfaceFrost = fbm(sp + t * 0.02);
      float frostMask = smoothstep(0.35, 0.65, surfaceFrost);

      // Internal cracks — use 3D hash for crack pattern
      float crack = 0.0;
      crack += smoothstep(0.02, 0.0, abs(fract(p.x * 3.0 + hash(p.yz * 10.0) * 0.3) - 0.5));
      crack += smoothstep(0.02, 0.0, abs(fract(p.y * 4.0 + hash(p.xz * 10.0) * 0.2) - 0.5));
      crack += smoothstep(0.02, 0.0, abs(fract(p.z * 3.5 + hash(p.xy * 10.0) * 0.25) - 0.5));
      crack = min(crack, 1.0) * 0.15;

      // Subsurface scattering fake — light passing through
      float sss = max(dot(-n, lightDir), 0.0) * 0.3;

      // Ice color
      vec3 iceCol = iceBase * (0.6 + 0.4 * frostMask);
      iceCol += vec3(0.9, 0.92, 0.95) * crack; // white cracks
      iceCol += vec3(0.3, 0.5, 0.7) * sss; // blue subsurface

      // Combine lighting
      col = iceCol * (0.2 + 0.8 * diff * shadow) * ao;
      col += lightColor * spec * 0.5 * shadow;
      col += lightColor * spec2 * 0.3 * shadow; // sharp pinpoint specular
      col += vec3(0.5, 0.6, 0.8) * fresnel * 0.3; // rim reflection

      // Frost overlay — white fuzzy layer
      col = mix(col, vec3(0.75, 0.82, 0.9), frostMask * 0.35);
    }

    // Fog
    float fog = 1.0 - exp(-totalDist * 0.08);
    col = mix(col, vec3(0.04, 0.05, 0.08), fog);
  }

  // Vignette
  vec2 vUV = gl_FragCoord.xy / u_resolution - 0.5;
  col *= 1.0 - dot(vUV, vUV) * 0.6;

  // Tone mapping
  col = col / (col + 0.8);
  col = pow(col, vec3(0.9));

  gl_FragColor = vec4(col, 1.0);
}
`;

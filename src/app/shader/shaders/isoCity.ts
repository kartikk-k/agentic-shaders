export const FRAGMENT_SHADER = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float sdBox(vec3 p, vec3 b) {
  vec3 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);
}

float map(vec3 p) {
  float ground = p.y;

  float scroll = u_time * 0.3;
  vec3 sp = p;
  sp.x += scroll;
  sp.z += scroll * 0.6;

  float cellSize = 1.6;
  vec2 cellId = floor(sp.xz / cellSize);
  vec2 cellLocal = sp.xz - cellId * cellSize - cellSize * 0.5;

  float h = hash(cellId);
  float h2 = hash(cellId + 100.0);
  float h3 = hash(cellId + 200.0);
  float h4 = hash(cellId + 300.0);

  float hasBuilding = step(0.35, h);

  float bw = 0.2 + h2 * 0.35;
  float bd = 0.2 + h3 * 0.35;
  float bh = 0.15 + h * h * 1.5;

  vec3 bp = vec3(cellLocal.x, sp.y - bh * 0.5, cellLocal.y);
  float building = sdBox(bp, vec3(bw, bh * 0.5, bd));
  building = mix(999.0, building, hasBuilding);

  // Smaller accent block on top of some tall buildings
  if (h4 > 0.6 && h > 0.65) {
    float abw = bw * 0.5;
    float abd = bd * 0.5;
    float abh = 0.15 + h4 * 0.3;
    vec3 abp = vec3(cellLocal.x, sp.y - bh - abh * 0.5, cellLocal.y);
    float accent = sdBox(abp, vec3(abw, abh * 0.5, abd));
    building = min(building, mix(999.0, accent, hasBuilding));
  }

  return min(ground, building);
}

vec3 calcNormal(vec3 p) {
  vec2 e = vec2(0.002, 0.0);
  return normalize(vec3(
    map(p + e.xyy) - map(p - e.xyy),
    map(p + e.yxy) - map(p - e.yxy),
    map(p + e.yyx) - map(p - e.yyx)
  ));
}

float calcAO(vec3 p, vec3 n) {
  float occ = 0.0;
  float sca = 1.0;
  for (int i = 0; i < 5; i++) {
    float h = 0.01 + 0.08 * float(i);
    float d = map(p + h * n);
    occ += (h - d) * sca;
    sca *= 0.85;
  }
  return clamp(1.0 - 2.5 * occ, 0.0, 1.0);
}

float calcShadow(vec3 ro, vec3 rd) {
  float res = 1.0;
  float t = 0.05;
  for (int i = 0; i < 24; i++) {
    float h = map(ro + rd * t);
    res = min(res, 8.0 * h / t);
    t += clamp(h, 0.03, 0.4);
    if (h < 0.001 || t > 20.0) break;
  }
  return clamp(res, 0.0, 1.0);
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / u_resolution.y;

  // Camera — zoomed out isometric view
  vec3 ro = vec3(12.0, 14.0, 12.0);
  vec3 ta = vec3(0.0, 0.0, 0.0);

  vec3 ww = normalize(ta - ro);
  vec3 uu = normalize(cross(ww, vec3(0.0, 1.0, 0.0)));
  vec3 vv = cross(uu, ww);

  // Near-orthographic projection for clean iso look
  vec3 rd = normalize(uv.x * uu + uv.y * vv + 3.5 * ww);

  vec3 skyCol = vec3(0.92, 0.95, 0.98);
  vec3 col = skyCol;

  float t = 0.0;
  bool hit = false;
  for (int i = 0; i < 96; i++) {
    vec3 p = ro + rd * t;
    float d = map(p);
    if (d < 0.001) { hit = true; break; }
    if (t > 50.0) break;
    t += d;
  }

  if (hit) {
    vec3 p = ro + rd * t;
    vec3 n = calcNormal(p);

    vec3 lightDir = normalize(vec3(-0.3, 0.9, -0.2));
    float diff = max(dot(n, lightDir), 0.0);
    float ao = calcAO(p, n);
    float shadow = calcShadow(p + n * 0.01, lightDir);

    bool isGround = p.y < 0.005;

    if (isGround) {
      vec3 groundCol = vec3(0.90, 0.92, 0.94);

      float scroll = u_time * 0.3;
      vec2 gp = p.xz + vec2(scroll, scroll * 0.6);
      float gl1 = smoothstep(0.025, 0.008, abs(fract(gp.x / 1.6) - 0.5));
      float gl2 = smoothstep(0.025, 0.008, abs(fract(gp.y / 1.6) - 0.5));
      groundCol -= vec3(max(gl1, gl2) * 0.035);

      col = groundCol * (0.55 + 0.45 * diff * shadow) * (0.7 + 0.3 * ao);
      col += vec3(0.90, 0.93, 0.96) * 0.1 * ao;
    } else {
      vec3 bldgCol = vec3(0.97, 0.97, 0.98);

      // Face-based shading
      float topFace = smoothstep(0.7, 1.0, n.y);
      bldgCol -= vec3((1.0 - topFace) * 0.07);
      bldgCol -= vec3(max(dot(n, vec3(1.0, 0.0, 0.0)), 0.0) * 0.05);
      bldgCol -= vec3(max(dot(n, vec3(0.0, 0.0, 1.0)), 0.0) * 0.03);

      // Window lines on sides
      if (n.y < 0.5) {
        float scroll2 = u_time * 0.3;
        float wy = smoothstep(0.012, 0.004, abs(fract(p.y * 4.0) - 0.5));
        float wx = 0.0;
        if (abs(n.z) > 0.5) {
          wx = smoothstep(0.012, 0.004, abs(fract((p.x + scroll2) * 3.0) - 0.5));
        } else {
          wx = smoothstep(0.012, 0.004, abs(fract((p.z + scroll2 * 0.6) * 3.0) - 0.5));
        }
        bldgCol -= vec3(max(wx, wy) * 0.03);
      }

      col = bldgCol * (0.4 + 0.6 * diff * shadow) * (0.55 + 0.45 * ao);
      col += vec3(0.92, 0.94, 0.97) * 0.1 * ao;

      // Rim
      float rim = pow(1.0 - max(dot(n, normalize(ro - p)), 0.0), 3.0);
      col += vec3(0.94, 0.96, 0.98) * rim * 0.06;
    }

    float fog = 1.0 - exp(-t * 0.015);
    col = mix(col, skyCol, fog);
  }

  vec2 vUV = gl_FragCoord.xy / u_resolution - 0.5;
  col *= 1.0 - dot(vUV, vUV) * 0.25;
  col = clamp(col, 0.0, 1.0);
  gl_FragColor = vec4(col, 1.0);
}
`;

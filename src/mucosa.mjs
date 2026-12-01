const profileIds = ['esophagus', 'stomach', 'duodenum', 'trachea'];

function smoothstep(min, max, value) {
  const t = Math.min(1, Math.max(0, (value - min) / (max - min)));
  return t*t*(3 - 2*t);
}

// Interpolate the tube center at each wall vertex's depth. Keep both radial
// components so angular detail is continuous across the polar seam.
export function buildMucosaCoordinates(vertices, paths) {
  const weights = new Float32Array(vertices.length / 3 * 4);
  const radials = new Float32Array(weights.length);
  for (const [index, id] of profileIds.entries()) {
    const {points, radius} = paths.find(path => path.id === id);
    const rows = [...points].sort((a, b) => b[2] - a[2]);
    const start = rows[0][2], end = rows.at(-1)[2];
    for (let i = 0; i < vertices.length; i += 3) {
      const z = vertices[i+2];
      if (z >= start || z <= end) continue;
      let low = 0, high = rows.length - 1;
      while (high - low > 1) {
        const mid = (low + high) >> 1;
        if (rows[mid][2] > z) low = mid;
        else high = mid;
      }
      const a = rows[low], b = rows[high], t = (z - a[2]) / (b[2] - a[2]);
      const x = (vertices[i] - (a[0] + t*(b[0] - a[0]))) / radius;
      const y = (vertices[i+1] - (a[1] + t*(b[1] - a[1]))) / radius;
      const fadeIn = index === 2 ? smoothstep(4, 10, start - z) : smoothstep(0, 4.5, start - z);
      const weight = fadeIn * smoothstep(0, 4.5, z - end) *
        (1 - smoothstep(1.12, 1.6, Math.hypot(x, y)));
      const j = i / 3 * 4;
      weights[j+index] = weight;
      if (index === 0 || index === 3) {
        const k = index === 0 ? j : j + 2;
        radials[k] = x;
        radials[k+1] = y;
      }
    }
  }
  return {weights, radials};
}

export function addMucosalTexture(material, {synthetic = false} = {}) {
  material.customProgramCacheKey = () => synthetic ? 'synthetic-mucosa' : 'ct-mucosa';
  const profileVaryings = synthetic ? `
      varying vec4 mucosaWeights;
      varying vec4 radialCoords;
      varying float mucosaWeight;
  ` : '';
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `
      #include <common>
      varying vec3 mucosaPosition;
      ${profileVaryings}
      ${synthetic ? `
        attribute float larynxTextureWeight;
        attribute vec4 wallProfiles;
        attribute vec4 wallRadials;
      ` : ''}
    `).replace('#include <begin_vertex>', `
      #include <begin_vertex>
      mucosaPosition = position;
      ${synthetic ? `
        mucosaWeight = larynxTextureWeight;
        mucosaWeights = wallProfiles;
        radialCoords = wallRadials;
      ` : ''}
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
      #include <common>
      varying vec3 mucosaPosition;
      ${profileVaryings}

      float mucosaHash(vec3 point) {
        return fract(sin(dot(point, vec3(31.31, 57.17, 91.73))) * 4375.67);
      }

      float mucosaNoise(vec3 point) {
        vec3 cell = floor(point), t = fract(point);
        t = t*t*(3.0-2.0*t);
        vec2 row0 = mix(vec2(mucosaHash(cell), mucosaHash(cell+vec3(0,1,0))),
          vec2(mucosaHash(cell+vec3(1,0,0)), mucosaHash(cell+vec3(1,1,0))), t.x);
        vec2 row1 = mix(vec2(mucosaHash(cell+vec3(0,0,1)), mucosaHash(cell+vec3(0,1,1))),
          vec2(mucosaHash(cell+vec3(1,0,1)), mucosaHash(cell+vec3(1,1,1))), t.x);
        return mix(mix(row0.x,row0.y,t.y),mix(row1.x,row1.y,t.y),t.z);
      }
    `).replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 tissuePoint = mucosaPosition;
      vec3 p = tissuePoint * ${synthetic ? '1.0' : '0.62'};
      float mottle = mucosaNoise(p * 0.72) - 0.5;
      vec3 grainPoint = ${synthetic ? 'p * vec3(1.0, 1.0, 0.66)' : 'p'};
      float grain = mucosaNoise(grainPoint * 5.8) - 0.5;
      float medium = mucosaNoise(p * 2.1) - 0.5;
      float nearDetail = 1.0 - smoothstep(13.0, 32.0, length(vViewPosition));
      float mucosaHeight = ${synthetic ? '0.018' : '0.047'} * (grain + 1.35 * medium);
      float mucosaRoughness = 0.075 * (medium + grain);
      ${synthetic ? `
      diffuseColor.rgb *= mix(vec3(1.0 + 0.25 * mottle + 0.09 * grain), vec3(1), mucosaWeight);
      mucosaHeight *= 1.0 - mucosaWeight;
      mucosaRoughness *= 1.0 - mucosaWeight;
      if (mucosaWeights.x > 0.0) {
        float angle = atan(radialCoords.y, radialCoords.x + 0.0001);
        float ridges = 0.5 + 0.5 * cos(6.0 * angle + 0.25 * sin(p.z * 0.31));
        float height = ridges * ridges;
        float w = mucosaWeights.x;
        mucosaHeight += 0.10 * w * height;
        mucosaRoughness -= 0.04 * w;
        diffuseColor.rgb *= mix(vec3(1), vec3(1.14, 1.74, 1.54) * (0.95 + 0.13 * height), w);
      }
      if (mucosaWeights.y > 0.0) {
        float drift = mucosaNoise(p * 0.16);
        float phase = 1.24 * p.z + 0.60 * p.x + 0.19 * p.y + 5.1 * drift;
        float fold = pow(0.5 + 0.5 * sin(phase), 2.1);
        float w = mucosaWeights.y;
        float irregularity = 0.32 + 0.68 * smoothstep(0.15, 0.76, drift);
        float rugae = fold * irregularity;
        mucosaHeight += 0.50 * w * rugae;
        mucosaRoughness += w * (0.065 - 0.13 * rugae);
        diffuseColor.rgb *= mix(vec3(1), vec3(1.29, 1.91, 1.49) * (0.87 + 0.24 * rugae), w);
      }
      if (mucosaWeights.z > 0.0) {
        float fold = pow(0.5 + 0.5 * sin(p.z * 2.35 + p.x * 0.56 + mottle * 1.5), 3.2);
        float w = mucosaWeights.z;
        mucosaHeight += w * (0.17 * fold + 0.025 * grain);
        diffuseColor.rgb *= mix(vec3(1), vec3(1.18, 1.75, 1.37) * (0.93 + 0.14 * fold), w);
      }
      if (mucosaWeights.w > 0.0) {
        vec2 radial = normalize(radialCoords.zw + vec2(0.0001, 0.0));
        float cartilage = smoothstep(-0.60, -0.21, radial.y);
        float phase = p.z * 2.46 + 0.28 * radial.x * radial.x + 0.24 * sin(p.z * 0.57);
        float band = cartilage * pow(0.5 + 0.5 * cos(phase), 2.1);
        float membrane = (1.0 - cartilage) * pow(0.5 + 0.5 * cos(5.8 * radial.x), 2.0);
        float w = mucosaWeights.w;
        mucosaHeight += w * (0.22 * band + 0.045 * membrane);
        diffuseColor.rgb = mix(diffuseColor.rgb,
          diffuseColor.rgb * vec3(1.11, 1.38, 1.21) + vec3(0.095, 0.056, 0.041) * band, w);
      }
      if (mucosaWeight > 0.01) {
        float mottle = mucosaNoise(p*1.65)*0.22 + mucosaNoise(p*5.0)*0.10 - 0.15;
        float grain = mucosaNoise(p*13.0)*0.06 - 0.03;
        float vessel = abs(sin(p.y*4.4 + p.z*2.3 + 6.0*mucosaNoise(p*0.75)));
        float delicateLines = (1.0-smoothstep(0.02,0.22,vessel))*smoothstep(0.43,0.76,mucosaNoise(p*1.8));
        diffuseColor.rgb *= mix(vec3(1), vec3(1.0+mottle+grain)
            - delicateLines * vec3(0.06, 0.18, 0.14), mucosaWeight);
      }
      ` : `
      diffuseColor.rgb *= 1.0 + 0.20 * mottle + 0.08 * medium + 0.045 * grain;
      `}
    `).replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      roughnessFactor = clamp(roughnessFactor + mucosaRoughness, 0.22, 0.88);
    `).replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      // Perturb shading from a surface gradient. The lumen mesh is shared by
      // the camera, labels and exterior; its positions remain continuous.
      vec3 tangentX = dFdx(-vViewPosition);
      vec3 tangentY = dFdy(-vViewPosition);
      vec3 dualX = cross(tangentY, normal);
      vec3 dualY = cross(normal, tangentX);
      float determinant = dot(tangentX, dualX) * faceDirection;
      vec3 gradient = (dualX * dFdx(mucosaHeight) + dualY * dFdy(mucosaHeight)) *
        sign(determinant) * nearDetail;
      // Keep shallow texture from producing black edges at grazing angles.
      float normalScale = max(abs(determinant), 1.5 * length(gradient));
      normal = normalize(normal - gradient / max(normalScale, 0.000000001));
    `);
  };
}

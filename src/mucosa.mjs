export function addMucosalTexture(material) {
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `
      #include <common>
      attribute float larynxTextureWeight;
      varying vec3 mucosaPosition;
      varying float mucosaWeight;
    `).replace('#include <begin_vertex>', `
      #include <begin_vertex>
      mucosaPosition = position;
      mucosaWeight = larynxTextureWeight;
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
      #include <common>
      varying vec3 mucosaPosition;
      varying float mucosaWeight;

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
      if (mucosaWeight > 0.01) {
        vec3 p = mucosaPosition;
        float mottle = mucosaNoise(p*1.65)*0.22 + mucosaNoise(p*5.0)*0.10 - 0.15;
        float grain = mucosaNoise(p*13.0)*0.06 - 0.03;
        float vessel = abs(sin(p.y*4.4 + p.z*2.3 + 6.0*mucosaNoise(p*0.75)));
        float delicateLines = (1.0-smoothstep(0.02,0.22,vessel))*smoothstep(0.43,0.76,mucosaNoise(p*1.8));
        diffuseColor.rgb *= mix(vec3(1), vec3(1.0+mottle+grain)
            - delicateLines * vec3(0.11, 0.32, 0.24), mucosaWeight);
      }
    `);
  };
}

export function createScopePoseMarker(three, radius, arrowLength) {
  const object = new three.Group();
  const color = 0xffdb62;
  const material = new three.MeshBasicMaterial({color, depthTest: false, transparent: true});
  const tip = new three.Mesh(new three.SphereGeometry(radius, 16, 12), material);
  tip.renderOrder = 5;
  const up = new three.Vector3(0, 1, 0);
  const direction = new three.Vector3();
  const arrow = new three.Group();
  const headLength = arrowLength * .27;
  const shaftLength = arrowLength - headLength;
  const shaft = new three.Mesh(new three.CylinderGeometry(radius * .23, radius * .23, shaftLength, 8), material);
  const head = new three.Mesh(new three.ConeGeometry(radius * .9, headLength, 12), material);
  shaft.position.y = shaftLength / 2;
  head.position.y = shaftLength + headLength / 2;
  shaft.renderOrder = head.renderOrder = 4;
  arrow.add(shaft, head);
  object.add(tip, arrow);
  return {
    object,
    update(camera) {
      camera.getWorldPosition(object.position);
      arrow.quaternion.setFromUnitVectors(up, camera.getWorldDirection(direction));
    },
  };
}

export function fitOverviewCamera(camera, bounds, aspect, yaw, pitch) {
  const center = bounds.getCenter(camera.position.clone());
  const distance = bounds.getSize(camera.position.clone()).length();
  const yawRadians = yaw * Math.PI / 180;
  const pitchRadians = pitch * Math.PI / 180;
  camera.position.set(Math.sin(yawRadians) * Math.cos(pitchRadians),
    Math.cos(yawRadians) * Math.cos(pitchRadians), Math.sin(pitchRadians))
    .multiplyScalar(distance).add(center);
  camera.lookAt(center);
  camera.updateMatrixWorld();
  const corner = center.clone();
  let halfWidth = 0, halfHeight = 0;
  // Fit the projected box so a tall model can use the height of a narrow panel.
  for (const x of [bounds.min.x, bounds.max.x]) {
    for (const y of [bounds.min.y, bounds.max.y]) {
      for (const z of [bounds.min.z, bounds.max.z]) {
        corner.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
        halfWidth = Math.max(halfWidth, Math.abs(corner.x));
        halfHeight = Math.max(halfHeight, Math.abs(corner.y));
      }
    }
  }
  halfHeight = 1.14 * Math.max(halfHeight, halfWidth / aspect);
  camera.top = halfHeight;
  camera.bottom = -halfHeight;
  camera.left = -halfHeight * aspect;
  camera.right = halfHeight * aspect;
  camera.far = distance * 2;
  camera.updateProjectionMatrix();
}

function createContextLayers(three) {
  // Synthetic coordinates use +X for patient left, +Y anterior, +Z superior.
  const layers = {};
  function layer(id, color, opacity, order, side = three.FrontSide) {
    const object = new three.Group();
    object.visible = false;
    const material = new three.MeshStandardMaterial({
      color, opacity, transparent: true, depthWrite: false, roughness: .86, side,
    });
    layers[id] = object;
    return geometry => {
      const mesh = new three.Mesh(geometry, material);
      mesh.renderOrder = order;
      object.add(mesh);
      return mesh;
    };
  }

  const lung = layer('lungs', 0x96a4d1, .29, -1);
  for (const side of [-1, 1]) {
    const dome=diaphragmDome(side);
    const geometry = new three.SphereGeometry(1, 40, 28);
    const positions = geometry.getAttribute('position');
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
      const width = (side === 1 ? 18 : 20) * (1 - .25*z);
      const shift = side === 1 ? 3 * (1 - z*z) : 0;
      const px=side*(28 + 3.5*z + shift) + width*x;
      const py=-7+21*y*(1-.13*z);
      const rim=Math.hypot((px-dome.x)/dome.width,(py-dome.y)/dome.depth);
      const floor=dome.z+dome.height*Math.sqrt(Math.max(0,1-rim*rim));
      positions.setXYZ(i,px,py,Math.max(-106+52*z,floor+.4));
    }
    geometry.computeVertexNormals();
    lung(geometry);
  }

  const heart = layer('heart', 0xec8290, .54, -1)(
    new three.SphereGeometry(1, 40, 28).scale(14, 10, 18).rotateY(-.38));
  heart.position.set(7, 17, -110);

  const liver = layer('liver', 0xd89769, .45, -1);
  liver(new three.SphereGeometry(1, 36, 26).scale(25, 17, 11).rotateY(.20))
    .position.set(-23, 5, -174);

  const diaphragm=layer('diaphragm',0xd9a8be,.36,-1,three.DoubleSide);
  for (const side of [-1,1]){
    const {x,y,z,width,depth,height}=diaphragmDome(side);
    diaphragm(new three.SphereGeometry(1,40,14,0,Math.PI*2,0,Math.PI/2)
      .rotateX(Math.PI/2).scale(width,depth,height)).position.set(x,y,z);
  }

  const silhouette = [[0,-255],[34,-255],[44,-242],[47,-212],[49,-165],[49,-131],[52,-96],
    [56,-73],[54,-57],[43,-49],[19,-41],[15,-31],[16,-24],[22,-13],
    [26,0],[27,15],[21,28],[10,35],[0,37]];
  layer('body', 0xaabed9, .15, -2)(new three.LatheGeometry(
    silhouette.map(([radius, z]) => new three.Vector2(radius, z)), 64).rotateX(Math.PI/2).scale(1,.63,1));

  return layers;
}

function diaphragmDome(side) {
  return {x:side*24,y:-1,z:side<0?-162:-166,width:25,depth:26,height:side<0?15:14};
}

export class ScopeOverview {
  constructor(three, canvas, resetButton, geometry, routes) {
    this.three = three;
    this.canvas = canvas;
    this.scene = new three.Scene();
    this.camera = new three.OrthographicCamera();
    this.camera.up.set(0, 0, 1);
    this.renderer = new three.WebGLRenderer({canvas, antialias: true});
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
    this.renderer.setClearColor(0x080f17);
    this.scopeMarker = createScopePoseMarker(three, 1.9, 18);
    this.lastPosition = new three.Vector3();
    this.lastOrientation = new three.Quaternion();
    this.yaw = 44;
    this.pitch = 9;
    this.aspect = 1;

    geometry.computeBoundingBox();
    this.lumenBounds = geometry.boundingBox;
    this.bounds = this.lumenBounds.clone();
    const shell = new three.Mesh(geometry, new three.MeshStandardMaterial({
      color: 0x659cbc, opacity: .31, transparent: true, side: three.DoubleSide,
      depthWrite: false,
    }));
    const light = new three.DirectionalLight(0xd5eaff, 2.1);
    light.position.set(1, 2, 3);
    const routeMaterial = new three.LineBasicMaterial({color: 0xa7d0e1, transparent: true, opacity: .8, depthTest: false});
    for (const route of routes) {
      const line = new three.Line(new three.BufferGeometry().setFromPoints(route), routeMaterial);
      line.renderOrder = 2;
      this.scene.add(line);
    }
    this.scene.add(shell, this.scopeMarker.object, light, new three.AmbientLight(0xb7c4d9, 1.2));
    this.contextLayers = createContextLayers(three);
    this.scene.add(...Object.values(this.contextLayers));

    new ResizeObserver(([entry]) => {
      const {width, height} = entry.contentRect;
      if (!width || !height) return;
      this.renderer.setSize(width, height, false);
      this.aspect = width / height;
      this.orbit();
    }).observe(canvas);
    resetButton.addEventListener('click', () => {
      this.yaw = 44;
      this.pitch = 9;
      this.orbit();
    });
    this.bindInput();
  }

  setContextLayer(id, visible) {
    this.contextLayers[id].visible = visible;
    this.bounds.copy(this.lumenBounds);
    for (const layer of Object.values(this.contextLayers)) {
      if (layer.visible) this.bounds.expandByObject(layer);
    }
    this.orbit();
  }

  bindInput() {
    const {canvas} = this;
    let drag;
    canvas.addEventListener('pointerdown', (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      canvas.focus({preventScroll: true});
      canvas.setPointerCapture(event.pointerId);
      drag = {id: event.pointerId, x: event.clientX, y: event.clientY};
    });
    canvas.addEventListener('pointermove', (event) => {
      if (drag?.id !== event.pointerId) return;
      this.orbit((event.clientX - drag.x) * .45, (drag.y - event.clientY) * .45);
      drag.x = event.clientX;
      drag.y = event.clientY;
    });
    canvas.addEventListener('lostpointercapture', () => { drag = undefined; });
    canvas.addEventListener('keydown', (event) => {
      const delta = {ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, 8], ArrowDown: [0, -8]}[event.key];
      if (!delta || event.altKey || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      event.stopPropagation();
      this.orbit(...delta);
    });
  }

  orbit(yawDelta = 0, pitchDelta = 0) {
    const {MathUtils} = this.three;
    this.yaw = (this.yaw + yawDelta) % 360;
    this.pitch = MathUtils.clamp(this.pitch + pitchDelta, -75, 75);
    fitOverviewCamera(this.camera, this.bounds, this.aspect, this.yaw, this.pitch);
    if (this.scopeCamera) this.render(this.scopeCamera, true);
  }

  render(scopeCamera, force = false) {
    this.scopeCamera = scopeCamera;
    if (!this.canvas.clientWidth || (!force &&
        this.lastPosition.equals(scopeCamera.position) && this.lastOrientation.equals(scopeCamera.quaternion))) return;
    this.lastPosition.copy(scopeCamera.position);
    this.lastOrientation.copy(scopeCamera.quaternion);
    this.scopeMarker.update(scopeCamera);
    this.renderer.render(this.scene, this.camera);
  }
}

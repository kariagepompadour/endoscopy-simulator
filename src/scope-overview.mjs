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

export class ScopeOverview {
  constructor(three, canvas, resetButton, geometry, route) {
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
    this.bounds = geometry.boundingBox;
    const shell = new three.Mesh(geometry, new three.MeshStandardMaterial({
      color: 0x659cbc, opacity: .31, transparent: true, side: three.DoubleSide,
      depthWrite: false,
    }));
    const light = new three.DirectionalLight(0xd5eaff, 2.1);
    light.position.set(1, 2, 3);
    const routeLine = new three.Line(new three.BufferGeometry().setFromPoints(route),
      new three.LineBasicMaterial({color: 0xa7d0e1, transparent: true, opacity: .8, depthTest: false}));
    routeLine.renderOrder = 2;
    this.scene.add(shell, routeLine, this.scopeMarker.object, light, new three.AmbientLight(0xb7c4d9, 1.2));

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

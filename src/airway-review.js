import {aimedBranch, branchAimPoints, caseFilePair, parseMesh, parseReport, pointAt,
        reviewPosition, startPractice, traversedPoints, updatePractice} from './airway-review-data.mjs';
import {createScopePoseMarker, fitOverviewCamera} from './scope-overview.mjs';
import {addMucosalTexture} from './mucosa.mjs';

const text = {
  ja: {
    home: '合成モデルに切り替える', title: '実CT気道モード',
    intro: 'CTから作成した気道を、内視鏡像と外観を並べて見ながら、固定された候補経路に沿ってたどります。外観の白線が移動できる候補経路です。',
    caseTitle: '使用するデータ', loadBuiltin: '症例4を読み込む',
    load: 'ローカルファイルを開く', caseFiles: 'OBJとJSONを同時に選択',
    controls: '経路操作', diameter: '球形先端の試験直径', route: '経路', distance: '経路上の距離',
    back: '戻る', forward: '進む', reset: '始点へ',
    keys: 'W/S・ホイール・スライダーで移動。画面のドラッグや矢印キーで視線を動かします。',
    lookReset: '視線を正面へ', aimSelect: '照準の経路を選ぶ',
    inside: '内視鏡', overview: '外観・現在位置',
    overviewKey: '黄色：先端と視線　水色：移動済み　白：候補経路',
    overviewReset: '向きを戻す',
    helpTitle: '使い方', helpClose: '閉じる',
    helpLoad: '症例4を開く',
    helpLocation: '画面を開くと症例4が自動で読み込まれます。手元に対応するデータがあれば「ローカルファイルを開く」からOBJとJSONを一緒に選べます。',
    helpStart: '試験直径を選んで進む',
    helpDiameter: '症例4では、まず6 mmを選んで「進む」を押します。W/S、ホイール、スライダーでも移動できます。7・8 mmでは確認済みの経路がないため、移動できません。',
    helpFork: '分岐で候補経路を選ぶ',
    helpRoute: '分岐で止まったら「候補経路 1」か「候補経路 2」を選び、もう一度「進む」を押します。分岐の手前まで戻ると、もう一方を試せます。',
    helpView: '外観で先端の位置を確認する',
    helpOverview: '外観の黄色い点が先端、矢印が視線を示します。内視鏡映像のドラッグで視線を変え、外観のドラッグでモデルを回転できます。',
    helpPractice: '「到達課題」で目標経路を選ぶと、始点からその経路の終点を目指す練習ができます。',
    practice: '到達課題', goal: '目標経路', explore: '自由探索',
    practiceUnavailable: 'このデータと試験直径では到達課題を選べません。',
    practiceGuide: '目標経路を選ぶと始点から開始します。',
    practiceStart: (name) => `${name}の終点を目指してください。`,
    practiceCorrect: '目標経路に進入しました。終点まで進んでください。',
    practiceWrong: '目標と異なる経路です。分岐の手前まで戻り、選び直してください。',
    practiceComplete: (name) => `${name}の終点に到達しました。`,
    practiceCount: (n) => `目標外への進入回数：${n}`,
    limits: '実CT由来の固定経路です。気管支の正式名称、シャフトの曲がり、組織の変形、臨床での通過性は未検証です。',
    adapted: '症例4の気道マスクからメッシュと経路を作成。',
    loading: '読み込み中…',
    builtinFailed: '症例4を読み込めませんでした。再読み込みできます。',
    invalid: 'ファイルを読み込めません。対応するAeroPathのOBJと通過判定JSONを選んでください。',
    graphics: '3D描画を初期化できませんでした。WebGLとネット接続を確認してください。',
    ready: (id) => `AeroPath 症例 ${id} を読み込みました。`,
    passing: '検証済みの経路に沿って移動できます。',
    approach: '気管を進み、分岐の手前で経路を選びます。',
    choose: '経路マーカーを画面中央に合わせ、Enterで選択します。候補ボタンや1 / 2キーでも選択できます。',
    choosePlaceholder: '行き先を選ぶ',
    unavailable: 'この直径では通過を確認できる経路がありません。',
    routeName: (i) => `候補経路 ${i + 1}`,
  },
  en: {
    home: 'Switch to synthetic model', title: 'CT airway mode',
    intro: 'Follow fixed paths through a CT-derived airway with the endoscopic and external views side by side. White lines in the overview mark the available paths.',
    caseTitle: 'Case data', loadBuiltin: 'Load case 4',
    load: 'Open local files', caseFiles: 'Choose the OBJ and JSON together',
    controls: 'Route controls', diameter: 'Test sphere diameter', route: 'Route', distance: 'Distance along route',
    back: 'Back', forward: 'Forward', reset: 'Return to start',
    keys: 'Move with W/S, the wheel, or the slider. Drag the view or use arrow keys to look around.',
    lookReset: 'Center view', aimSelect: 'Select aimed route',
    inside: 'Endoscope', overview: 'Overview',
    overviewKey: 'Yellow: tip and gaze · Cyan: traversed · White: candidate paths',
    overviewReset: 'Reset angle',
    helpTitle: 'How to use', helpClose: 'Close',
    helpLoad: 'Open case 4',
    helpLocation: 'Case 4 loads automatically. Use Open local files to select a matching OBJ and JSON pair from your device.',
    helpStart: 'Set the test diameter and advance',
    helpDiameter: 'For case 4, start with 6 mm and select Forward. W/S, the mouse wheel, and the slider also move the scope. No path was verified at 7 or 8 mm, so movement is disabled at those sizes.',
    helpFork: 'Choose a route at the fork',
    helpRoute: 'When you stop at the fork, choose Candidate route 1 or Candidate route 2 and select Forward again. Back up past the fork to try the other route.',
    helpView: 'Find the scope tip in Overview',
    helpOverview: 'The yellow dot marks the tip and the arrow shows where it is looking. Drag the endoscope view to change your gaze or drag the overview to rotate the model.',
    helpPractice: 'Choose a target route in Navigation practice to start at the beginning and aim for that route’s endpoint.',
    practice: 'Navigation practice', goal: 'Target route', explore: 'Free exploration',
    practiceUnavailable: 'No navigation task is available for this file and test diameter.',
    practiceGuide: 'Select a target route to start at the beginning.',
    practiceStart: (name) => `Reach the end of ${name}.`,
    practiceCorrect: 'You entered the target route. Continue to the endpoint.',
    practiceWrong: 'You entered a different route. Withdraw past the branch point to try again.',
    practiceComplete: (name) => `You reached the end of ${name}.`,
    practiceCount: (n) => `Non-target route entries: ${n}`,
    limits: 'This view follows fixed CT-derived paths. Formal branch labels, shaft bending, tissue deformation and clinical passability are pending review.',
    adapted: 'Mesh and routes derived from the case 4 airway mask.',
    loading: 'Loading…',
    builtinFailed: 'Could not load case 4. You can try loading it again.',
    invalid: 'Could not read these files. Select the matching AeroPath OBJ and clearance JSON.',
    graphics: 'Could not initialize 3D rendering. Check WebGL and your internet connection.',
    ready: (id) => `AeroPath case ${id} loaded.`,
    passing: 'You can move along the verified path.',
    approach: 'Advance along the trachea to choose a route at the fork.',
    choose: 'Center a route marker and press Enter, or use the route buttons or 1 / 2 keys.',
    choosePlaceholder: 'Choose a route',
    unavailable: 'No route was verified at this test diameter.',
    routeName: (i) => `Candidate route ${i + 1}`,
  },
};

const $ = (id) => document.getElementById(id);
const caseInput = $('airway-files');
const canvas = $('airway-screen');
const overviewCanvas = $('airway-overview');
const overlays = [$('review-overlay'), $('review-overview-overlay')];
const builtinButton = $('review-load-builtin');
const diameter = $('review-diameter');
const routeSelect = $('review-route');
const goalSelect = $('review-goal');
const slider = $('review-distance');
const controls = [slider, $('review-back'), $('review-forward'), $('review-reset'),
  $('review-look-reset'), $('review-overview-reset')];
const aimOverlay = $('review-aim');
const markers = $('review-markers');
const aimButton = $('review-aim-select');
const look = {yaw: 0, pitch: 0};
const orbit = {yaw: 0, pitch: 0};
let lang = localStorage.getItem('endoscopy-lang') === 'en' ? 'en' : 'ja';
let status = 'loading';
let report;
let builtInLoaded = false;
let viewer;
let request = 0;
let current;
let offset = 0;
let check;
let choice = null;
let practice = startPractice(null);
let choosing = false;
let highlighted = null;
let drag;

function localize() {
  const copy = text[lang];
  document.documentElement.lang = lang;
  document.title = copy.title;
  document.querySelectorAll('[data-review-text]').forEach((element) => {
    element.textContent = copy[element.dataset.reviewText];
  });
  $('review-language').textContent = lang === 'ja' ? 'English' : '日本語';
  updateStatus();
  syncView();
  if (report) {
    updateOptions();
    moveTo(offset);
  } else {
    showOverlays(copy[status]);
    showPractice();
  }
}

function syncView() {
  for (const view of [canvas, overviewCanvas]) view.toggleAttribute('data-look', Boolean(current));
  aimOverlay.hidden = !choosing;
  if (!choosing) {
    highlighted = null;
    aimButton.disabled = true;
  }
}

function showOverlays(message = '') {
  for (const overlay of overlays) {
    overlay.hidden = !message;
    overlay.textContent = message;
  }
}

function updateStatus() {
  $('review-status').textContent = status === 'ready' ? text[lang].ready(report.caseId) : text[lang][status];
  builtinButton.hidden = status === 'loading' || (status === 'ready' && builtInLoaded);
}

function option(label, value) {
  return new Option(label, String(value));
}

function updateOptions() {
  const options = check.targets.map((path, i) => {
    const item = option(text[lang].routeName(i), i);
    item.disabled = !path;
    return item;
  });
  if (check.trunk) {
    const prompt = option(text[lang].choosePlaceholder, '');
    prompt.disabled = true;
    options.unshift(prompt);
  }
  routeSelect.replaceChildren(...options);
  $('review-branch-options').replaceChildren(...check.targets.flatMap((path, i) => {
    if (!path) return [];
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = text[lang].routeName(i);
    button.addEventListener('click', () => selectRoute(i));
    return [button];
  }));
  updateGoals();
}

function updateGoals() {
  const copy = text[lang];
  const targets = check?.trunk ? check.targets.flatMap((path, i) =>
    path ? [option(copy.routeName(i), i)] : []) : [];
  goalSelect.replaceChildren(option(copy.explore, ''), ...targets);
  goalSelect.value = practice.target === null ? '' : String(practice.target);
  goalSelect.disabled = !targets.length;
}

function showPractice() {
  const copy = text[lang];
  const status = $('review-practice');
  const count = $('review-practice-count');
  const goal = practice.target;
  const currentGoal = goal !== null ? copy.routeName(goal) : null;
  const state = practice.complete ? 'complete' : practice.entered === null ? 'waiting' :
    practice.entered === goal ? 'correct' : 'wrong';
  status.dataset.state = state;
  let message = '';
  if (goal === null) {
    if (report) message = goalSelect.disabled ? copy.practiceUnavailable : copy.practiceGuide;
  } else if (state === 'complete') message = copy.practiceComplete(currentGoal);
  else if (state === 'wrong') message = copy.practiceWrong;
  else if (state === 'correct') message = copy.practiceCorrect;
  else message = copy.practiceStart(currentGoal);
  if (status.textContent !== message) status.textContent = message;
  count.textContent = goal === null ? '' : copy.practiceCount(practice.wrongEntries);
  const nearView = $('review-practice-near-view');
  nearView.hidden = state !== 'wrong' && state !== 'complete';
  nearView.dataset.state = state;
  if (!nearView.hidden) nearView.textContent = message;
}

function returnToStart() {
  choice = check?.trunk ? null : check?.targets.findIndex(Boolean);
  practice = startPractice(practice.target);
  Object.assign(look, {yaw: 0, pitch: 0});
  moveTo(0);
}

function resetDiameter() {
  check = report.checks[diameter.value];
  practice = startPractice(null);
  updateOptions();
  returnToStart();
}

function moveTo(requested) {
  if (check) {
    const position = reviewPosition(check, choice, requested);
    ({path: current, offset, selected: choice} = position);
    practice = updatePractice(practice, check, position);
    choosing = Boolean(check.trunk && position.atJunction && choice === null);
    $('review-branch').hidden = !choosing;
    routeSelect.value = choice === null ? '' : String(choice);
    routeSelect.disabled = !current || Boolean(check.trunk && !position.atJunction);
    controls.forEach((element) => { element.disabled = !current; });
    $('review-forward').disabled = !current || offset >= current.length;
    $('review-back').disabled = !current || offset <= 0;
    const copy = text[lang];
    $('review-result').textContent = !current ? copy.unavailable : choosing ? copy.choose :
      check.trunk && choice === null ? copy.approach : copy.passing;
    showOverlays(current ? '' : copy.unavailable);
    syncView();
    if (!current) viewer.clear();
  }
  showPractice();
  if (!current) {
    $('review-travel').textContent = '—';
    return;
  }
  slider.value = String(Math.round(1000 * offset / current.length));
  $('review-travel').textContent = `${offset.toFixed(1)} / ${current.length.toFixed(1)} mm`;
  viewer.render(current, offset);
}

function selectRoute(index) {
  if (!check?.targets[index] || routeSelect.disabled) return;
  choice = index;
  Object.assign(look, {yaw: 0, pitch: 0});
  moveTo(check.trunk ? check.trunk.length : 0);
}

function adjustLook(yaw, pitch, overview) {
  if (!current) return;
  if (overview) {
    orbit.yaw = (orbit.yaw + yaw) % 360;
    orbit.pitch = Math.max(-75, Math.min(75, orbit.pitch + pitch));
    viewer.renderOverview(current, offset);
  } else {
    look.yaw = Math.max(-82, Math.min(82, look.yaw + yaw));
    look.pitch = Math.max(-65, Math.min(65, look.pitch + pitch));
    viewer.render(current, offset);
  }
}

function centerLook(overview) {
  Object.assign(overview ? orbit : look, {yaw: 0, pitch: 0});
  adjustLook(0, 0, overview);
}

class AirwayView {
  constructor(three) {
    this.three = three;
    this.scene = new three.Scene();
    this.camera = new three.PerspectiveCamera(88, 1, 0.08, 90);
    this.overviewScene = new three.Scene();
    this.overviewCamera = new three.OrthographicCamera();
    this.overviewCamera.up.set(0, 0, 1);
    this.overviewAspect = 1;
    const overviewLight = new three.DirectionalLight(0xc9ecff, 2);
    overviewLight.position.set(1, 2, 3);
    this.overviewScene.add(overviewLight, new three.AmbientLight(0xb7c4d9, 1.2));
    this.overviewMaterial = new three.MeshStandardMaterial({
      color: 0x6ba5bd, transparent: true, opacity: 0.22,
      depthWrite: false, side: three.DoubleSide,
    });
    this.guideLines = new three.Group();
    this.overviewScene.add(this.guideLines);
    this.scopeMarker = createScopePoseMarker(three, 2.3, 20);
    this.overviewScene.add(this.scopeMarker.object);
    const trailGeometry = new three.BufferGeometry();
    trailGeometry.setAttribute('position', new three.BufferAttribute(new Float32Array(3 * 20000), 3));
    this.trail = new three.Line(trailGeometry, new three.LineBasicMaterial({
      color: 0x70e7fa, depthTest: false, transparent: true,
    }));
    this.trail.frustumCulled = false;
    this.trail.renderOrder = 3;
    this.overviewScene.add(this.trail);
    this.renderer = new three.WebGLRenderer({canvas, antialias: true});
    this.renderer.setClearColor(0x09070b);
    this.overviewRenderer = new three.WebGLRenderer({canvas: overviewCanvas, antialias: true});
    this.overviewRenderer.setClearColor(0x080f17);
    for (const renderer of [this.renderer, this.overviewRenderer]) {
      renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    }
    const light = new three.PointLight(0xffe4d1, 62, 50, 1.6);
    this.camera.add(light);
    this.scene.add(this.camera, new three.AmbientLight(0xffc9c4, 0.23));
    this.material = new three.MeshStandardMaterial({color: 0xb95e62, roughness: 0.46, side: three.BackSide});
    addMucosalTexture(this.material);
    const resize = new ResizeObserver((entries) => {
      for (const {target, contentRect: {width, height}} of entries) {
        if (!width || !height) continue;
        if (target === canvas) {
          this.renderer.setSize(width, height, false);
          this.camera.aspect = width / height;
          this.camera.updateProjectionMatrix();
        } else {
          this.overviewRenderer.setSize(width, height, false);
          this.overviewAspect = width / height;
        }
      }
      if (current) this.render(current, offset);
      else this.clear();
    });
    resize.observe(canvas);
    resize.observe(overviewCanvas);
  }

  setMesh(mesh) {
    const {three} = this;
    const geometry = new three.BufferGeometry();
    geometry.setAttribute('position', new three.BufferAttribute(mesh.vertices, 3));
    geometry.setIndex(new three.BufferAttribute(mesh.faces, 1));
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    if (this.surface) {
      this.scene.remove(this.surface);
      this.overviewScene.remove(this.overviewSurface);
      this.surface.geometry.dispose();
    }
    this.surface = new three.Mesh(geometry, this.material);
    this.scene.add(this.surface);
    this.overviewSurface = new three.Mesh(geometry, this.overviewMaterial);
    this.overviewScene.add(this.overviewSurface);
    this.lastOverviewCheck = undefined;
  }

  clear() {
    this.renderer.clear();
    this.overviewRenderer.clear();
  }

  render(path, position) {
    const ahead = Math.min(path.length, position + 6);
    const behind = Math.max(0, position - 3);
    const makeVector = (at) => new this.three.Vector3(...pointAt(path, at));
    const direction = makeVector(ahead).sub(makeVector(behind)).normalize();
    this.camera.position.copy(makeVector(position));
    const aim = choosing ? branchAimPoints(check).map(({index, point}) => {
      const target = new this.three.Vector3(...point);
      return {index, target, direction: target.clone().sub(this.camera.position).normalize()};
    }) : [];
    if (aim.length) {
      // At the stop, the neutral view faces between the candidate paths.
      const between = aim.reduce((sum, candidate) => sum.add(candidate.direction),
                                 new this.three.Vector3());
      if (between.lengthSq() > 0.01) direction.copy(between.normalize());
    }
    this.camera.up.set(Math.abs(direction.y) > 0.93 ? 1 : 0,
                       Math.abs(direction.y) > 0.93 ? 0 : 1, 0);
    this.camera.lookAt(this.camera.position.clone().add(direction));
    const {Euler, Quaternion, MathUtils} = this.three;
    const rotation = new Quaternion().setFromEuler(new Euler(
      MathUtils.degToRad(look.pitch), MathUtils.degToRad(-look.yaw), 0, 'YXZ'
    ));
    this.camera.quaternion.multiply(rotation);
    this.renderer.render(this.scene, this.camera);
    if (aim.length) this.renderAim(aim);
    this.renderOverview(path, position);
  }

  renderOverview(path, position) {
    const {three} = this;
    if (this.lastOverviewCheck !== check) {
      for (const line of [...this.guideLines.children]) {
        this.guideLines.remove(line);
        line.geometry.dispose();
        line.material.dispose();
      }
      const trunkPoints = check.trunk?.points.length ?? 0;
      const guides = [check.trunk, ...check.targets].filter(Boolean);
      for (const guide of guides) {
        const points = guide.points.slice(guide === check.trunk || !trunkPoints ? 0 : trunkPoints - 1)
                                 .map(point => new three.Vector3(...point));
        const geometry = new three.BufferGeometry().setFromPoints(points);
        const line = new three.Line(geometry, new three.LineBasicMaterial({
          color: 0xd7e6ed, depthTest: false, transparent: true, opacity: 0.72,
        }));
        line.renderOrder = 2;
        this.guideLines.add(line);
      }
      this.lastOverviewCheck = check;
    }
    fitOverviewCamera(this.overviewCamera, this.overviewSurface.geometry.boundingBox,
      this.overviewAspect, 24 + orbit.yaw, orbit.pitch);
    this.scopeMarker.update(this.camera);
    const visited = traversedPoints(path, position);
    const attribute = this.trail.geometry.getAttribute('position');
    visited.forEach((point, i) => attribute.setXYZ(i, ...point));
    attribute.needsUpdate = true;
    this.trail.geometry.setDrawRange(0, visited.length);
    this.overviewRenderer.render(this.overviewScene, this.overviewCamera);
  }

  renderAim(aim) {
    const forward = this.camera.getWorldDirection(new this.three.Vector3());
    highlighted = aimedBranch(aim.map(({index, direction}) => ({
      index, direction: direction.toArray(),
    })), forward.toArray());
    aimButton.disabled = highlighted === null;
    $('review-crosshair').classList.toggle('active', highlighted !== null);
    markers.replaceChildren(...aim.flatMap(({index, target, direction}) => {
      if (direction.dot(forward) <= 0) return [];
      const ndc = target.clone().project(this.camera);
      if (Math.abs(ndc.x) > 0.94 || Math.abs(ndc.y) > 0.9 || Math.abs(ndc.z) > 1) return [];
      const marker = document.createElement('span');
      marker.className = index === highlighted ? 'review-marker active' : 'review-marker';
      marker.style.left = `${(1 + ndc.x) * 50}%`;
      marker.style.top = `${(1 - ndc.y) * 50}%`;
      marker.textContent = index + 1;
      return [marker];
    }));
  }
}

async function loadCase(readPair, builtIn) {
  const id = ++request;
  status = 'loading';
  updateStatus();
  if (!report) showOverlays(text[lang].loading);

  let mesh;
  let nextReport;
  try {
    const [obj, json] = await readPair();
    if (id !== request) return;
    mesh = parseMesh(obj);
    nextReport = parseReport(json);
    if (mesh.caseId !== nextReport.caseId || (builtIn && mesh.caseId !== 4)) {
      throw new Error('Mismatched cases');
    }
  } catch {
    if (id !== request) return;
    status = builtIn ? 'builtinFailed' : 'invalid';
    updateStatus();
    if (!report) showOverlays(text[lang][status]);
    return;
  }
  try {
    if (!viewer) {
      const three = await import('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js');
      if (id !== request) return;
      viewer = new AirwayView(three);
    }
    viewer.setMesh(mesh);
  } catch {
    if (id !== request) return;
    status = 'graphics';
    updateStatus();
    if (!report) showOverlays(text[lang][status]);
    return;
  }
  builtInLoaded = builtIn;
  report = nextReport;
  drag = undefined;
  Object.assign(orbit, {yaw: 0, pitch: 0});
  diameter.replaceChildren(...report.checks.map((check, i) => option(`${check.diameter} mm`, i)));
  if (builtIn) diameter.value = String(Math.max(0, report.checks.findIndex(check => check.diameter === 6)));
  diameter.disabled = false;
  status = 'ready';
  updateStatus();
  resetDiameter();
}

async function readAsset(extension) {
  const response = await fetch(`/assets/airway/aeropath-04.${extension}`);
  if (!response.ok) throw new Error('Bundled airway asset unavailable');
  return response.text();
}

function loadBuiltIn() {
  caseInput.value = '';
  loadCase(() => Promise.all([readAsset('obj'), readAsset('json')]), true);
}

caseInput.addEventListener('change', () => {
  if (!caseInput.files.length) return;
  const pair = caseFilePair(caseInput.files);
  caseInput.value = '';
  loadCase(() => {
    if (!pair || pair.mesh.size > 64_000_000 || pair.report.size > 5_000_000) {
      throw new Error('Invalid file pair');
    }
    return Promise.all([pair.mesh.text(), pair.report.text()]);
  }, false);
});
builtinButton.addEventListener('click', loadBuiltIn);
diameter.addEventListener('change', resetDiameter);
routeSelect.addEventListener('change', () => selectRoute(Number(routeSelect.value)));
goalSelect.addEventListener('change', () => {
  const target = goalSelect.value === '' ? null : Number(goalSelect.value);
  if (target !== null && !check?.targets[target]) return;
  practice = startPractice(target);
  returnToStart();
});
slider.addEventListener('input', () => current && moveTo(current.length * Number(slider.value) / 1000));
$('review-back').addEventListener('click', () => moveTo(offset - 5));
$('review-forward').addEventListener('click', () => moveTo(offset + 5));
$('review-reset').addEventListener('click', returnToStart);
$('review-look-reset').addEventListener('click', () => centerLook(false));
$('review-overview-reset').addEventListener('click', () => centerLook(true));
aimButton.addEventListener('click', () => {
  if (choosing && highlighted !== null) selectRoute(highlighted);
});
$('review-language').addEventListener('click', () => {
  lang = lang === 'ja' ? 'en' : 'ja';
  localStorage.setItem('endoscopy-lang', lang);
  localize();
});
canvas.addEventListener('wheel', (event) => {
  if (!current) return;
  event.preventDefault();
  moveTo(offset + Math.sign(event.deltaY) * 3);
}, {passive: false});
for (const view of [canvas, overviewCanvas]) {
  view.addEventListener('pointerdown', (event) => {
    if (!current || !event.isPrimary || event.button !== 0) return;
    view.focus({preventScroll: true});
    view.setPointerCapture(event.pointerId);
    drag = {view, id: event.pointerId, x: event.clientX, y: event.clientY};
  });
  view.addEventListener('pointermove', (event) => {
    if (drag?.view !== view || drag.id !== event.pointerId) return;
    adjustLook((event.clientX - drag.x) * 0.45, (drag.y - event.clientY) * 0.45, view === overviewCanvas);
    drag.x = event.clientX;
    drag.y = event.clientY;
  });
  view.addEventListener('lostpointercapture', (event) => {
    if (drag?.view === view && drag.id === event.pointerId) drag = undefined;
  });
}
document.addEventListener('keydown', (event) => {
  if ($('help-dialog').open || !current || event.target.matches('input, select, textarea, [contenteditable]') ||
      event.metaKey || event.ctrlKey || event.altKey) return;
  const arrows = {ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, 8], ArrowDown: [0, -8]};
  if (arrows[event.key]) {
    event.preventDefault();
    adjustLook(...arrows[event.key], event.target === overviewCanvas);
    return;
  }
  if (event.key === 'Enter' && event.target !== overviewCanvas && choosing && highlighted !== null &&
      !event.target.closest('button, a')) {
    event.preventDefault();
    selectRoute(highlighted);
  }
  if (event.key.toLowerCase() === 'w') moveTo(offset + 3);
  if (event.key.toLowerCase() === 's') moveTo(offset - 3);
  if (check?.trunk && /^[12]$/.test(event.key)) selectRoute(Number(event.key) - 1);
});
localize();
loadBuiltIn();

import {aimedBranch, branchAimPoints, caseFilePair, parseMesh, parseReport, pointAt,
        reviewPosition, startPractice, traversedPoints, updatePractice} from './airway-review-data.mjs';

const text = {
  ja: {
    home: 'シミュレーターへ戻る', title: '実CT由来の気道経路レビュー',
    empty: '2つのローカルファイルを選ぶと、気道内の映像が表示されます。',
    load: 'ローカルファイルを開く', caseFiles: 'OBJとJSONを同時に選択',
    controls: '経路操作', diameter: '球形先端の試験直径', route: '経路', distance: '経路上の距離',
    back: '戻る', forward: '進む', reset: '始点へ',
    keys: 'W/S・ホイール・スライダーで移動。画面のドラッグや矢印キーで視線を動かします。',
    lookReset: '視線を正面へ', aimSelect: '照準の経路を選ぶ',
    inside: '内視鏡', overview: '外観・現在位置', switchView: '表示切替',
    overviewKey: '黄色＝先端　水色＝移動済み　白＝候補経路',
    overviewKeys: 'ドラッグや矢印キーで外観を回転。内視鏡表示に戻っても挿入位置は同じです。',
    overviewReset: '外観の向きを戻す',
    helpTitle: '使い方', helpClose: '閉じる',
    helpLoad: '症例4のファイルを読み込む',
    helpLocation: '「ファイル選択」を押し、手元のプロジェクトの assets/models/generated フォルダにある次の2ファイルを開きます。Macは⌘、WindowsはCtrlを押しながらクリックすると、両方を同時に選べます。',
    helpLocalOnly: '公開アプリでは、この2ファイルを手元に用意してから開きます。',
    helpStart: '試験直径を選んで進む',
    helpDiameter: '症例4では、まず6 mmを選んで「進む」を押します。W/S、ホイール、スライダーでも移動できます。7・8 mmでは確認済みの経路がないため、移動できません。',
    helpFork: '分岐で候補経路を選ぶ',
    helpRoute: '分岐で止まったら「候補経路 1」か「候補経路 2」を選び、もう一度「進む」を押します。分岐の手前まで戻ると、もう一方を試せます。',
    helpView: '外観で先端の位置を確認する',
    helpOverview: '「外観・現在位置」では黄色い点が先端を示します。映像をドラッグすると向きが変わり、「内視鏡」を押すと同じ位置の内視鏡映像に戻ります。',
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
    waiting: 'ファイルはこのブラウザ内で処理します。', loading: '読み込み中…',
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
    home: 'Back to simulator', title: 'CT-derived airway route review',
    empty: 'Choose both local files to view the airway from inside.',
    load: 'Open local files', caseFiles: 'Choose the OBJ and JSON together',
    controls: 'Route controls', diameter: 'Test sphere diameter', route: 'Route', distance: 'Distance along route',
    back: 'Back', forward: 'Forward', reset: 'Return to start',
    keys: 'Move with W/S, the wheel, or the slider. Drag the view or use arrow keys to look around.',
    lookReset: 'Center view', aimSelect: 'Select aimed route',
    inside: 'Endoscope', overview: 'Overview', switchView: 'Switch view',
    overviewKey: 'Yellow: tip · Cyan: traversed · White: candidate paths',
    overviewKeys: 'Drag or use arrow keys to rotate. Switching views preserves the current position.',
    overviewReset: 'Reset overview angle',
    helpTitle: 'How to use', helpClose: 'Close',
    helpLoad: 'Load the two case 4 files',
    helpLocation: 'Open the file picker and select the two files below from the assets/models/generated folder in your local project. Hold Command on Mac or Ctrl on Windows to select both at once.',
    helpLocalOnly: 'Have both files on your device before opening them in the hosted app.',
    helpStart: 'Set the test diameter and advance',
    helpDiameter: 'For case 4, start with 6 mm and select Forward. W/S, the mouse wheel, and the slider also move the scope. No path was verified at 7 or 8 mm, so movement is disabled at those sizes.',
    helpFork: 'Choose a route at the fork',
    helpRoute: 'When you stop at the fork, choose Candidate route 1 or Candidate route 2 and select Forward again. Back up past the fork to try the other route.',
    helpView: 'Find the scope tip in Overview',
    helpOverview: 'In Overview, the yellow dot marks the tip. Drag the view to rotate it. Select Endoscope to return to the view from the same position.',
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
    waiting: 'Files are processed in this browser.', loading: 'Loading…',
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
const overlay = $('review-overlay');
const diameter = $('review-diameter');
const routeSelect = $('review-route');
const goalSelect = $('review-goal');
const slider = $('review-distance');
const controls = [slider, $('review-back'), $('review-forward'), $('review-reset'), $('review-look-reset')];
const aimOverlay = $('review-aim');
const markers = $('review-markers');
const aimButton = $('review-aim-select');
const look = {yaw: 0, pitch: 0};
const orbit = {yaw: 0, pitch: 0};
const viewButtons = [$('review-view-inside'), $('review-view-overview')];
let overview = false;
let lang = localStorage.getItem('endoscopy-lang') === 'en' ? 'en' : 'ja';
let status = 'waiting';
let report;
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
  canvas.setAttribute('aria-label', copy.title);
  $('review-view-switch').setAttribute('aria-label', copy.switchView);
  document.querySelectorAll('[data-review-text]').forEach((element) => {
    element.textContent = copy[element.dataset.reviewText];
  });
  $('review-language').textContent = lang === 'ja' ? 'English' : '日本語';
  updateStatus();
  syncView();
  if (report) {
    updateOptions();
    moveTo(offset);
  } else showPractice();
}

function syncView() {
  viewButtons.forEach((button, index) => {
    button.disabled = !current;
    button.setAttribute('aria-pressed', String(overview === Boolean(index)));
  });
  $('review-overview-key').hidden = !overview || !current;
  $('review-look-reset').textContent = text[lang][overview ? 'overviewReset' : 'lookReset'];
  document.querySelector('[data-review-text="keys"]').textContent = text[lang][overview ? 'overviewKeys' : 'keys'];
  aimOverlay.hidden = !choosing || overview;
  if (overview) aimButton.disabled = true;
}

function setView(next) {
  if (!current) return;
  overview = next;
  syncView();
  viewer.render(current, offset);
}

function updateStatus() {
  $('review-status').textContent = status === 'ready' ? text[lang].ready(report.caseId) : text[lang][status];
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
    canvas.toggleAttribute('data-look', Boolean(current));
    routeSelect.value = choice === null ? '' : String(choice);
    routeSelect.disabled = !current || Boolean(check.trunk && !position.atJunction);
    controls.forEach((element) => { element.disabled = !current; });
    $('review-forward').disabled = !current || offset >= current.length;
    $('review-back').disabled = !current || offset <= 0;
    const copy = text[lang];
    $('review-result').textContent = !current ? copy.unavailable : choosing ? copy.choose :
      check.trunk && choice === null ? copy.approach : copy.passing;
    overlay.hidden = Boolean(current);
    overlay.textContent = current ? '' : copy.unavailable;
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

function adjustLook(yaw, pitch) {
  if (!current) return;
  if (overview) {
    orbit.yaw = (orbit.yaw + yaw) % 360;
    orbit.pitch = Math.max(-75, Math.min(75, orbit.pitch + pitch));
  } else {
    look.yaw = Math.max(-82, Math.min(82, look.yaw + yaw));
    look.pitch = Math.max(-65, Math.min(65, look.pitch + pitch));
  }
  viewer.render(current, offset);
}

function centerLook() {
  Object.assign(overview ? orbit : look, {yaw: 0, pitch: 0});
  if (current) viewer.render(current, offset);
}

class AirwayView {
  constructor(three) {
    this.three = three;
    this.scene = new three.Scene();
    this.camera = new three.PerspectiveCamera(88, 1, 0.08, 90);
    this.overviewScene = new three.Scene();
    this.overviewCamera = new three.PerspectiveCamera(44, 1, 0.5, 3000);
    const overviewLight = new three.DirectionalLight(0xc9ecff, 2);
    overviewLight.position.set(1, 2, 3);
    this.overviewScene.add(overviewLight, new three.AmbientLight(0xb7c4d9, 1.2));
    this.overviewMaterial = new three.MeshStandardMaterial({
      color: 0x6ba5bd, transparent: true, opacity: 0.22,
      depthWrite: false, side: three.DoubleSide,
    });
    this.guideLines = new three.Group();
    this.overviewScene.add(this.guideLines);
    const tipMaterial = new three.MeshBasicMaterial({color: 0xffdb62, depthTest: false, transparent: true});
    this.tip = new three.Mesh(new three.SphereGeometry(2.6, 16, 12), tipMaterial);
    this.tip.renderOrder = 4;
    this.overviewScene.add(this.tip);
    const trailGeometry = new three.BufferGeometry();
    trailGeometry.setAttribute('position', new three.BufferAttribute(new Float32Array(3 * 20000), 3));
    this.trail = new three.Line(trailGeometry, new three.LineBasicMaterial({
      color: 0x70e7fa, depthTest: false, transparent: true,
    }));
    this.trail.frustumCulled = false;
    this.trail.renderOrder = 3;
    this.overviewScene.add(this.trail);
    this.renderer = new three.WebGLRenderer({canvas, antialias: true});
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    this.renderer.setClearColor(0x09070b);
    const light = new three.PointLight(0xffe4d1, 62, 50, 1.6);
    this.camera.add(light);
    this.scene.add(this.camera, new three.AmbientLight(0xffc9c4, 0.23));
    this.material = new three.MeshStandardMaterial({color: 0xb95e62, roughness: 0.46, side: three.BackSide});
    new ResizeObserver(() => {
      const {width, height} = canvas.getBoundingClientRect();
      if (!width || !height) return;
      this.renderer.setSize(width, height, false);
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
      this.overviewCamera.aspect = width / height;
      this.overviewCamera.updateProjectionMatrix();
      if (current) this.render(current, offset);
      else this.clear();
    }).observe(canvas);
  }

  setMesh(mesh) {
    const {three} = this;
    const geometry = new three.BufferGeometry();
    geometry.setAttribute('position', new three.BufferAttribute(mesh.vertices, 3));
    geometry.setIndex(new three.BufferAttribute(mesh.faces, 1));
    geometry.computeVertexNormals();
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
  }

  render(path, position) {
    if (overview) return this.renderOverview(path, position);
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
  }

  renderOverview(path, position) {
    const {three} = this;
    if (this.lastOverviewCheck !== check) {
      for (const line of [...this.guideLines.children]) {
        this.guideLines.remove(line);
        line.geometry.dispose();
        line.material.dispose();
      }
      const bounds = new three.Box3();
      const trunkPoints = check.trunk?.points.length ?? 0;
      const guides = [check.trunk, ...check.targets].filter(Boolean);
      for (const guide of guides) {
        const points = guide.points.slice(guide === check.trunk || !trunkPoints ? 0 : trunkPoints - 1)
                                 .map(point => new three.Vector3(...point));
        for (const point of points) bounds.expandByPoint(point);
        const geometry = new three.BufferGeometry().setFromPoints(points);
        const line = new three.Line(geometry, new three.LineBasicMaterial({
          color: 0xd7e6ed, depthTest: false, transparent: true, opacity: 0.72,
        }));
        line.renderOrder = 2;
        this.guideLines.add(line);
      }
      this.overviewBounds = bounds.getBoundingSphere(new three.Sphere());
      this.lastOverviewCheck = check;
    }
    const {center, radius} = this.overviewBounds;
    const yaw = three.MathUtils.degToRad(24 + orbit.yaw);
    const pitch = three.MathUtils.degToRad(orbit.pitch);
    const fov = three.MathUtils.degToRad(this.overviewCamera.fov / 2);
    const halfAngle = Math.min(fov, Math.atan(Math.tan(fov) * this.overviewCamera.aspect));
    const distance = Math.max(30, radius / Math.sin(halfAngle) * 1.24);
    const direction = new three.Vector3(Math.sin(yaw) * Math.cos(pitch),
                                        Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch));
    this.overviewCamera.position.copy(center).addScaledVector(direction, distance);
    this.overviewCamera.up.set(0, 0, 1);
    this.overviewCamera.lookAt(center);
    this.tip.position.set(...pointAt(path, position));
    const visited = traversedPoints(path, position);
    const attribute = this.trail.geometry.getAttribute('position');
    visited.forEach((point, i) => attribute.setXYZ(i, ...point));
    attribute.needsUpdate = true;
    this.trail.geometry.setDrawRange(0, visited.length);
    this.renderer.render(this.overviewScene, this.overviewCamera);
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

async function loadFiles() {
  const id = ++request;
  const pair = caseFilePair(caseInput.files);
  report = current = check = undefined;
  practice = startPractice(null);
  updateGoals();
  overview = false;
  Object.assign(orbit, {yaw: 0, pitch: 0});
  syncView();
  choosing = false;
  drag = undefined;
  canvas.removeAttribute('data-look');
  aimOverlay.hidden = true;
  [...controls, diameter, routeSelect].forEach((element) => { element.disabled = true; });
  diameter.replaceChildren();
  routeSelect.replaceChildren();
  $('review-result').textContent = '';
  moveTo(0);
  viewer?.clear();
  overlay.hidden = false;
  $('review-branch').hidden = true;
  overlay.textContent = text[lang].empty;
  status = pair ? 'loading' : caseInput.files.length ? 'invalid' : 'waiting';
  updateStatus();
  if (status !== 'loading') return;
  const {mesh: meshFile, report: jsonFile} = pair;
  let mesh;
  let nextReport;
  try {
    if (meshFile.size > 64_000_000 || jsonFile.size > 5_000_000) throw new Error('File too large');
    const [obj, json] = await Promise.all([meshFile.text(), jsonFile.text()]);
    if (id !== request) return;
    mesh = parseMesh(obj);
    nextReport = parseReport(json);
    if (mesh.caseId !== nextReport.caseId) throw new Error('Mismatched cases');
  } catch {
    if (id !== request) return;
    status = 'invalid';
    updateStatus();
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
    return;
  }
  report = nextReport;
  diameter.replaceChildren(...report.checks.map((check, i) => option(`${check.diameter} mm`, i)));
  diameter.disabled = false;
  status = 'ready';
  updateStatus();
  resetDiameter();
}

caseInput.addEventListener('change', loadFiles);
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
$('review-look-reset').addEventListener('click', centerLook);
viewButtons.forEach((button, index) => button.addEventListener('click', () => setView(Boolean(index))));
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
canvas.addEventListener('pointerdown', (event) => {
  if (!current || !event.isPrimary || event.button !== 0) return;
  canvas.focus({preventScroll: true});
  canvas.setPointerCapture(event.pointerId);
  drag = {id: event.pointerId, x: event.clientX, y: event.clientY};
});
canvas.addEventListener('pointermove', (event) => {
  if (drag?.id !== event.pointerId) return;
  adjustLook((event.clientX - drag.x) * 0.45, (drag.y - event.clientY) * 0.45);
  drag.x = event.clientX;
  drag.y = event.clientY;
});
canvas.addEventListener('lostpointercapture', () => { drag = undefined; });
document.addEventListener('keydown', (event) => {
  if ($('help-dialog').open || !current || event.target.matches('input, select, textarea, [contenteditable]') ||
      event.metaKey || event.ctrlKey || event.altKey) return;
  const arrows = {ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, 8], ArrowDown: [0, -8]};
  if (arrows[event.key]) {
    event.preventDefault();
    adjustLook(...arrows[event.key]);
    return;
  }
  if (event.key === 'Enter' && !overview && choosing && highlighted !== null && !event.target.closest('button, a')) {
    event.preventDefault();
    selectRoute(highlighted);
  }
  if (event.key.toLowerCase() === 'w') moveTo(offset + 3);
  if (event.key.toLowerCase() === 's') moveTo(offset - 3);
  if (check?.trunk && /^[12]$/.test(event.key)) selectRoute(Number(event.key) - 1);
});
localize();

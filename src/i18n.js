export const strings={
  en:{title:'Endoscopy Simulator',pair:'Connect phone',reset:'Reset',pcOnly:'PC controls',depth:'INSERTION',controls:'Scope controls',prototype:'PHASE 0 PROTOTYPE',controlHelp:'Drag vertically in the view to insert or withdraw. At a fork, aim toward the desired opening.',advance:'Advance',withdraw:'Withdraw',air:'Air (visual cue)',suction:'Suction (visual cue)',steerX:'Left / right',steerY:'Up / down',axisRoll:'Axis rotation',calibrate:'Reset neutral pose',simplification:'Phone tilt is an educational simplification and does not reproduce real endoscope angle-knob mechanics.',learning:'Learning',explore:'Free exploration',training:'Training',gastric22:'GastroHUN 22-site checklist',bronchialLog:'Observed airway landmarks',limitations:'Important limitations',disclaimer:'Education only — not for diagnosis or clinical use. Anatomy and controls have not been specialist-validated.',synthetic:'The current lumen is procedural synthetic geometry, not a patient-specific reconstruction. CT and endoscopy sources are not matched patients.',pairTitle:'Pair a smartphone',pairHelp:'Open the link by QR. Compare the six-digit code, then approve on this PC. HTTPS is required for phone motion sensors.',pairPreparing:'Preparing a secure session…',approve:'Approve',reject:'Reject',phoneTitle:'Scope controller',sensorStart:'Enable motion control',phoneHelp:'Hold the phone comfortably, enable the sensor, then reset the neutral pose. The same simulated scope view is mirrored here.',trainingAirway:'Wrong-lumen entry: airway entered during an upper-GI training task.',trainingGI:'Wrong-lumen entry: esophagus entered during a bronchoscopy task.',branch:'Fork ahead — steer toward a lumen',connected:'Phone connected',disconnected:'Phone disconnected',sensorDenied:'Motion sensor permission was not granted.',waitingApproval:'Waiting for PC approval',calibrated:'Neutral pose reset'},
  ja:{title:'内視鏡シミュレーター',pair:'スマホ接続',reset:'リセット',pcOnly:'PC単独操作',depth:'挿入長',controls:'内視鏡操作',prototype:'PHASE 0 試作',controlHelp:'映像を上下にドラッグして挿入・抜去できます。分岐では目的の開口部に先端を向けます。',advance:'挿入',withdraw:'抜去',air:'送気（表示のみ）',suction:'吸引（表示のみ）',steerX:'左右湾曲',steerY:'上下湾曲',axisRoll:'軸回転',calibrate:'基準姿勢をリセット',simplification:'スマートフォン傾斜は教育用の簡略操作であり、実機のアングルノブ操作を再現するものではありません。',learning:'学習',explore:'自由探索',training:'手技訓練',gastric22:'GastroHUN 胃内22部位',bronchialLog:'観察済み気道ランドマーク',limitations:'重要な制約',disclaimer:'教育専用で、診断・臨床用途には使用できません。解剖と操作は専門医検証前です。',synthetic:'現在の内腔は手続き的な合成形状で、患者別再構成ではありません。CTと内視鏡画像は同一患者由来ではありません。',pairTitle:'スマートフォンを接続',pairHelp:'QRのリンクを開き、6桁番号を照合してPCで承認してください。姿勢センサーにはHTTPSが必要です。',pairPreparing:'安全なセッションを準備中…',approve:'承認',reject:'拒否',phoneTitle:'内視鏡コントローラー',sensorStart:'姿勢センサーを開始',phoneHelp:'持ちやすい姿勢でセンサーを許可し、基準姿勢をリセットしてください。同じ内視鏡映像をこの画面にも表示します。',trainingAirway:'誤挿入警告：上部消化管課題中に気道へ進入しました。',trainingGI:'誤挿入警告：気管支鏡課題中に食道へ進入しました。',branch:'分岐です。目的の内腔へ先端を向けてください',connected:'スマホ接続中',disconnected:'スマホ未接続',sensorDenied:'姿勢センサーが許可されませんでした。',waitingApproval:'PCでの承認待ち',calibrated:'基準姿勢をリセットしました'}
};
strings.en.airwayReview = 'CT airway review';
strings.ja.airwayReview = '実CT気道レビュー';
Object.assign(strings.en, {
  depth: 'INSERTION (MODEL UNITS)',
  branchSelected: 'Current steering leads to',
  anatomyLabels: 'Anatomy labels',
  laryngealOpening: 'Laryngeal inlet (airway)',
  esophagealOpening: 'Esophageal inlet',
  pairReady: 'Scan the QR code and compare the approval code.',
  pairRetry: 'Could not connect. Close and reopen the pairing dialog to try again.',
  qrUnavailable: 'Open the pairing link below.',
  renewPair: 'Disconnect phone and create a new QR code',
  motionWaiting: 'Phone paired · PC controls active',
  sensorWaiting: 'Move the phone slightly to initialize motion controls.',
  sensorUnavailable: 'Motion controls require HTTPS and a supported motion sensor.',
  mirrorLive: 'PC view live',
  mirrorWaiting: 'Waiting for the PC view',
  rescan: 'Pairing ended. Scan a new QR code from the PC.',
  trainingTarget: 'Training target',
  targetPending: 'Target pending',
  targetReached: 'Target reached',
  wrongEntries: 'Wrong-lumen entries',
  exploreAirway: 'You entered the airway. For upper-GI exploration, withdraw to the pharynx and enter the esophagus.',
  gastric22: 'GastroHUN 22 codes · position demo',
});
Object.assign(strings.ja, {
  depth: '挿入量（モデル単位）',
  branchSelected: '現在の操作で進む先 →',
  anatomyLabels: '解剖学的名称',
  laryngealOpening: '喉頭入口（気道）',
  esophagealOpening: '食道入口',
  pairReady: 'QRコードを読み取り、承認番号を照合してください。',
  pairRetry: '接続できませんでした。接続画面を閉じて、もう一度開いてください。',
  qrUnavailable: '下の接続リンクを開いてください。',
  renewPair: 'スマホを切断して新しいQRコードを作成',
  motionWaiting: 'スマホ接続済み・PC操作中',
  sensorWaiting: 'スマホを軽く動かして姿勢操作を開始してください。',
  sensorUnavailable: '姿勢操作にはHTTPSと対応する姿勢センサーが必要です。',
  mirrorLive: 'PC映像に同期中',
  mirrorWaiting: 'PCの映像を待っています',
  rescan: '接続が終了しました。PCで新しいQRコードを表示して読み取ってください。',
  trainingTarget: '課題の到達先',
  targetPending: '目標未到達',
  targetReached: '目標到達',
  wrongEntries: '誤挿入回数',
  exploreAirway: '気道に進入しました。上部消化管を探索する場合は、咽頭まで戻って食道へ進んでください。',
  gastric22: 'GastroHUN 22コード（位置判定の試作）',
});
export let lang=localStorage.getItem('endoscopy-lang')||((navigator.language||'').startsWith('ja')?'ja':'en');
export function t(key){return strings[lang][key]||key}
export function setLanguage(next){lang=next;localStorage.setItem('endoscopy-lang',lang);document.documentElement.lang=lang;document.querySelectorAll('[data-i18n]').forEach(el=>el.textContent=t(el.dataset.i18n));document.getElementById('language').textContent=lang==='en'?'日本語':'English';window.dispatchEvent(new CustomEvent('languagechange'))}


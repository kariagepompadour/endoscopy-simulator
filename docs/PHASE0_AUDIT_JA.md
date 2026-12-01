# Phase 0 調査報告

調査日：2026-12-01

開始時の本フォルダには `reference_data/` 配下の7 ZIP（合計約14GB）と `.DS_Store` のみがあり、すべて未展開でした。全ZIPを `unzip -tq` で実展開CRC検査し、すべて合格しました。AeroPathは83ファイル（NIfTI 81＋README＋license）、BM-BronchoLC非肺癌はmacOSリソースフォークを含む2,738ファイル（実画像パス1,262）、GastroHUNはJPG 8,834＋CSV 2、HyperKvasirはJPG 10,662＋CSV＋license、UAAL clinicalはPNG 3,814＋COCO JSON 2、可視化ZIPはPNG 41＋スクリプト1です。展開・変更はしていません。`python3 scripts/audit_reference_data.py --crc` で再現できます。

優先参照元 `../abdominal ultrasound simulator` には、Web通信、QR承認、姿勢許可・基準化、日英UI、レスポンシブ表示、ローカルTLS、Render向けサーバー、静的配信許可リスト、セキュリティテスト、qrcodejs、加工済みSPL/BodyParts3D資産があります。一方、約365KBの単一HTMLは超音波固有処理と密結合です。

`../cardiac-ultrasound-simulator` には `app/js/phoneprobe.js`、`app/relay.py`、`app/serve.py` としてより明瞭に分離された後継実装があります。通信自体は腹部エコーからの移植であることも記録されています。

そこで、腹部エコーの安全な承認・通信意味論とシリーズの視覚言語を継承し、心エコーのモジュール分割を参考にしながら、内視鏡固有の描画・入力変換を新規実装しました。既存2プロジェクトは変更しておらず、実行時依存もありません。

進捗は、Phase 0の棚卸しとライセンス一次判定を完了、Phase 1は合成足場のみ、Phase 2は連続操作足場のみで解剖未検証、Phase 3は基本照明・材質・広角、Phase 4は通信試作とサーバーテストまで、Phase 5は観察状態の足場のみです。Phase 6–7は未完了で、push・公開は行っていません。


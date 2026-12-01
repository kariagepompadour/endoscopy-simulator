# 解剖・画像データ出典

調査日：2026-12-01。「利用可能」はローカルで読めるという意味で、組込み・再配布許可済みという意味ではありません。

| 出典 | ローカル確認 | 用途 | ライセンス確認 | 判断 |
|---|---|---|---|---|
| GastroHUN | JPG 8,834枚、患者フォルダ387、分割CSV 2件 | 胃内22部位と粘膜参考 | ZIP内ライセンスなし。公式リポジトリは CC BY-NC 4.0、論文引用要請、競技利用は許可要 | コードと教育ラベルに引用。画像/派生物をMIT扱いせず、ホスト利用の非営利条件を再確認 |
| HyperKvasir | 10,662画像・23分類、上部消化管7分類 | 粘膜、Z-line、幽門、反転胃 | ZIP内 `license.txt` は CC BY 4.0 | 参考候補。現在は画像を同梱しない |
| AeroPath | 27 CTA、症例ごとCT/気道/肺の計81 NIfTI | 気管支形状・中心線 | ZIP内に CC BY 4.0 全文 | Phase 1有力候補。ただし肺癌精査・病変を含むため正常扱いせず症例選定と専門家確認が必要 |
| BM-BronchoLC 非肺癌 | `__MACOSX`を除く画像パス1,262、JSON 3種 | 気管支粘膜とランドマーク | Figshare v3でCC BY 4.0、ZIPのチェックサム一致 | 画像参照候補。症例の抽出前に論文との件数差を確認 |
| UAAL clinical | PNG 3,814、注釈10,330 | 声帯、声門、喉頭蓋など | Figshare v4でCC BY 4.0、ZIPのチェックサム一致 | 経鼻内視鏡の画像参照候補 |
| UAAL 可視化 | PNG 41、Pythonスクリプト1 | 注釈の確認 | Figshare v4でCC BY 4.0、ZIPのチェックサム一致 | 注釈の参照候補 |
| SPL Abdominal Atlas | `reference_data/SPL-Abdominal-Atlas/abdomen-2016-09.zip` の全CRC検査に合格。CTの `Data/I.nrrd`、ラベルの `Data/seg.nrrd`、`Data/Model_13_stomach_and_duodenum.vtk` を確認 | 胃・十二指腸の位置と外形の比較 | 同梱の `LICENSE.md` は3D Slicer Licenseを指定 | TotalSegmentatorと比較。粘膜や内視鏡での見え方は別資料で確認 |
| BodyParts3D | `reference_data/BodyParts3D/isa_BP3D_4.0_obj_99.zip` を確認。全エントリのCRC検査に合格 | 舌・喉頭蓋・舌骨・喉頭軟骨・声帯靭帯などの位置関係 | DBCLSの表示はCC BY 4.0 | 20構造を元の座標で整理。口腔・咽頭の内腔は別途検証する。[上部接続部の調査](PHASE1_UPPER_JUNCTION_JA.md) |
| TotalSegmentator v2.0.1 small | 心エコー側に3,244,617,817 byte ZIP。胃・食道・気管・十二指腸マスクあり | 消化管連続性の症例選定 | ローカルZIP内ライセンスなし、公式データは CC BY 4.0 | 有力候補。既存プロジェクトは読み取りのみ。臓器マスクは粘膜内腔の正解形状ではない |

証拠URLとDOIは[英語版](ANATOMY_SOURCES.md)に集約しています。

## 追加で必要な資料

1. TotalSegmentator/AeroPathの症例ID、病変、マスク完全性、到達分岐世代、専門家承認を含む症例選定表。
2. 口腔・咽頭・喉頭蓋・声門・食道入口を一続きに検証できる、専門家確認済みで再利用可能なCT/MRIまたは注釈資料。

## 配布版のライセンス確認

Figshareの公式メタデータで両データセットのCC BY 4.0表記を確認しました。ローカルの該当ZIP 3件は公開元のMD5チェックサムと一致しました。派生資産を公開する場合は、出典・ライセンスへのリンク・改変内容を表示します。[BM-BronchoLC v3](https://api.figshare.com/v2/articles/24243670/versions/3)・[UAAL v4](https://api.figshare.com/v2/articles/26342779/versions/4)


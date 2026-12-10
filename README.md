# 2Dアクション ボス戦試作（Phaser版）

ブラウザで遊べる2Dアクションのボス戦試作。Phaser 3 で作り直した版。

## 遊び方

- このフォルダでローカルサーバーを立てて `index.html` を開く
  （例: `python3 -m http.server 8000` → http://localhost:8000/ ）
- ESモジュールを使うため、ファイルを直接開く（file://）と動きません
- 操作: ←→移動 / ↑ジャンプ / Z斬る / Xガード（押しっぱなし）/ Cカウンター / Shiftステップ / Rリスタート
- 右上の「設定」でキー割り当てとコントローラー割り当てを変更できます

## 構成（コードレビュー用）

```
index.html          入口
vendor/             Phaser 3.60 本体（同梱）
src/
  main.js           Phaser設定とScene登録
  scenes/           場面（Boot / Tutorial / Boss1）
  entities/         プレイヤーとボスの入れ物
  components/       行動1つ＝ファイル1つ（入力・移動・戦闘・表示・ボス）
  state/            状態機械（行動の切り替え）
  data/             攻撃データ表と調整値（数値はここだけ）
  ui/               HUDと設定画面（表示だけ）
  core/             EventBus（連絡役）とカメラ演出
  assets/           アニメーション定義と実測メタ
assets-data/        画像アトラス（base64のJSモジュール。バイナリを置かないため）
tools/              素材ビルドと検証スクリプト
```

- 攻撃の調整 → `src/data/attacks.js` と `src/data/tuning.js`
- ボスの動き → `src/state/BossStates.js` と `src/components/boss/`
- 場面の流れ → `src/scenes/TutorialScene.js`
- ★仮置きの数値はプレイで調整前提

## 素材について

- プレイヤーの剣は現在「反りのある刀」の絵で仮置き。直剣版に差し替え予定
  （差し替えは素材PNGを替えて `tools/build_assets.py` を再実行するだけ）
- 画像は `assets-data/*.js` にbase64で入っている（GitHubへバイナリを置かないため）

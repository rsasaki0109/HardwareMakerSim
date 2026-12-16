# Hardware Maker Sim 🔧

An interactive simulator for learning hardware product development, from design and prototyping to testing and manufacturing.

ハードウェア製品開発（企画 → 設計 → EVT → DVT → 認証 → PVT/量産 → 発売）をブラウザで体験しながら学べるシミュレーターです。

## 遊び方

1. **製品を選ぶ** — スマートウォッチ / Bluetoothスピーカー / ロボット掃除機
2. **企画** — ターゲット顧客・価格・販売地域を決める（市場調査で顧客ニーズが判明）
3. **設計** — SoC・バッテリー・無線・基板・筐体・防水・ファーム体制を選ぶ。性能/コスト/リスクのトレードオフ
4. **EVT** — 試作して隠れた設計リスクを発見・修正（ここでの修正が一番安い）
5. **DVT** — 熱・落下・EMC・電池・防水・ファーム試験を並行実施
6. **認証** — FCC / CE / 技適 / PSE / UN38.3。EMCリスクが高いと不合格に
7. **PVT/量産** — EMS工場・金型・PVT・出荷検査・生産数を決める
8. **発売** — 12ヶ月の販売をシミュレーション。見逃した不具合は返品・リコールとして表面化

学べる概念: BOM, NRE, EVT/DVT/PVT, 10倍の法則 (Rule of 10), モジュラー認証, 歩留まり, MOQ, 金型寿命, AQL, 運転資金 など。

進行状況はブラウザの localStorage に自動保存されます。

## ローカルで動かす

ビルド不要の静的サイトです（Vanilla JS / ES Modules）。

```bash
python3 -m http.server 8000
# http://localhost:8000 を開く
```

## GitHub Pages で公開する

- **方法A (ブランチから公開)**: Settings → Pages → Source を「Deploy from a branch」にし、`main` / `(root)` を選択。
- **方法B (Actions)**: Settings → Pages → Source を「GitHub Actions」にすると、`main` への push で `.github/workflows/pages.yml` が自動デプロイします。

公開URL: `https://<user>.github.io/<repo>/`

## 構成

```
index.html        画面の骨組み
css/style.css     スタイル
js/data.js        製品・部品・試験・認証・工場などのゲームデータと解説文
js/sim.js         ゲームロジック（DOM非依存）
js/main.js        描画とUI操作
```

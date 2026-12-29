# 旧 GitHub Pages の移転案内

`okathira-dev.github.io` の旧 URL に置く静的な案内とデータ取り出しページです。移管前の利用者が同じ端末・ブラウザーで開くと、残っている対象データを端末内に保存できます。

| 旧パス | 新サイト | 取り出せるもの |
| --- | --- | --- |
| `/opencollidoscope-web/` | [Open Collidoscope](https://okathira.github.io/opencollidoscope-web/) | 現在の設定、名前付きプリセットを個別の JSON で保存。録音は対象外 |
| `/client-web-api-sandbox/` | [Client Web API Sandbox](https://okathira.github.io/client-web-api-sandbox/) | エンコーダーの検査設定、最新結果、直前の完了結果 |
| 上記 Sandbox 配下の 10 ツール | [対応表](build.mjs) の同名ページ | エンコーダー検査のページでは Sandbox の入口と同じ救済機能を利用可能 |

両サイトの旧オリジンは共通です。転送先は固定し、クエリーとフラグメントは引き継ぎません。新サイトへ保存データを送信せず、旧データも消去・上書きしません。未知のパスには 404 の手動案内を返します。移管元と同じ名前でプロジェクトリポジトリを作り直すと、[既存の Git 転送が失われます](https://docs.github.com/en/repositories/creating-and-managing-repositories/transferring-a-repository)。

## ビルドと検証

Node.js 24 の現行パッチ版を使います。配信用のファイル生成に外部パッケージは不要です。

```sh
npm ci --ignore-scripts
npx playwright install chromium --only-shell
npm test
npm run build
```

生成先は `dist/` です。テストでは Chromium の通信を差し替え、旧 URL と新 URL を合成データで検証します。取り出しと自動転送は旧ホストの既知のパスだけで動作します。localhost では手動リンクとレイアウトを確認できます。

## 公開と切り戻し

push と PR は検証のみです。公開する際はリポジトリの Pages の公開元を GitHub Actions に設定し、Actions の **Verify and publish migration pages** を `main` から手動実行します。公開物は `dist/` のみです。

1. 最初は `manual`（`npm run build`）で案内と取り出しを公開します。旧 URL の末尾スラッシュの有無、`index.html`、既知のツール別リンク、未知のパスを確認します。
2. 同じブラウザーで設定が残る場合、破損時、保存拒否時、旧 Service Worker が有効な場合を検証します。検証用プロファイルと合成データを使い、実利用者のデータを消さないでください。
3. 自動転送を有効にする際は `auto`（`npm run build:auto`）を選びます。対象のデータがある場合や読み取りに失敗した場合は元ページに留まります。他の 9 ツールには対象データがなく、対応する固定 URL に移動します。JavaScript 無効時は手動リンクが残ります。
4. 誤転送やループがあれば `manual` で再公開します。旧サイトと保存領域は維持し、救済操作とリポジトリの転送を再確認します。

## 保存形式

- [Open Collidoscope の設定](https://github.com/okathira/opencollidoscope-web/blob/main/src/domain/config/config-manager.ts) は `collidoscope-config` と `collidoscope-presets`。新サイトの既存値を控え、各 JSON の取り込み前にリセットして、最後に現在の設定を戻します。
- [Sandbox の旧版](https://github.com/okathira/client-web-api-sandbox/tree/02e964bb4d970d717a4cc74843d6397a415c2cff/src/encoder-capability-inspector) は `encoder-capability-inspector/preferences` と IndexedDB `encoder-capability-inspector` の `reports/latest`。DB の作成は中止し、既存の v1 を読み取り専用で開きます。レポート v3 は [旧版の形式](https://github.com/okathira/client-web-api-sandbox/blob/02e964bb4d970d717a4cc74843d6397a415c2cff/src/encoder-capability-inspector/domain/export.ts) で出力し、`previousCompleted` は別ファイルに分けます。検査結果は記録用です。実行設定は新サイトで再入力します。

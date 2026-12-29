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

公開元は GitHub Actions です。push と PR では検証のみ行います。公開するには Actions の **Verify and publish migration pages** を `main` から手動実行します。配信するのは `dist/` のみです。

- **通常の公開**では既定の `auto`（`npm run build:auto`）を使います。移行対象の保存データがない場合に自動転送します。データが残っている場合や確認に失敗した場合は旧ページに留まります。エンコーダー検査以外の Sandbox の 9 ツールは、対応する固定 URL に移動します。JavaScript 無効時は手動リンクが残ります。
- **切り戻し**には `manual`（`npm run build`）を選んで再公開します。自動転送を停止し、手動リンクとデータ取り出し機能を維持します。

公開後は旧 URL の末尾スラッシュの有無、`index.html`、各ツールのリンク、未知のパスを確認します。検証用ブラウザーと合成データを使い、保存データの有無、破損、読み取り拒否、旧 Service Worker が有効な場合を試します。

## 依存関係の更新

Dependabot が Playwright と GitHub Actions を毎日確認し、リリースから 3 日経過した更新の PR を作成します。旧サイトの Service Worker を再現する `coi-serviceworker` はバージョン更新の対象から外しています。Playwright 更新時はローカルでも Chromium を再インストールしてください。

## 保存形式

- [Open Collidoscope の設定](https://github.com/okathira/opencollidoscope-web/blob/main/src/domain/config/config-manager.ts) は `collidoscope-config` と `collidoscope-presets`。新サイトの既存値を控え、各 JSON の取り込み前にリセットして、最後に現在の設定を戻します。
- [Sandbox の旧版](https://github.com/okathira/client-web-api-sandbox/tree/02e964bb4d970d717a4cc74843d6397a415c2cff/src/encoder-capability-inspector) は `encoder-capability-inspector/preferences` と IndexedDB `encoder-capability-inspector` の `reports/latest`。DB の作成は中止し、既存の v1 を読み取り専用で開きます。レポート v3 は [旧版の形式](https://github.com/okathira/client-web-api-sandbox/blob/02e964bb4d970d717a4cc74843d6397a415c2cff/src/encoder-capability-inspector/domain/export.ts) で出力し、`previousCompleted` は別ファイルに分けます。検査結果は記録用です。実行設定は新サイトで再入力します。

# サーバー用プログラムのパネル

メニューバーの「パネル」→「サーバー用プログラム」で、HTTP の要求に答えるスクリプトを、Cloudflare Workers で動くプログラムに変換します。変換できないブロックがあれば一覧にし、「ブロックを表示」でそのブロックへ移ります。変換できたら、ZIP で保存して `deploy` コマンドで公開します。作品フォルダを GitHub のリポジトリに置いている場合は、GitHub Actions で公開する手順と、リポジトリに加えるファイルも表示します（0.2.0 以降、[#1373](https://github.com/kubohiroya/turbowarp-plus-editor/issues/1373)）。

変換はブラウザーの中だけで行い、送信も公開もしません。Cloudflare の鍵は扱いません。GitHub から公開するときの鍵は、利用者が GitHub のリポジトリの Secrets に登録します。変換器は、最初に変換するときに読み込みます。

## 構成

- 画面・文言・テスト: [turbowarp-plus-editor-server-compiler](https://github.com/kubohiroya/turbowarp-plus-editor-server-compiler)
- 変換と公開コマンド: [turbowarp-http-server](https://github.com/kubohiroya/turbowarp-http-server) の `/compiler` と `deploy`
- 表示先、「パネル」メニュー、ブロックへの移動: [turbowarp-plus-editor-workbench](https://github.com/kubohiroya/turbowarp-plus-editor-workbench) の `server-compiler-panel`（0.103.0 以降）

本リポジトリは、作品の題名、表示先、言語を渡すだけです（`site/plus-integration.ts` の `plusServerCompilerPanel`）。

Desktop 版の別ウィンドウは、Desktop 側の `server-compiler` の別窓が有効なときに使えます。

## 切り戻し

この結線を戻すと、項目がなくなります。作品には何も保存しないので、影響しません。

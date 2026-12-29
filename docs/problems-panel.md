# エラー・警告パネル

メニューバーの「パネル」→「エラー・警告」で、作品全体のエラーと警告を一覧にします。行を押すと、そのブロックへ移ります。

一覧にするのは、ブロックに付いた「!」、作品の実行中に見つかったコンパイルエラー、Named Functions が無名関数の中のブロックに付ける「⚠」（Named Functions 0.28.0 以降）です。デバッガーのログと、機能拡張の読み込みの失敗（[作品の診断](project-tools.md)）は含みません。

## 構成

一覧の収集・画面・文言・テストは [turbowarp-plus-editor-workbench](https://github.com/kubohiroya/turbowarp-plus-editor-workbench) の `problems-panel` が持ちます。本リポジトリは、表示先、言語、ブロックの名前を渡すだけです（`site/plus-integration.ts` の `plusProblemsPanel`）。Workbench 0.102.0 以降が必要です。

Desktop 版の別ウィンドウは、Desktop 側の `problems` の別窓が有効なときに使えます。

## 切り戻し

この結線を戻すと、項目がなくなります。作品には何も保存しないので、影響しません。

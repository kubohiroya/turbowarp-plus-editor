# 複数プロジェクトの編集状態の共有（workspace-hub）

基準：2026-12-08。設計と段階1のテストが済み、実装はまだ。

同じブラウザーで開いた複数のプロジェクトの編集状態を SharedWorker にまとめ、各タブをその状態を操作する UI にする。エピックは [#992](https://github.com/kubohiroya/turbowarp-plus-editor/issues/992)、構想は [#986](https://github.com/kubohiroya/turbowarp-plus-editor/issues/986)。

## 置き場所と責務

- 実装本体とテストは family の [turbowarp-plus-editor-workspace-hub](https://github.com/kubohiroya/turbowarp-plus-editor-workspace-hub)（MPL-2.0）に置く。
- 本リポジトリは、版の固定と、既存の差し込み口への結線だけを持つ。結線する口と、本リポジトリに置く最小限のテストは、詳細設計の8章で定める。
- 段階1・2では、Scratch GUI のリポジトリを変えない。

## 設計

| 工程 | 文書・記録 |
| --- | --- |
| 実現可能性の検証（[#987](https://github.com/kubohiroya/turbowarp-plus-editor/issues/987)） | [検証の記録](https://github.com/kubohiroya/turbowarp-plus-editor-workspace-hub/blob/main/docs/feasibility.ja.md)、[検証の結論](https://github.com/kubohiroya/turbowarp-plus-editor/issues/987#issuecomment-7499016007) |
| 基本設計（[#988](https://github.com/kubohiroya/turbowarp-plus-editor/issues/988)） | [basic-design.ja.md](https://github.com/kubohiroya/turbowarp-plus-editor-workspace-hub/blob/main/docs/basic-design.ja.md)、[合意](https://github.com/kubohiroya/turbowarp-plus-editor/issues/988#issuecomment-7499283816) |
| 詳細設計（[#989](https://github.com/kubohiroya/turbowarp-plus-editor/issues/989)） | [detailed-design.ja.md](https://github.com/kubohiroya/turbowarp-plus-editor-workspace-hub/blob/main/docs/detailed-design.ja.md)、型は [src/types.ts](https://github.com/kubohiroya/turbowarp-plus-editor-workspace-hub/blob/main/src/types.ts) |
| テストの作成（[#990](https://github.com/kubohiroya/turbowarp-plus-editor/issues/990)） | 段階1のテストを [test/](https://github.com/kubohiroya/turbowarp-plus-editor-workspace-hub/tree/main/test) に置いた。実装の前なので、CI は全件が `NotImplementedError` で失敗していることを確かめる。本リポジトリの PE-01〜08 は todo として記録し、実装（#991）のときに移す |
| 実装（[#991](https://github.com/kubohiroya/turbowarp-plus-editor/issues/991)） | 未着手 |

## 本リポジトリに関わる決定

- 既定で有効にする（段階1・2）。結線のコミットを戻すと、従来の単独のタブの動作に戻る。
- 保存の口 `prepareProjectSb3Save` に、`scripts/site/connect-project-save.cts` が4つ目の引数で保存先を渡す（2026-12-08 合意）。
- 作品フォルダの保存は `saveWithLock` を包んで調停する。
- Desktop は段階1の対象外とする（2026-12-08 合意）。

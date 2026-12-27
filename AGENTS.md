# TurboWarp Plus Editor 作業ルール

## 実装の置き場所

- 新しい機能の実装本体は、turbowarp-plus family の別パッケージ（MPL-2.0、`turbowarp-plus-editor-*`）に置く。本リポジトリには、版の固定と、パッケージの口を GUI に渡す結線だけを置く（[構成・責務・ライセンス](https://github.com/kubohiroya/turbowarp-plus-packages/blob/main/docs/editor-architecture.ja.md)）。
- 以前の `packages/editor-*` は、すべて family のパッケージへ移した（[移行計画の段階7](https://github.com/kubohiroya/turbowarp-plus-packages/blob/main/docs/editor-migration-plan.ja.md#段階7-plus-editorの-packageseditor--をfamilyへ移す)）。本リポジトリにワークスペースのパッケージを作り直さない。
- 置き場所に迷うときは、設計や issue を書く段階で、どのリポジトリに入れるかを先に決める。

## 名称の表記

- エディターの正式名称は `TurboWarp Plus Editor`、短縮名は `Plus Editor` とする。スペースや記号を使えない場所では `turbowarp-plus-editor` と書く。`TurboWarp-Plus-Editor` や単独の `Editor` での呼称は、README・ドキュメント・ガイド・アプリ内表記に使わない。ファミリーの正式名称は `TurboWarp Plus`、短縮名は `Plus` とし、スペースや記号を使えない場所では `turbowarp-plus` と書く。`TurboWarp-Plus` や `TurboWarp Plus Project` は使わない。`TurboWarp Plus` と `Plus` はファミリーとそのカタログ・ブランドの名前で、エディターを指さない（[責務と配信](docs/architecture.md)）。

## パッケージ名

- このプロジェクトの機能パッケージは `turbowarp-plus-editor-*` と命名する。`turbowarp-editor` および `turbowarp-editor-*` はパッケージ名に使用しない。作業開始前に合意済みの既存パッケージを確認し、別パッケージを作成する場合は事前にユーザーと合意する。

## 新機能の既定値

- このリポジトリの新機能は原則として既定で有効にする。動作確認と切り戻し手順を用意する。段階導入のため既定 OFF にする場合は、対象機能と条件を事前に合意する。

## Scratch GUI の変更を最小限にする

- この節の決まりは、`scratch-vm` など、本家からフォークしたほかのリポジトリにも当てはめる。
- 本家からのフォークに残す差分は、原則として口（ホストが値を渡せる、省略可能な接続箇所）だけにする。口につなぐ実装とそのテストは `turbowarp-plus-editor-*` などの機能パッケージに置き、`site/` で結線する。口にできない本家の不具合の修正などを残すときは、理由を示してユーザーと合意する。口だけで済むようになったフォークは、本家の版の固定に戻す。
- この境界は、GPL 3.0 の本家コードが機能パッケージへ持ち込まれる範囲を抑え、本家への追従と本家向け PR の作成・レビューを容易にするために維持する。分離時は本家コードを移植せず、必要なデータ・コールバック・公開 API を渡す。コードの由来とライセンスを確認し、移動だけでライセンス上の扱いが変わると判断しない。
- 機能の UI、文言、状態管理、対象の照合、更新処理は、機能を所有する独立パッケージで実装・検証する。TurboWarp Plus Editor 本体は、依存の固定、起動設定、既存の接続口への組み込みを担当する。機能本体を TurboWarp Plus Editor 本体や Scratch GUI に実装してはならない。
- テストも同じ扱いにする。TurboWarp Plus Editor 本体では、コードと同じくテストの実装も原則として行わない。機能の振る舞いは、その機能を所有するパッケージのテストで確かめる。上流で検証すれば、Plus Editor の CI が速くなり、開発が楽になる。Plus Editor に置いてよいのは、版の固定と GUI への結線を確かめる最小限のテストと、この境界を守らせる検査（`test/package/feature-ownership.test.ts`）だけとする。既存テストの移管記録は [#741](https://github.com/kubohiroya/turbowarp-plus-editor/issues/741)、残件・実行証拠・切り戻しは [#823](https://github.com/kubohiroya/turbowarp-plus-editor/issues/823) を参照する。
- `site/` の結線には、利用者に見せる文言を書かない。文言は機能を所有するパッケージから受け取る。`feature-ownership.test.ts` が `site/` の日本語の文字列を検出して止める。
- 着手時に、既存の独立パッケージと `site/source.json` が固定する Scratch GUI の既存接続口を確認する。既存の接続口を使える場合は Scratch GUI の差分をゼロにする。変更が必要な場合も、本家にないファイルの追加は原則ゼロとし、既存ファイルの変更は不可欠な接続口の行に絞る。接続口が未使用のときは GUI 単体の従来動作を維持する。この確認は製品向け・試作用を含む別の作業ツリーにも適用する。
- Scratch GUI への push、PR 作成、PR 更新の前に、最新の対象 base からの全差分を読む。既存の作業差分を含めて変更ファイルごとに必要性を確認し、独立パッケージが担う変更や無関係な変更を公開差分から外す。残った差分と各ファイルの必要性をユーザーに提示し、その Scratch GUI リポジトリ・操作・差分に対する明示承認を得る。Plus Editor の「PR 化してマージ」の指示を、この承認に流用しない。
- マージは CI 待機と別の操作にする。待機完了後に最新の base、PR の head、実際の公開差分、ユーザーの指示を再確認してから実行する。base や head の更新で承認済みの差分が実質的に変わった場合は再提示し、承認を得るまで公開操作を止める。

## 固定 Plus Editor ビルドの利用開始時

- Desktop の組み込み renderer などで固定 Plus Editor ビルドを使うときは、作業や検証を始める前に、対象の配布元ブランチの最新コミットをリモートで確認する。Desktop の場合は Plus Editor の `main` と `config/plus-renderer.json` の固定コミットを照合する。
- 固定コミットが古ければ、互換性を確認して固定先を更新し、対応する依存を揃えて再ビルドする。起動対象の成果物の `build-info.json` も確認し、固定先と実際に検証するビルドのリビジョンを一致させる。意図して旧版を使う場合は、理由とリビジョンを明記し、その結果を最新版の検証と区別する。

## ローカル CI と E2E

- Desktop 版を含め、通常のローカル CI・E2E はヘッドレスで実行する。別の作業ツリーでも同じ基準を適用する。単体テスト、ビルド、ヘッドレスのブラウザー統合テストを変更範囲に応じて使う。
- OS のマウスカーソルを動かす、ウィンドウを表示する、または OS のフォーカスを切り替える検証は、ユーザーが今回の作業でその実行を明示的に依頼した場合に限る。一般的な E2E・CI・PR の検証依頼には含めない。起動前に環境変数と呼び出し先を確認し、`TW_PLUS_NATIVE_INPUT=1`、`E2E_HEADED=1`、`E2E_NATIVE=1`、`--headed`、実入力ドライバーを経由する起動もこの条件に従う。
- `test/stage3/check-desktop.ts` など画面付きの Electron を起動する検証には、実マウスを使わないモードでも同じ条件を適用する。実入力処理、ウィンドウ接続、OS・ブラウザー・Desktop アプリなどの前提が同じなら、既存の実機検証結果を再利用する。前提が変わり、ヘッドレスで代替できない項目は未検証として報告する。

# TurboWarp Plus Editorの責務と配信

本リポジトリは、TurboWarp Plus Editorの統合・検証・GitHub Pages配信を所有します。名称は次のとおり統一します。

- 正式名称は **TurboWarp Plus Editor** です。
- 短縮名は **Plus Editor** です。単独の「Editor」「Plus」でエディターを指しません。
- スペースや記号を使えない場所（パッケージ名・リポジトリ名・URL・ファイル名・識別子など）では **`turbowarp-plus-editor`** と書きます。`TurboWarp-Plus-Editor` のようなハイフン区切りの大文字表記は使いません。
- ファミリーの正式名称は **TurboWarp Plus** です。エディターではなく、ファミリーとその拡張カタログ・ブランドを指します。
- ファミリーの短縮名は **Plus** です（例：Plus形式の拡張、Plusファミリー）。
- スペースや記号を使えない場所では **`turbowarp-plus`** と書きます（例：`turbowarp-plus-packages`）。`TurboWarp-Plus`・`TurboWarp Plus Project` などの表記は使いません。

## 依存方向

- `scratch-gui` フォークは、本家にないファイルを持たず、任意の差し込み口 `plusIntegration()` だけを持ちます（[差し込み口の設計](plus-integration-sockets.md)）。
- 追加機能の実装は、npmに公開されたファミリーパッケージ（`@kubohiroya/turbowarp-*`・`@kubohiroya/turbowarp-plus-editor-*`）が持ちます。本リポジトリは実装のパッケージを持ちません。
- 本リポジトリは、それらを `site/` の接続コードで差し込み口へ渡し、固定したGUI・VM・Packagerからビルドして、案内画面・ブランド・編集ボタン・統合検証と配信を所有します。
- 上流のパッケージは本リポジトリやGUIを取得・ビルド・配信しません。設計の基準は[turbowarp-plus-packagesの設計書](https://github.com/kubohiroya/turbowarp-plus-packages/blob/main/docs/editor-architecture.ja.md)です。

機能ごとの移管先と公開 API の境界は[上流への責務移管](upstream-feature-ownership.md)を参照してください。
上流で公開した npm の完全版を固定し、lockfile の配布元・integrity と導入版を照合します。機能パッケージのアーカイブは本リポジトリへ同梱しません。

## 固定ソースと成果物

`site/source.json` は、npmでは表せないGUI・VM・Packagerの40桁SHAとプレビューCSSだけを持ちます。データエディター・拡張ローダー・文書エディター・スクリプト転送・セキュリティUIは、`package.json` の完全一致版と `package-lock.json` の版・integrityが固定値です（`scripts/site/locked-pins.cts` が読みます）。同じ値を `site/source.json` に写すと、依存を更新するたびに手で直す必要があり、直し忘れでビルドが止まるためです。ビルド前に、GUI checkoutと、宣言・lockfile・インストール済みの版が一致することを照合します。

セキュリティUIをGitソースで固定する場合は、任意の `securityRevision` に40桁SHAを指定し、インストール時に `TWEXTSEC_SOURCE_REVISION` へ同じ値を渡します。省略した場合はnpm完全版を使用します。

`build-info.json` の `revision` はGUI、`coreRevision` はdata-editor製品ソース、`coreVersion` は実際に導入した完全版、`siteRevision` は本サイトのソースです。`securityPackage` / `securityVersion` と、指定した場合の `securityRevision` も記録し、配信gateと公開E2Eで固定値と照合します。製品の版とテストrunnerの版は区別し、配信された値を期待値へ自己採用しません。

出力はGUI checkoutの `build/` です。`ROOT=/turbowarp-plus-editor/` に固定し、GUIのplayerを `player.html` に保持します。`editor.html`、ブロック編集サンプル、拡張セキュリティUI、GUIのLICENSEを同梱します。入口は `index.html`、共有資産は `assets/icon.svg` と `assets/edit-button.css` です。

### 本家への追従

フォーク（`kubohiroya/scratch-gui`・`kubohiroya/scratch-vm`）への本家 develop の取り込みと、`guiRevision` / `vmRevision` / `vmBaseRevision` / `packagerRevision` の更新は、[turbowarp-plus-packages](https://github.com/kubohiroya/turbowarp-plus-packages) の `npm run upstream:sync -- --repos-dir <親dir>` で行います。このコマンドは、フォークの追従ブランチと本リポジトリの `chore/upstream/sync-<id>` をローカルに作り、上の照合を含む CI と同じ検証を走らせて報告します。push と PR の作成は `--publish` を付けたときだけ行い、1件ずつ確認を取ります。手順、衝突時の再開、リリースまでの流れは、同リポジトリの [docs/release-executor.md の「本家追従」](https://github.com/kubohiroya/turbowarp-plus-packages/blob/main/docs/release-executor.md#本家追従turbowarp-plus-editor)を参照してください。フォークの PR はマージコミットで入れます。squash では、固定した SHA が develop から辿れなくなります。

## 実験で起動する Plus Editor の版

最新版の実験では開始時にリモート `main` を解決し、その SHA の checkout と固定依存で成果物を用意します。過去版を再現する場合は、対象の完全な SHA を指定して結果を区別します。

```sh
expected=$(git ls-remote --exit-code https://github.com/kubohiroya/turbowarp-plus-editor.git refs/heads/main | cut -f1)
test -n "$expected" || exit 1
export E2E_EXPECT_SITE_REVISION="$expected"
```

Web の実験ランナーは、実際に配信する `build-info.json` の `siteRevision` をブラウザー起動前に照合します。CI は同じ変数に PR のマージ候補、`main` の対象コミット、またはリリースの対象 SHA を設定します。ビルドパスや配信 URL が以前と同じでも、期待 SHA が一致しなければ停止します。

Desktop の公式アプリに Plus を組み込む試験用コピーでは、`test/stage3/check-desktop.ts` が `.app` の ASAR にある `gui/build-info.json` の `editorRevision` を照合します。Plus Desktop の製品パッケージは、同じ期待値で `node scripts/desktop/check-editor-revision.ts /absolute/path/to/TurboWarp-Plus.app` を実行すると、`plus-gui` に同梱された版を起動前に検証できます。公式 Desktop を使う D3 作品プロセス CI の結果は別に扱います。

### Plus Editor ホストのローカル検証

固定 GUI と Packager を準備し、通常の `build:pages` の設定に `TW_PLUS_TEST_EDITOR_HOST=1` を追加して検証用の Plus Editor をビルドします。ヘッドレス Chromium の初期作品で、作品フォルダと Git が使うホストを、最小ランタイムと共通の `verifyEditorHost` で照合します。

```sh
TW_PLUS_TEST_EDITOR_HOST=1 npm run build:pages
E2E_PROJECT_FOLDER_BUILD="$E2E_GUI_ROOT/build" \
  E2E_EXPECT_SITE_REVISION="$(git rev-parse HEAD)" npm run test:editor-host
```

## CIとPages

1. 通常CIがnpmの単体テスト、統合基盤、固定GUIの接続テスト、ビルドを実行します。ビルドしたサイトでは、ブラウザーE2Eのうち、拡張の保存（`test:e2e:extension-save`）と、書き出しページ・拡張カタログ（`test:e2e:packager`）を実行します。どちらかが失敗すると、サイトは配信しません。公開後のチャット検証を除き、ほかのブラウザーE2E（Playwright、`*.browser.ts`、YAMLの往復テストなど）は、開発時にローカルで実行します。
2. 最新 `main` の通常 push CI で全件が成功し、サイトをビルドした場合だけ `editor-site-<site SHA>-<attempt>` を保存します。PR/tagの検証では配信用サイトを保存しません。
3. mainのpush CI成功を受けたPages workflowが、そのmainの最新性と同一SHAの通常CI全体の最新attempt成功を照合します。
4. 検証済みCI run/attemptのartifactを取得してGUI/core/site/securityの各識別子と必須ファイルを照合し、再ビルドせず配信します。
5. deploy直前にもmain鮮度とCI結果を確認します。公開後のサイトでは、拡張の保存と[チャットの送受信](chat.md#公開チャットの動作確認)を並行して確かめます。ほかのE2Eが必要なときは、ローカルで `E2E_BASE_URL` に公開URLを指定して実行します。

PRやfork、失敗CI、古いmain、API確認不能、未完了/失敗した最新attemptは配信しません。Pagesのwrite権限とOIDCはdeploy jobに限定します。失敗をskipや無条件retryで成功扱いにしません。

TurboWarp の Playwright 列挙は標準49件、固定入力プロファイル込みで52件です。この数はテストの登録数で、実行・成功数ではありません。実SB3の保存・再読込の2経路を含みます。実機のmacOSファイル選択などは別プロファイルで、当該操作を明示的に依頼された場合だけ実行します。所有先、実行実績、環境条件は [E2E 台帳](test-e2e-ownership.md) を参照してください。

案内画面の遷移2件は、案内HTML/CSS/JSを実配信から取得し、遷移先のPlus Editor HTMLだけをfixtureへ差し替えてURLを確認します。Plus Editorの機能自体は他の統合シナリオで実アプリを使って検証します。

### Pages デプロイがタイムアウトしたとき

公開 URL の `build-info.json` をキャッシュを避けて取得し、配信中の `siteRevision` を確認します。期待する SHA は `main` と成功した通常の push CI から決めます。対象がすでに配信されていれば、公開版の動作確認へ進みます。

```sh
curl -fsS -H 'Cache-Control: no-cache' \
  "https://kubohiroya.github.io/turbowarp-plus-editor/build-info.json?verify=$(date +%s)" \
  | jq -r .siteRevision
```

#### 保存するログと停止箇所

関連 Issue に、対象 SHA、タイムアウト時に配信されていた SHA、通常 CI と Pages の run・attempt・job の URL、成果物 ID、デプロイ ID を残します。タイムゾーン付きでデプロイ受理・タイムアウト・取消の時刻と、最後に返った状態または API エラーを記録します。

`Created deployment` より前の失敗は、CI、成果物の有無と出所、公開権限、API エラーを該当箇所から確認します。受理後に `syncing_files`、`finished_file_sync`、空欄などで止まった場合は、Pages API と GitHub Status を照合します。`finished_file_sync` はファイル同期の完了を示します。配信成功は `succeed` と公開 URL の両方で確認します。 [Pages API](https://docs.github.com/en/rest/pages/pages#get-a-github-pages-deployment) · [GitHub Status](https://www.githubstatus.com/)

#### 再実行の条件と打ち切り

対象が最新 `main` で、その SHA の通常の push CI が成功し、前回の配信が終了していて、競合する配信が進行していない場合に、失敗した公開処理の再実行を1回試します。権限や成果物のエラーがあれば先に解消します。同じ SHA で再発したら再実行を打ち切ります。`deploy-pages@v4` は `GITHUB_SHA` をビルドバージョンに使います。同じ SHA の手動実行で新しい成果物 ID が割り当てられても、ビルドバージョンはその SHA です。v4 の待機上限は10分です。 [ビルドバージョンの実装](https://github.com/actions/deploy-pages/blob/v4/src/internal/context.js) · [タイムアウトの実装](https://github.com/actions/deploy-pages/blob/v4/src/internal/deployment.js)

対象の修正を含む後続コミットが `main` にあれば、差分を確認し、その SHA の通常 CI と自動公開を追います。新しい公開がすでに進行中の場合も、その結果を待ちます。後続の公開候補がない場合や別の SHA でも再発する場合は、配信中の版を維持し、記録したログと ID を添えて Pages 側の調査に引き継ぎます。

#### 公開版での復旧確認

配信と公開後検証の結果を確認し、公開 URL の `siteRevision` が対象 SHA または修正を含むと照合済みの後続 SHA に一致することを確かめます。公開 Plus Editor をヘッドレス Chromium で開き、変更箇所を操作します。Dockview のコードパネルの場合は、左右をタブクリックと Enter キーで切り替えます。選択中だけにパレットとズームボタンが出ること、両パネルに半透明の衣装サムネイルとミニマップが出ること、衣装が各スプライトに対応することを確認します。パネルの位置と大きさ、ズームインの動作も確認し、配信 SHA と結果を関連 Issue に残します。 [公開 Plus Editor](https://kubohiroya.github.io/turbowarp-plus-editor/editor.html)

公開後に機能の回帰が見つかった場合は、問題の差分を取り消す変更を通常 CI と公開ゲートに通し、同じ手順で切り戻しを確認します。

## npm公開

npmパッケージはブランド資産・編集ボタン用のAPI・固定ソースの記録を提供します。GUIの巨大なビルド一式をnpmへ同梱せず、実行するPlus EditorはGitHub Pagesで配信します。

`package.json` の版を上げて main に入れると、その版が npm にまだ無ければ `release.yml` が公開を始め、検証の後に `v<package version>` タグを自分で付けます。版が変わらないマージでは何も公開しません。既存のタグは動かさず、npm の版の一覧を読めないときは止まります。main に含まれるコミットへタグを push して公開することもできます。

安定版は公開対象の同一 SHA を `verify-stable` で一度フル検証し、公開ジョブで単体・基盤チェックを繰り返しません。プレリリースは公開ジョブで単体・基盤を実行し、同一 SHA の通常統合 CI 成功を照合してから pack します。同一の検証済みアーカイブをGitHub Releaseとnpmへ公開し、既存版が異なるバイト列の場合は停止します。

npm Trusted Publisherは `kubohiroya/turbowarp-plus-editor` / `release.yml` / environment未指定を設定します。workflowはOIDCを使用し、npm tokenを保持しません。初回公開でTrusted Publisher設定を利用できない場合は、ユーザーがnpm CLIのWeb認証を行う手順が必要です。

## 移行・切戻し

新URLは `https://kubohiroya.github.io/turbowarp-plus-editor/`、Plus Editorはその下の `editor.html` です。README、Docs、Samples、カタログからブランドアイコン付きの編集ボタンで参照します。作品URLを指定する場合は `project_url` と `lang` を引き継ぎます。

data-editorのPagesは提供を廃止します。workflowを消すだけでは旧ファイルが残るため、新サイトの公開確認後に旧PagesのUnpublishと設定無効化を実施します。旧URLへPlus Editorやリダイレクトを残しません。

切戻しは本リポジトリの固定ソースと対応するGUI依存を直前の検証済み版へ戻し、通常CI経由で再配信します。上流ライブラリによるGUIの取得/配信を復活させず、公開済みnpm版を差し替えず、SB3の保存形式も変更しません。

# GUI追加ファイルの全面移設

この文書の移設先・差分件数・検証結果は、各移設時点の記録です。現在の機能実装は独立パッケージが所有し、`site/` はその公開 API と GUI の接続を担当します。[現在の責務](../upstream-feature-ownership.md)と[固定ソース・配信](../architecture.md)を参照してください。

TurboWarp本家に存在しないファイルをscratch-guiフォークからすべて撤去し、実装・文書・確認ツール・テストをこのリポジトリへ移設した。GUI 単体の CI で必要なテストは、用途とパスを [relocation.json](relocation.json) の `guiCiOnlyFiles` に記録する。

比較元は `TurboWarp/scratch-gui:3c017c528c853af3111df9641914704745c1fdf6`、移設前のGUIは `c24b587ec49b871e9cbdc7530d54635a521a5d6e`、公開時の受け側の基準は `121e1eae083d3abdedd03ae19a725eeb3bf95c04`。

## 配置と責務

32ファイルの旧パスと最初の移設先は [relocation.json](relocation.json) に記録する。その後に独立パッケージへ移った実装もあるため、現在の所有者は[上流への責務移管](../upstream-feature-ownership.md)を参照する。

| 移設前のGUI | 移設先・扱い |
| --- | --- |
| 追加した `src/lib/` の10ファイル | `site/gui-integration/lib/`。空の `tw-plus-integration.js` は既存の `site/plus-integration.ts` とGUIの任意getterに置換 |
| 追加した `src/containers/` の2ファイル | `site/gui-integration/containers/` |
| 追加したテスト・helperの15ファイル | `test/gui-integration/unit/` |
| ローカル確認ツール1ファイル | `scripts/local-security-preview.cts` |
| 文書4ファイル | `docs/gui-integration/` |

GUIのREADMEと `.gitignore` は本家相当へ戻した。テストrunnerと専用CI呼出しをGUIから撤去し、`jsdom` と関連lockエントリも受け側のdevDependencyへ移した。GUIの `package-lock.json` は引き続き保持し、本家との差はVM固定元に関する追加3行・削除3行だけとなった。

## ビルド時の接続

GUIには本家に既存の `src/addons/hooks.js` 内の `getHostIntegration()` と、そのgetterを使う既存ファイル内の呼出し箇所を残す。追加のモジュールパスをGUIからimportしない。

配信ビルドの `scripts/site/webpack.config.cts` はwebpackの `ProvidePlugin` で `__TW_GUI_HOST__` を `site/gui-integration/index.ts` に結び付ける。ランタイムglobalへの代入や起動順に依存しない。GUI単体では値が存在せず、getterは `null` を返す。追加のローダー・フォーム・プレビューVM等は設置されず、通常のGUIが起動する。

共有するReact、React DOM、Redux/Intl、VMとcentral dispatchは、配信ビルドが固定GUIの実体に解決する。GUIのModal・遅延ScratchBlocks・logger・Redux action creatorは呼出し時に渡す。受け側の接続モジュールがGUIのreducerやUIを直接importして初期化の循環を作らない。 スプライト一覧のスタイル、プロパティのラッパー、別ウィンドウのステージ入力には、レイアウトパッケージの接続口を渡す。

機能の有効化条件・既存の起動時フラグ・保存形式は変更しない。独立プレビューVMのdispatch退避、VM単位のサービス同一性、workspaceの差替え・破棄、権限拒否時の初期状態への復帰と失敗表示も受け側の接続実装が保持する。

## Web フォント

コスチュームエディターのフォント一覧から「フォントを追加」を開き、システムフォントまたは Google Fonts の欧文フォントを追加できます。作品を開くときは、Google Fonts への通信を許可するか、代替フォントで開くかを選べます。既存の SB3 に同梱されたフォントは開いて保存できます。

UI と読み込みは `@kubohiroya/turbowarp-plus-editor-fonts` が担当します。`customFonts` のシステムフォント項目に `webFont: {provider: "google-fonts", id: "..."}` を加え、フォント本体は表示時だけ使います。配信ビルドが既存の GUI ホスト接続にフォント画面を渡します。

作品フォルダの処理は `turbowarp-plus-editor-project-folder` が担当します。Plus Editor では変更を含むソース付きアーカイブをロックファイルで固定します。埋め込みフォント付きの作品フォルダを SB3 に戻すには、同対応を含む `sb3-toolchain build` を使います。

保存済みの Web フォント付き SB3 は通常の TurboWarp でシステムフォントとして読み込めます。

## 検証

- `test:gui-integration` は固定 GUI で本家にないファイルが `guiCiOnlyFiles` の記録と一致し、削除したモジュールへの参照と runner が残っていないことを確認する。32ファイルの移設先の存在も照合する。GUI 側にあった `test/sprite-properties-host.test.mjs` は削除済み。
- CIは固定GUIを用意し、比較元の本家コミットをfetchした後、GUIの標準unitと受け側の接続テストを実行する。
- GUI標準unit 33件、受け側の既存境界182件、移設分と配置監査54件が成功。受け側の型検査と変更GUIソースのeslintも成功。
- GUI単体と配信ホストの両方で、production設定のブラウザー6エントリーをビルド。ローカル検証ではminifyのみOFF。micro:bitの通常生成物は同一基準の既存インストールから使用した。
- 実Chromium 156で、GUI単体の起動と通常の拡張一覧、Plusカタログからの追加、フォームの取消・保存・再表示、独立プレビューVM作成、保存SB3を別ページで開いてフォームを再編集する経路が成功。未処理のブラウザー例外は0件。

ローカル確認には `E2E_GUI_ROOT=/absolute/path/to/scratch-gui npm run test:gui-integration` を使う。サーバーを実際にlistenする試験が含まれるため、127.0.0.1への接続が可能な環境で実行する。

指すcheckoutは `site/source.json` の `guiRevision` に一致していなければならない。GUIの実装を取り込んで動かす試験なので、数commit進んだcheckoutでは読み込む側のmoduleが改名されており、検証しているつもりの組合せが別物になる。食い違っていれば、両方のrevisionを挙げて1件で止まる。

## 結果と受け入れ基準

- [x] 移設時点で本家に存在しない GUI の追跡ファイルは32件から0件になった。以降は GUI 単体の CI 用テストを上記の台帳で監査する。
- [x] 文書・ツール・専用テスト・接続実装の所有先が受け側に統一されている。
- [x] GUI単体と配信ビルドの両方が起動する。
- [x] 機能とSB3の互換を対象テストと実ブラウザーで確認した。
- [x] 移設したテストが受け側のrunner・CIから実行される。
- [x] 旧GUI・旧ホストの組合せへ戻す手順を記録した。

本家との直接差分は、68ファイル・追加3,080/削除53行から、34ファイル・追加636/削除55行へ縮小した。残る34ファイルはすべて本家にも存在するファイルの変更であり、追加ファイルを別名で残していない。

## 統合順とロールバック

GUIの撤去コミット `b4a575aad956147de1db416b89ab2decdaa0f612` を先に公開し、受け側の `site/source.json` はその完全SHAを固定する。受け側のCI・実ブラウザー検証が完了した組合せを配信する。単体GUIは引き続き利用できるが、旧ホストのビルド設定と新GUI、または新ホストの設定と旧GUIを混ぜない。

問題時は受け側を移設差分を載せる前のホスト基準 `121e1eae083d3abdedd03ae19a725eeb3bf95c04` へ戻し、その `site/source.json` が指す移設前GUI `c24b587ec49b871e9cbdc7530d54635a521a5d6e` を使う。sourceを戻す場合は両リポジトリの今回の変更を組としてrevertする。GUIの履歴・default branchは書き換えず、既存の完全SHAを取得可能なまま保持する。SB3・利用者データ・公開済みnpmは書き換えない。

## テスト補助の依存解決

CIと同じ入れ子checkoutでは、テスト補助のresolverの転送対象を配信側のsite/testに限定し、GUI自身の依存解決まで再転送しない。入れ子配置の独立プロセス回帰テストがこれを確かめる。

## 追加操作列の描画をホストで所有する

`@kubohiroya/turbowarp-plus-editor-workbench/stage-controls-view` がボタンとパネルの描画、サービスの購読と破棄を担当します。
通常の編集画面では Plus Editor のビルドでメニューバー末尾を `renderStageControls` に接続します。
プレイヤーと全画面表示では、Workbench の `extendControls` が GUI の停止ボタンの後に置きます。
`Scratch.gui.stageControls` と同じVM単位のserviceを使い、登録APIと表示条件は維持します。
GUI単体は任意の描画部品がなければ標準の操作列を表示します。CSSはGUIの公開テーマ変数を使います。
切戻しはGUI/hostを移管前の互換なpinへ戻して行います。作品の形式は変更しません。

## 拡張一覧の追加レイアウトをホストで所有する

`libraryTab.classes` がlibrary/content/tagsのCSS Modulesクラスを提供し、GUIは任意の `customClasses` として受け取ります。
一覧の UI・状態と追加の幅・余白・スクロール規則は `@kubohiroya/turbowarp-extension-security-dialog` が所有します。`site/extension-library/plus-library.tsx` は共通一覧へGUIの値を渡し、`plus-library.css` はGUIとの接続に必要なスタイルだけを持ちます。
ホストのrootと追加クラスを組み合わせた規則で、GUIの基本レイアウトとの注入順に依存しません。
標準の検索・タグ選択・busy・closeの状態管理はGUIに残します。
切戻しはGUIの受渡しとホストCSSを既知のpin組合せへ戻して行います。

## ステージ転送メニューの描画をホストで所有する

`site/gui-integration/lib/tw-plus-transfer.ts` がステージ転送項目をネイティブメニューに渡す形へ整え、右クリックメニューとラッパーを描画します。ラッパーのレイアウトは同じディレクトリのCSSで管理します。
GUIはネイティブのコンテキストメニュー部品とファイル選択用アイコンを明示的に渡し、ステージ選択・ドロップ処理・背景ボタンの配置を担当します。
切戻しはGUIとホストを移管前の互換なpinに戻して行います。

## 標準配置

配置切り替え、ステージ表示、対象一覧のレイアウトと CSS は `@kubohiroya/turbowarp-plus-editor-workbench` が所有します。Plus Editor は起動設定、既存画面、ウィンドウ操作とパレットを接続します。

Plus 標準配置ではスプライト編集画面を Dockview のタブで開きます。「別画面で開く」からは既存の別画面コード編集を利用できます。切り戻すときは起動 URL に `twPlusDockviewSpriteTabs=0` を追加して再読み込みします。Plus Editor は npm で公開されたレイアウトパッケージのバージョン、取得 URL、整合性を lockfile に固定し、Scratch GUI の既存の編集タブ列・編集パネルの接続口を使います。

Web 版では Dockview の分割ワークスペースが既定で有効です。同じスプライトを複数のペインに開き、コスチュームや音の選択と一覧のスクロール位置をペインごとに保持できます。変数タブでは、編集中のペインでプロジェクトの変数値を変更できます。「ステージの表示」から「ステージをタブで開く」を選ぶと、ステージをコードと同じ Dockview で移動・分割できます。ステージタブを閉じると元の表示位置へ戻ります。作品内 YAML は「データソース」ハットのファイルアイコンから同じワークスペースに開きます。切り戻すときは文書と SB3 を保存し、URL に `twPlusDockview=0` を指定して開き直すと、従来の編集レイアウトと文書モーダルに戻ります。

タブ順、分割の向きとサイズ、各グループの選択タブをブラウザーのローカルストレージに保存します。同じブラウザープロファイルで作品を開き直すと、現在の作品のスプライトと文書に結び直して復元します。配置の形式が無効な場合や作品内の対象と照合できない場合は初期配置で開きます。文書の草稿は、再起動前に文書と SB3 を保存してください。

背景タイルでは GUI がタイルとネイティブのメニュー部品を任意の `wrapBackdropTile` 接続口に渡します。どの配置で転送メニューを表示し、どの項目を含めるかは Plus Editor の既存ステージ転送接続で決めます。

### Plus Editor のツールバーに置くアイコン付きメニュー

1つのアイコンから関連する操作や表示の選択肢を開く場合は、`@kubohiroya/turbowarp-plus-editor-windows` から `IconMenuButton` をインポートする。パネルの表示や配置の切り替えなどが対象。ステージ表示、編集タブ横の配置、別窓のレイアウト変更の各メニューを利用例とし、今後同じ形式のツールバー操作を追加・改修するときの共通部品とする。

- 呼び出し側は、翻訳済みの `label`、トリガーの装飾アイコン `icon`、表示順に並べた `items` を渡す。項目には一意の `id`、`label`、`onSelect` を指定し、必要に応じて `icon`、選択状態の `checked`、独立したオン・オフ項目を示す `checkbox`、現在のウィンドウ状態などを示す `current`、`disabled`、前に区切り線を置く `separatorBefore` を加える。
- 共通部品がテーマに沿った描画、メニューのアクセシブル名、矢印キー・Home・End での移動、Esc やメニュー外操作での閉鎖を担当する。ステージの表示・サイズ・ドック状態と起動フラグは、ステージ側が管理する。

windows パッケージは npm の完全一致版として Web と Desktop のビルドで共有し、スタイルはその `styles.css` から読む。React はホストから受け取り、GUI の Redux やステージの状態に依存しない。

受け入れ基準は、ステージで従来の表示と操作が再現され、別のツールバーからステージの状態や GUI 接続に依存せずに呼び出せること。抽出を戻す場合は、ステージの呼び出しと共通部品を同じ差分で戻す。

### ファイルメニューの機能拡張コマンド

新機能は原則として既定で有効にし、起動設定で切り戻せるようにする。段階導入で既定 OFF にする場合は、対象と条件を事前に合意する。

Plus 標準配置では既定で、ファイルメニューの項目にアイコンが付き、末尾の「機能拡張の追加」から既存のライブラリを開く。切り戻す場合は URL に `twPlusExtensionFileMenu=0` を指定して再読み込みする。

項目の描画と文言は `@kubohiroya/turbowarp-plus-editor-workbench/extension-file-menu` が担当する。Plus Editor は GUI の接続口に、既存のライブラリを開く操作とファイルメニュー項目を渡す。拡張カタログの画面操作はデスクトップ幅で検証する。

## 別窓ステージ入力とスプライト設定の接続

独立した `@kubohiroya/turbowarp-plus-editor-workbench` が、別窓ステージの入力管理、スプライト設定フォーム、ウィンドウ部品とスタイルを提供する。Plus Editor は起動設定と表示先を接続する。`site/source.json` の GUI 固定先は、この接続口を含む版である。スプライト設定は Plus 配置または起動オプション `twPlusSpriteProperties=1` から利用できる。

`package.json` と `package-lock.json` は workbench を npm の完全一致版と integrity で固定する。配信時は `notices/family.json` にライセンスと同梱ソースを記録する。

`node --test test/layout-package.test.ts test/family-notices.test.ts test/extension-artifact.test.ts` で固定と配信情報を検証する。ドックと別窓の入力は `test/editor-layout.browser.ts` が検証する。切り戻す場合はこの組み込み変更を revert する。作品の保存形式は共通。

## デバッガーをワークスペースのタブで開く

フォークのデバッガーアドオンは、口（`setDebuggerMenuButton` と `setDebuggerInterface`）を通じて、ボタンに加えてウィンドウ要素もホストへ渡します。
タブ化と配色は workbench パッケージの `debugger-panel` と `debugger-panel.css` が担当し、Plus Editor は `setDebuggerInterface` で受け取った要素をそこへ渡すだけです。
Dockview のワークスペースがパネルを受け付けるときは「デバッガー」タブで開き、タブとデバッガーの開閉が連動します。`twPlusDockview=0` などで Dockview を使わない起動では、従来どおり浮動ウィンドウで開きます。どちらでもアドオン固有の青緑の代わりに GUI のテーマ変数を使います。
ふだんの入口は「パネル」メニューです。`setDebuggerMenuButton` で受け取ったアドオンのボタンは画面に出さず、アドオンがそこに付ける未読ログの印だけを読みます。未読がある間は「パネル」メニューに点を付け、実行画面を表示していれば、押せなくなっている「実行画面を開く」を灰色の「🐞 デバッガーを開く」に変えます。後者は、`site/editor-layout` が実行画面ランチャーに渡す `debuggerLogs` を外すと元に戻ります。
切り戻しは、ホストの `setDebuggerInterface` を外して行います。口が値を返さなければ、アドオンは従来の場所にウィンドウを置きます。

## 録画ボタンをメニューバー右端に置く

「ステージを録画」アドオンは、ファイルメニューの後ろに文字だけの「録画」を追加しますが、ここでは見つけにくいです。フォークのアドオンは、要素を口 `setRecordMenuButton` でホストへ渡します。ホストはそれを文書に入れず、メニューバー右端に 🎥 の丸いボタンとして表示し、クリックをアドオンの要素へ転送します。アドオンを有効にしている限り常にあるので、機能拡張トレイの外、ステージランチャーの右に置きます。
アドオンは録画中の状態（カウントダウン、「録画を停止」など）を要素の文字に書くので、待機中以外はその文字をアイコンの横に表示します。ホストが無い場合や受け取らない場合は、アドオンが従来どおりファイルメニューの後ろに置きます。

「画面の一部を録画」（`@kubohiroya/turbowarp-plus-editor-recorder`）も同じ 🎥 から開きます。Plus Editor は、recorder の `controls` に workbench の `recordActions` を渡すだけです。録画の方法が2つ以上あるとき、🎥 は「ステージを録画」「画面の一部を録画」を選ぶメニューになります。アドオンの録画中と待機中は、メニューを開かずに1回押せば止まります。Region Capture の無いブラウザーでは recorder が登録しないので、🎥 はそのままアドオンの録画を開きます。機能拡張トレイには、作品の拡張が登録したボタンだけを置きます。
切り戻しは、recorder に渡す `controls` を `stageControls(vm).api` に戻して行います。

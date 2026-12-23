# データ構造の観察と操作履歴

[親 Epic](https://github.com/kubohiroya/turbowarp-plus-packages/issues/245) と [Editor の結線](https://github.com/kubohiroya/turbowarp-plus-editor/issues/1120) に基づく機能です。

## 観察パネルを開く

[共通表示](https://github.com/kubohiroya/turbowarp-plus-packages/issues/302) と [観察機能](https://github.com/kubohiroya/turbowarp-plus-packages/issues/303) では「コード → データ構造の観察」から表示先を選びます。左ツールバーの虫眼鏡付きの一覧アイコンは直前の表示先を使い、初回は引出しで開きます。変数一覧の構造化データ名から開くと対象も選べます。

パネル右上のレイアウトボタンで、ステージと同様に「別ウィンドウで表示」「タブで表示」「引出しで表示」を選びます。チェックが現在の表示先です。キーボードではボタンにフォーカスして ↓ で開き、上下キーで選び、Enter で決定します。Esc でボタンに戻ります。

![観察パネルのレイアウトメニュー。引出しで表示を選択中](inspector-layout.png)

## 実行中に作った名前を選ぶ

たとえば「生成-」と「3」をつないで「生成-3」という名前で配列を作る作品では、まず一度実行します。観察パネルで配列を作ったステージまたはスプライトを選び、データ名欄をクリックすると、その対象に現在ある名前が候補に加わります。入力済みの文字で絞り込まれている場合は、文字を消して候補を確認してください。記録を残したいときは、名前を編集する前に履歴を確認してください。

「生成-3」を選び、記録を開始してからもう一度実行すると、作成時からの操作を追えます。候補を表示するだけでは操作は加算されません。同じ名前を別のスプライトで使っていても、選んだ対象だけが記録されます。

実行時の名前の取得には構造化データ拡張 0.15.0 以降が必要です。停止でデータが消えた場合や旧版の拡張を使う作品では、ブロックに直接書かれた候補を使うか、名前を手入力できます。

## 変化を追う

1. [TurboWarp Plus Editor](https://kubohiroya.github.io/turbowarp-plus-editor/editor.html?lang=ja) で構造化データを使う作品を開きます。観察パネルを開くだけでは記録は始まりません。
2. 対象とデータ名を選び、「記録開始」を押してから緑の旗で実行します。通常の比較ブロックは自動集計しません。
3. 「データ」で配列の変化を確認し、「履歴」で交換を選び、「計測」でその時点までの操作回数を読み取ります。再生は作品の値を変えません。「投影用に拡大」で操作部を隠し、「操作部を戻す」で元の表示に戻せます。

表示先の変更や引出しの非表示では記録が続きます。閉じると記録と再生が停止し、同じ対象で再表示すると履歴を読めます。消去、対象変更、次の実行、作品切替で破棄されます。

[一時的に無効化する](https://kubohiroya.github.io/turbowarp-plus-editor/editor.html?lang=ja&twPlusHistory=0) には起動時に `twPlusHistory=0` を指定します。

## 構成

- [algorithm-trace #3](https://github.com/kubohiroya/turbowarp-algorithm-trace/pull/3) が購読・履歴保持・集計を担当します。
- [structured-data-visualizer #7](https://github.com/kubohiroya/turbowarp-structured-data-visualizer/pull/7) が閲覧・再生を担当します。
- [sprite-panes #58](https://github.com/kubohiroya/turbowarp-plus-editor-sprite-panes/pull/58) が対象の選択、VMとの接続、強調と後片付けを担当します。
- [Workbench #304](https://github.com/kubohiroya/turbowarp-plus-editor-workbench/pull/304) が共通の表示先とレイアウトメニューを提供します。
- Plus Editor はメニューへの配置、ワークスペースの受け渡し、依存解決だけを行います。Scratch GUI のソース変更は不要です。

## 未公開の変更をローカルで試す

同じ親ディレクトリに editor、gui、workbench、panes、algorithm-trace、structured-data-visualizer の名前で各チェックアウトを用意します。gui は site/source.json の固定版を使います。各パッケージの依存をインストールし、それぞれの PR の先頭で以下を実行します。GUI の開発用出力先を使用します。

~~~bash
set -eu
base="$PWD"
export E2E_GUI_ROOT="$base/gui" TW_PLUS_HISTORY_PREVIEW_ROOT="$base/gui/.trace-preview"
export ROOT=/ NODE_ENV=development
(cd workbench && npm run build)
export TW_PLUS_WORKBENCH_PREVIEW_ROOT="$base/editor/node_modules/.obs"
wb="$TW_PLUS_WORKBENCH_PREVIEW_ROOT/node_modules/@kubohiroya/turbowarp-plus-editor-workbench"
mkdir -p "$wb"
cp -r workbench/package.json workbench/dist workbench/src "$wb/"
(cd panes && npm run build)
(cd algorithm-trace && pnpm run build)
(cd structured-data-visualizer && pnpm run build)
out=$(mktemp -d)
for dir in panes algorithm-trace structured-data-visualizer; do
  name=$(node -p "require('./$dir/package.json').name")
  dest="$TW_PLUS_HISTORY_PREVIEW_ROOT/node_modules/$name"
  mkdir -p "$dest"
  tarball=$(cd "$dir" && npm pack --ignore-scripts --silent --pack-destination "$out" | tail -1)
  tar xzf "$out/$tarball" -C "$dest" --strip-components=1
done
cd gui
node --openssl-legacy-provider --max-old-space-size=6000 node_modules/webpack/bin/webpack.js --config ../editor/scripts/site/webpack.config.cts --bail
python3 -m http.server 8741 --bind 127.0.0.1 --directory build
~~~

## 確認手順

1. [開発版](http://127.0.0.1:8741/editor.html?lang=ja) で構造化データ 0.14.1 の作品を開きます。「コード → データ構造の観察 → 引出しで表示」を選択し、対象とデータ名を選んで「記録開始」を押します。
2. 記録したままタブ、別ウィンドウ、引出しへ移し、実行画面の緑の旗で実行します。配列 [3,1,3,2] を左から順に隣同士で比較し、各周で右端を1個減らすバブルソートを例にします。初期設定1回、各組を2回読み、必要なときだけ交換し、最後にJSONを1回読み出すと、読取13、書込1、交換3になります。通常の大小比較は明示比較に含みません。
3. 4件目に戻ると [1,3,3,2] と最初の交換ブロックが強調され、作品の結果は [1,2,3,3] のままです。速度変更、一時停止、最新への移動、集計のみでの再実行、閉じた後の強調解除も確認します。
4. [無効化](http://127.0.0.1:8741/editor.html?lang=ja&twPlusHistory=0) では入口が表示されません。記録は既定で停止し、履歴はプロジェクトに保存されません。

## 通常のビルド

Plus Editor の devDependencies とロックファイルで algorithm-trace 0.2.0、structured-data-visualizer 0.6.0、sprite-panes 0.19.3、workbench 0.79.5 を固定します。通常のビルドでは npm の配布物を使用します。TW_PLUS_HISTORY_PREVIEW_ROOT を設定した Pages ビルドは拒否されます。

## 教材から開く

紙芝居 App 4.0.125 の選択肢で「データ構造の観察」を開くと、教材が指定したスプライト、データ名、表示と注目箇所を確認できます。初回は、コードとステージを残せる分割タブに表示します。以前選択したタブ・引出しの設定は尊重し、開いているウィンドウは再表示します。閉じた別ウィンドウを教材から勝手に開き直すことはありません。

引出しを選ぶと、可能な幅がある場合はステージに重ならない側へ配置します。狭い画面で重なる場合は「隠す」またはタイトル行のレイアウトメニューで表示位置を変更します。開いた表示先、教材の観察対象、指定先を開けなかった場合の代替表示、観察拡張が未準備の場合、対象変更を取り消した場合は画面下部の通知で区別します。パネルで「記録開始前」が表示されることを確認してください。パネルを開く操作は記録開始や実習の自動実行を行いません。対象の切り替えは既存記録を消すため、確認に同意した場合だけ行います。

二分探索とバブルソートの例では「実習」の「数列」を選び、記録開始後に X キーを押します。記録を停止し、二分探索では読み取った位置、バブルソートでは交換前後の並びを見比べます。手動で開く場合も同じ対象を選びます。

## ステージに配列を表示する

「配列をステージにも表示」にチェックを入れると、ステージ上部で履歴を追えます。再生やスライダー移動で表示が変わります。作品の値は変わりません。パネルを閉じるかチェックを外すと図が消えます。配列以外や集計のみでは図が出ません。

[観察用の4作品](https://github.com/kubohiroya/turbowarp-plus-guides-template/tree/76984c37925bb721dd13ad882f45a8d4f465dedd/story/inspector) で動きを確認できます。

- 紙芝居の二分探索は初期化を含むため書込1回。2〜4件目の読取位置は3、5、4。灰色は探索の対象外です。
- 単体版 prepared-9 と prepared-8 は先に緑の旗で初期化します。その後、実習の数列を記録し、X を押すと読取3回、書込0回。結果は4と−1です。
- バブルソートは4件目で添字0と1を交換します。緑色は前の周までに確定した末尾です。出力を含め読取13回、書込1回、交換3回です。

範囲表示は教材の変数ID lab_lo、lab_mid、lab_hi または lab_end がある場合に使えます。一般の配列ではアクセス位置を示します。問題があればチェックを外すか、URLの twPlusHistory=0 で観察機能を無効化します。

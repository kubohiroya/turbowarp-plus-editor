# チャットパネル

離れた場所にいる仲間と話すパネルです。メニューバーの「パネル」メニューの「チャット」から、引出し・タブ・別ウィンドウで開きます。招待リンクで開いたページでは自動で開きます。

会話・画面・中継サーバーは [`turbowarp-plus-editor-chat`](https://github.com/kubohiroya/turbowarp-plus-editor-chat)、パネルの表示と通知は [Workbench](https://github.com/kubohiroya/turbowarp-plus-editor-workbench) が持ちます。このリポジトリは版の固定、中継サーバーの指定、結線（`site/plus-integration.ts` の `plusChatPanel`）だけを持ちます。

右上のアバターのメニューの「チャットの名前とアイコン」で、自分を表す名前とアイコンを決めます。設定はブラウザーに残ります。同時に10の部屋まで入れます。会話を暗号化するかどうかは、中継サーバーの `ENCRYPTION` が許す範囲で、部屋を作る人が選びます。中継サーバーには `turbowarp-plus-editor-chat` 0.3.1 以降の 0.3 系を使ってください。

## GitHub の Issue に会話を残す

1. GitHub のリポジトリを `origin` に設定したプロジェクトフォルダーを開きます。リポジトリで Issues を有効にしておきます。
2. 「参加者とGitHub接続」で対象のリポジトリに接続するときに「チャットをIssueに残すことを許可する」を選びます。すでに接続していても、Issue への書き込みを許可していない場合は許可を選んで接続し直します。
3. 「パネル」から「チャット」を開きます。部屋を作る前に保存先を確認し、「新しいIssueに残す」または「今あるIssueに残す」を選びます。既定は「GitHubに残さない」です。

**Issue に残す部屋の会話は暗号化されません。** 参加者全員の発言が記録され、リポジトリを読める人に公開されます。公開リポジトリでは誰でも読めます。添付ファイルとリアクションは記録されません。

保存先が表示されるには、リポジトリへの書き込み権限と Issue への接続許可があり、中継の `/v1/policy` が `issueLog: true` を返し、暗号化が必須でないことが必要です。本体は `projectFolderIssueLog(vm)` を同じ VM のチャットに渡します。既存の GitHub 接続を使うため、チャット用のトークンを本体に設定する必要はありません。

Web 版を配信する場合は、[keybroker の設定](https://github.com/kubohiroya/keybroker/blob/main/docs/github/git-smart-http.ja.md#issue-の記録)で `GIT_GITHUB_API` に `issue-log` を加えます。[GitHub App](https://github.com/kubohiroya/keybroker/blob/main/docs/github/github-app-setup.ja.md) の Issues 権限は「Read and write」に設定し、インストール先でも承認されていることを確認してください。

## リンク、リアクション、ファイル共有

HTTP と HTTPS の URL は別のタブで開けます。発言や添付の下で絵文字を選ぶとリアクションが付き、もう一度選ぶと取り消せます。「📎 ファイルを共有」でファイルを選ぶと、接続中の承認済み参加者にすぐ送信されます。1件の上限は 2 MiB です。PNG、JPEG、GIF、WebP は縮小表示されます。

リアクションと添付は中継の履歴に残りません。必要なファイルは退出や再読み込みの前に保存してください。暗号化していない部屋では中継の管理者も内容を読めます。

リアクションと添付は既定で有効です。停止するには中継の `LIVE_SHARING` を `disabled` に変更して再デプロイし、接続し直します。

## 中継サーバー

`config/chat-relay.json` の `origin` に、公開した中継サーバーの HTTPS オリジンを書きます。例: `"https://chat.example.workers.dev"`。`null` の間は「チャット」を表示しません。中継サーバーの `ALLOWED_ORIGINS` には、エディターを配信するオリジンを入れます。

ローカルの中継サーバーで確かめるときは、ビルド時に `TW_PLUS_CHAT_RELAY_ORIGIN=http://127.0.0.1:<ポート>` を指定します。

## Desktop 版

Web 版と同じ部屋で話せます。Desktop 版から送る招待リンクは、`config/chat-relay.json` の `invitationPage`（公開サイトのエディター）を開きます。受け取った招待リンクは、チャットの「招待リンク」の欄に貼り付けます。リンクを押しても Desktop 版は開きません。

中継サーバーの `ALLOWED_ORIGINS` には、Desktop 版のオリジン `tw-editor://.` も必要です。別ウィンドウは、Desktop 側の `chat` の別窓が有効なときに使えます。

## 作品のブロックから使う中継

共同編集のチャットとは別に、作品用の専用中継を用意する。設定手順は [Plus Editor Chat](https://github.com/kubohiroya/turbowarp-plus-editor-chat/blob/main/README.ja.md) を参照。未配備の場合は `config/chat-relay.json` の `projectOrigin` を `null` のままにする。共同編集の中継には接続しない。

配備と検証が終わったら、専用 HTTPS オリジンをパスや末尾のスラッシュなしで指定して再ビルドする。`TW_PLUS_PROJECT_CHAT_RELAY_ORIGIN` の指定が優先され、空文字は無効化を意味する。プレビューには `http://127.0.0.1:8964` も使える。作品用だけを切り戻すには、環境変数を外し、`projectOrigin` を `null` に戻して再ビルドする。

## 公開チャットの動作確認

GitHub Pages のデプロイ成功後に `verify-chat` が公開サイトの `build-info.json` を取得し、対象のコミットと、ロックファイルにある Workbench・Plus Editor Chat・WebRTC Group Chat の版を照合します。配信の反映を最大60秒待ち、照合できなければ部屋を作る前に失敗します。

ヘッドレス Chromium の2つの独立した環境で、暗号化した専用の部屋への招待と承認、HTTP/HTTPS の自動リンクと別タブ、👍 の集計と取り消し、PNG の縮小表示、PNG とテキストの双方向のダウンロードと内容の一致を確認します。検証には生成したテストデータだけを使います。終了時は失敗時も参加者、作成者の順で退出を試みます。招待リンクを記録しないため、トレース・録画・スクリーンショットは保存しません。

共同作業チャットの通信には WebSocket 中継を使います。終了時の `Chat WebSocket relay` には、ホストとゲストそれぞれの接続状態、接続試行数、送受信したフレーム数とエラー数が出ます。チャットの接続には WebRTC の候補も mDNS の名前解決も使いません。

この検証では、1つの部屋でホストとゲストが退出まで接続を維持できることを確認します。参加承認直後と退出前に、どちらかの接続が `open` でない、接続試行が1回でない、またはエラーが1件以上あると失敗します。承認直後には送信と受信が各1件以上あり、リンク・リアクション・添付の操作後にどちらの件数も増えている必要があります。接続維持の通信や添付の分割で件数が変わるため、合計値は固定しません。

中継の判定だけを確認するには、依存関係の導入後に `node --test test/e2e/pages-chat/relay-health.test.cts` を実行します。ブラウザーや公開中継に接続せず、片側だけの切断や再接続、エラー、送受信件数の停滞・減少も検査します。CI では `npm run test:e2e:infrastructure` に含まれます。

共有機能の確認後、同じ2画面で WebRTC の候補を独立に検査します。Chromium の入力を仮想デバイスに限定し、公開元のオリジンにだけカメラ権限を付与します。実際のカメラは開きません。`WebRTC candidate check` の `direct` は直接接続のホスト候補数、`mdns` は `.local` の候補数です。チャットが動いていても、片側で `direct` が0件なら検査は失敗します。この検査では端末間の WebRTC 接続は行いません。診断に招待リンク、部屋の識別子、メッセージ内容、IP アドレス、SDP は含めません。

直接接続候補の判定は `node --test test/e2e/pages-chat/direct-candidates.test.cts` で単独でも確認できます。両端に直接候補があれば mDNS 候補が混在しても成功し、片側でも mDNS 候補しかない場合は失敗します。この単体テストも `npm run test:e2e:infrastructure` に含まれます。

公開版と同じコミットで手元から実行する場合は次のコマンドを使います。公開中継に接続するので、通常の単体テストには含めません。

```sh
npm ci --ignore-scripts
npx --no-install playwright install --only-shell chromium
E2E_BASE_URL=https://kubohiroya.github.io/turbowarp-plus-editor/ \
E2E_EXPECT_SITE_REVISION="$(git rev-parse HEAD)" npm run test:e2e:pages-chat
```

検証に失敗すると Pages ワークフローが失敗します。デプロイ済みのサイトはそのままです。検証の導入を切り戻す場合は、テストとワークフロー変更を含むコミットを revert します。

## 切り戻し

記録する部屋の新規作成を止めるには、共同作業用中継の `ISSUE_LOG` を `forbidden` に戻します。既存の Issue は残ります。本体側の接続を外す場合は、`plusChatPanel` の `issues` 指定を外して再ビルドします。

共同作業用のチャット全体を止めるには、`origin` を `null` に戻して再ビルドします。作品専用の中継設定は変わりません。

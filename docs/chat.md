# チャットパネル

離れた場所にいる仲間と話すパネルです。メニューバーの「パネル」メニューの「チャット」から、引出し・タブ・別ウィンドウで開きます。招待リンクで開いたページでは自動で開きます。

会話・画面・中継サーバーは [`turbowarp-plus-editor-chat`](https://github.com/kubohiroya/turbowarp-plus-editor-chat)、パネルの表示と通知は [Workbench](https://github.com/kubohiroya/turbowarp-plus-editor-workbench) が持ちます。このリポジトリは版の固定、中継サーバーの指定、結線（`site/plus-integration.ts` の `plusChatPanel`）だけを持ちます。

右上のアバターのメニューの「チャットの名前とアイコン」で、自分を表す名前とアイコンを決めます。設定はブラウザーに残ります。同時に10の部屋まで入れます。会話を暗号化するかどうかは、中継サーバーの `ENCRYPTION` が許す範囲で、部屋を作る人が選びます。中継サーバーには `turbowarp-plus-editor-chat` 0.3.1 以降の 0.3 系を使ってください。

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

## 切り戻し

`origin` を `null` に戻してビルドし直すと、項目も接続もなくなります。作品には影響しません。

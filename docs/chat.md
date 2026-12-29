# チャットパネル

離れた場所にいる仲間と話すパネルです。メニューバーの「パネル」メニューの「チャット」から、引出し・タブ・別ウィンドウで開きます。招待リンクで開いたページでは自動で開きます。

会話・画面・中継サーバーは [`turbowarp-plus-editor-chat`](https://github.com/kubohiroya/turbowarp-plus-editor-chat)、パネルの表示と通知は [Workbench](https://github.com/kubohiroya/turbowarp-plus-editor-workbench) が持ちます。このリポジトリは版の固定、中継サーバーの指定、結線（`site/plus-integration.ts` の `plusChatPanel`）だけを持ちます。

右上のアバターのメニューの「チャットの名前とアイコン」で、自分を表す名前とアイコンを決めます。設定はブラウザーに残ります。同時に10の部屋まで入れます。会話を暗号化するかどうかは、中継サーバーの `ENCRYPTION` が許す範囲で、部屋を作る人が選びます。中継サーバーには `turbowarp-plus-editor-chat` 0.2 系を使ってください。0.1 系とは通信の形が違います。

## 中継サーバー

`config/chat-relay.json` の `origin` に、公開した中継サーバーの HTTPS オリジンを書きます。例: `"https://chat.example.workers.dev"`。`null` の間は「チャット」を表示しません。中継サーバーの `ALLOWED_ORIGINS` には、エディターを配信するオリジンを入れます。

ローカルの中継サーバーで確かめるときは、ビルド時に `TW_PLUS_CHAT_RELAY_ORIGIN=http://127.0.0.1:<ポート>` を指定します。

## Desktop 版

Web 版と同じ部屋で話せます。Desktop 版から送る招待リンクは、`config/chat-relay.json` の `invitationPage`（公開サイトのエディター）を開きます。受け取った招待リンクは、チャットの「招待リンク」の欄に貼り付けます。リンクを押しても Desktop 版は開きません。

中継サーバーの `ALLOWED_ORIGINS` には、Desktop 版のオリジン `tw-editor://.` も必要です。別ウィンドウは、Desktop 側の `chat` の別窓が有効なときに使えます。

## 切り戻し

`origin` を `null` に戻してビルドし直すと、項目も接続もなくなります。作品には影響しません。

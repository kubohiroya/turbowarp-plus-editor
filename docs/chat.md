# チャットパネル

離れた場所にいる仲間と話すパネルです。メニューバーの「パネル」メニューの「チャット」から、引出し・タブ・別ウィンドウで開きます。招待リンクで開いたページでは自動で開きます。

会話・画面・中継サーバーは [`turbowarp-plus-editor-chat`](https://github.com/kubohiroya/turbowarp-plus-editor-chat)、パネルの表示と通知は [Workbench](https://github.com/kubohiroya/turbowarp-plus-editor-workbench) が持ちます。このリポジトリは版の固定、中継サーバーの指定、結線（`site/plus-integration.ts` の `plusChatPanel`）だけを持ちます。

右上のアバターのメニューの「チャットの名前とアイコン」で、自分を表す名前とアイコンを決めます。設定はブラウザーに残ります。アイコンが相手に届くのは、中継サーバーが `turbowarp-plus-editor-chat` 0.1.2 以降のときです。

## 中継サーバー

`config/chat-relay.json` の `origin` に、公開した中継サーバーの HTTPS オリジンを書きます。例: `"https://chat.example.workers.dev"`。`null` の間は「チャット」を表示しません。中継サーバーの `ALLOWED_ORIGINS` には、エディターを配信するオリジンを入れます。

ローカルの中継サーバーで確かめるときは、ビルド時に `TW_PLUS_CHAT_RELAY_ORIGIN=http://127.0.0.1:<ポート>` を指定します。

Desktop 版では表示しません。招待リンクの宛先になる公開 URL がないためです。

## 切り戻し

`origin` を `null` に戻してビルドし直すと、項目も接続もなくなります。作品には影響しません。

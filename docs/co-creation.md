# 共同編集のパネル

同じ部屋にいる2〜5人が、QR コードを見せ合ってつながり、1つの作品をいっしょに作るパネルです（[#1073](https://github.com/kubohiroya/turbowarp-plus-editor/issues/1073)）。アカウントも中継サーバーも使いません。

**既定でオンです。** 「パネル」メニューに項目が出るだけで、つなぐ操作をするまで通信は始まりません。2台以上の実機で編集・切断・保存を通す確認は終わっていないので、大事な作品は先に保存してから使います。出さないときは、エディターのアドレスに `twPlusCoCreation=0` を付けて開きます。

```
https://kubohiroya.github.io/turbowarp-plus-editor/editor.html?twPlusCoCreation=0
```

メニューバーの「パネル」→「友だちといっしょに作る」で開き、1人が招待、もう1人が参加を選びます。招待の画面には、友だちがエディターを開くための QR コードも出ます。この QR コードには、共同編集を有効にする引数と、参加の画面を開く印が入っています。

## 3人以上でつなぐ

招待した人がホストです。ホストを含めて5人までいっしょに作れます。

- ホストがパネルの「もう1人招待」で、1人ずつつなぎます。全員がホストとだけつながり、ほかの人の編集もホストを通って届きます。
- 3人以上では、パネルに「1番の人」のような番号と、つながっているかどうかが出ます。担当は、だれに渡すかを選べます。
- 参加者は「共同編集から抜ける」で1人だけ抜けられます。ホストは「外す」で1人を外せます。どちらも、ほかの人は続けられます。
- ホストが終えると、全員が終わります。ほかの人は引き継げません。
- つながりが切れた人の場所と担当は、ホストが外すまで残ります。同じブラウザーから戻れば続けられます。

## 引数

パネルの動きを変えます。`twPlusCoCreation=0` を付けたときは使われません。

| 引数 | 意味 |
| --- | --- |
| `twPlusCoCreationSwap=1`・`0` | 「役割を交代」のボタンを出す・出さない |
| `twPlusCoCreationAutoStart=1`〜`60`・`off` | 向かい合わせモードで、互いに読めてから自動で始めるまでの秒数 |
| `twPlusCoCreationJoin=rear` | 参加の画面を開く。友だち用の QR コードが付ける。1回使うとアドレスから消える |

引数は、画面で保存した設定より優先します。

## 構成

- つなぐ画面、担当の画面、文言、テスト: [turbowarp-plus-editor-co-creation](https://github.com/kubohiroya/turbowarp-plus-editor-co-creation)
- 部屋、担当、編集の同期: [turbowarp-plus-editor-workspace-hub](https://github.com/kubohiroya/turbowarp-plus-editor-workspace-hub)
- 表示先と「パネル」メニュー: [turbowarp-plus-editor-workbench](https://github.com/kubohiroya/turbowarp-plus-editor-workbench) の `co-creation-panel`

本リポジトリは、版の固定、起動の引数、コードエリアの場所、友だちが開くアドレス、QR コードの読み取り器の置き場所を渡すだけです（`site/plus-integration.ts` の `plusCoCreationPanel`）。

## 制限

- 同じネットワークにいる人だけがつながります。端末どうしの通信を止めている Wi-Fi では使えません。
- QR コードを読むカメラは、HTTPS か `localhost` で開いたページでだけ使えます。
- 全員が同じ版のエディターを開きます。Co-creation 0.3.x を組み込んだ版を開いたままの人とはつながらないので、ページを読み込み直します。
- エディターの画面は 1024px より狭くなりません。それより狭い端末では、担当の表示やパネルが画面の右の外にあり、横に動かすと見えます。
- Desktop 版では確かめていません。

## 切り戻し

`twPlusCoCreation=0` を付けて開くと、パネルも接続もありません。全体で止めるときは、`config/feature-flags.ts` の既定値をオフに戻します。どちらも、1人の編集には影響しません。

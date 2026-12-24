---
id: hatodokei-app
kind: artifact
artifact: feature
title: 鳩時計時報(時刻を声で知らせるアプリ)
activity: implementation
status: active
date: 2026-12-03
catalog: app
does: 1 時間ごとに、つくよみちゃんやずんだもんなどの選んだ声で時刻を読み上げる
use: Windows か Mac で https://booth.pm/ja/items/4187459 を開く。無料版をダウンロードし、実行する。Windows では、Microsoft Store で「鳩時計時報2」を検索してインストールすることもできる
sample: https://booth.pm/ja/items/4187459
checked: 2026-12-23
note: BOOTH で配布しているのは Windows 版が 2.3.0、Mac 版が 2.0.0 である。自分の音声ファイルを使う機能などを加えた 2.4.0 は、配布していない
sources: [README.md, docs/design/settings-screen.md, .github/workflows/windows.yml, "https://github.com/tapoh22334/hatodokei/issues/40", "https://booth.pm/ja/items/4187459"]
---

時刻ごとに、鳴らすか・声・音量を選べる。ふだんはタスクトレイに入っている。画面は React、時報の判定と音の再生は Rust(Tauri)で書かれている。

2.3.0 と今の main は、Windows での自動の検査で、どちらもビルドし、起動している。この検査は、設定の画面が表示されることを確かめている。2.3.0 の設定が引き継がれることも確かめている。毎正時に音が鳴ることと、Mac 版の動作は、今回は確かめていない。

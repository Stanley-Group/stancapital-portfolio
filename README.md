# StanCapital-TEST｜StanQuant 專案沿革與交易前風控

[互動展示](index.html)　[研究與行情重播結果](research.html)　[沿革與驗證方法](EVIDENCE.md)

鄭至翔 · 金融科技與流程設計作品集

一筆交易意向提出後，送審價格和審核時的價格可能已經不同。這個案例用可重播的合成行情，展示如何重新檢查名目金額、區分操作角色並保留審核依據。

作品集同時附上 [StanQuant 歷代專案索引](ARCHIVE.md)。它涵蓋早期台股研究、五代主線、第五代並行分支，以及 StanCapital 第一版。

**體驗方式**　下載後用瀏覽器開啟 `index.html`。展示頁在瀏覽器本地執行，無須安裝套件。

## 一分鐘操作

1. 先選「一般變動」，以交易研究員身分送審 10 單位的模擬意向。
2. 播放下一筆價格，再切換風控審核人。價格 103 × 10 等於 1,030，在 1,100 的上限內，可核准。
3. 切換「價格跳升」，同樣從 100 時送審。播放下一筆後，審核時的價格變成 120，名目金額 1,200，系統會攔截核准。
4. 查看稽核紀錄，對比提交與審核各自使用的價格、角色和判斷結果。

## 設計取捨

| 設計 | 能回答的問題 |
| --- | --- |
| 可重播的固定行情 | 看到同一組輸入時，能否重現判斷？ |
| 審核時重新計算 | 送審時符合門檻，價格變動後是否仍能核准？ |
| 研究與風控角色分開 | 誰提出意向，誰能核准或退回？ |
| 操作紀錄保存原因 | 事後能否查到當時價格、試算金額和決定依據？ |

設計參考 StanCapital-App 第一版的資料供應層、行情重播、權限與稽核概念。早期專案的正式回測、紙上交易與多市場框架有各自的開發階段；本作品只展示虛構商品行情及模擬意向的交易前檢查。金額單位及限制是示範用的固定設定，沒有實際成交、投資績效或券商連線。AI 協作實作此互動頁。

## 程式架構與重現方式

| 路徑 | 資料如何流動 | 可檢查的輸出 |
| --- | --- | --- |
| [行情重播](replay.py) | 逐筆讀取[合成行情](sample_quotes.csv)，保留到達順序，依商品核對序號與時間 | [重播結果](replay-results.json)中有 6 筆行情、1 次斷號和 2 筆亂序 |
| [策略分析](research.py) | 驗證[合成日線](sample_prices.csv)，用 SQLite 產生訊號，再計算淨值、費用與對照基準 | [逐期帳](research-results.json)含暖身期以外的 13 期及 3 種費率 |
| [交易前檢查](demo.js) | 研究員送審，風控角色在審核時以當前價格重新試算 | [互動頁](index.html)可重現 1,030 核准、1,200 超額兩種結果 |

使用 Python 3.9 以上。Python 範例與測試皆使用標準函式庫。

```sh
python3 replay.py
python3 replay.py --sequence-contract increasing
python3 research.py
python3 -m unittest -v test_research test_replay
```

行情重播改編自 StanCapital-App 第一版 `SequenceQualityTracker` 與重播事件的做法。行情重播、日線回測、交易前檢查各有自己的合成資料和輸出，分別驗證資料品質、分析計算與審核流程。

## English summary

An AI-assisted portfolio edition of StanCapital using synthetic market data. The Python replay module flags gaps and out-of-order quotes. A separate SQL research workflow produces a reproducible backtest ledger with a benchmark and transaction-cost sensitivity. The browser demo illustrates a pre-trade review using updated prices.

## 放到 GitHub Pages

將本資料夾的檔案放在儲存庫根目錄。在 GitHub 的 **Settings → Pages** 選擇 **Deploy from a branch**，再選主分支和 **/(root)**。[GitHub 官方說明](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

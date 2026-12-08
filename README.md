# StanCapital｜交易模擬、量化研究與專案沿革

[互動展示](index.html)　[研究與行情重播結果](research.html)　[沿革與驗證方法](EVIDENCE.md)

鄭至翔 · 金融科技與流程設計作品集

交易模擬台支援買賣方向、市價與限價。委託先送審，再用審核當時的行情試算。核准後從下一筆行情開始檢查撮合條件，並在模擬成交前再次核對名目上限。

[StanQuant 歷代專案索引](ARCHIVE.md)涵蓋早期台股研究、五代主線和 StanCapital 第一版。下載後可用瀏覽器直接開啟 `index.html`。

## 操作三個行情案例

| 案例 | 操作 | 預期結果 |
| --- | --- | --- |
| 平穩行情 | 保留預設買入 10 單位，按送審。切換風控審核人並按核准，然後按下一筆行情。 | 以 101.60 模擬成交，顯示成交費用與未實現損益。 |
| 價格跳升 | 用 100.10 的賣一行情送審，重播兩筆，再切換風控審核人按核准。 | 最新賣一 120.10，名目金額 1,201.00，超過 1,100.00 上限。 |
| 回落觸價 | 保留預設買入限價 99.00，送審並核准後繼續重播。 | 賣一到 98.10 時觸價成交，之前維持待成交。 |

每個情境一筆委託，成交以可用的模擬買一或賣一為準，費率為單次成交 10 個基點。未實現損益以中間價估算並扣除成交費用。市場與委託資料皆為合成示範，無券商連線。AI 協作整理互動介面及重現案例。

## 程式架構與重現方式

| 路徑 | 資料如何流動 | 可檢查的輸出 |
| --- | --- | --- |
| [行情重播](replay.py) | 逐筆讀取[合成行情](sample_quotes.csv)，保留到達順序，依商品核對序號與時間 | [重播結果](replay-results.json)中有 6 筆行情、1 次斷號和 2 筆亂序 |
| [策略分析](research.py) | 驗證[合成日線](sample_prices.csv)，用 SQLite 產生訊號，再計算淨值、費用與對照基準 | [逐期帳](research-results.json)含暖身期以外的 13 期及 3 種費率 |
| [交易模擬](simulation.js) | 介面送出委託，交易規則檢查角色和風控，下一筆行情起判斷撮合 | [互動頁](index.html)顯示委託狀態、審核紀錄、成交費用與未實現損益 |

使用 Python 3.9 以上。Python 範例與測試皆使用標準函式庫。交易模擬測試需 Node.js 18 以上。

```sh
python3 replay.py
python3 replay.py --sequence-contract increasing
python3 research.py
python3 -m unittest -v test_research test_replay
node --test test_simulation.cjs
```

行情重播改編自 StanCapital-App 第一版 `SequenceQualityTracker` 與重播事件的做法。行情重播、日線回測、交易前檢查各有自己的合成資料和輸出，分別驗證資料品質、分析計算與審核流程。

## English summary

An AI-assisted portfolio edition of StanCapital using synthetic market data. The Python replay module flags gaps and out-of-order quotes. A separate SQL research workflow produces a reproducible backtest ledger with a benchmark and transaction-cost sensitivity. The browser demo follows a simulated market or limit order from submission and risk review through a quote-driven fill, showing costs and mark-to-market P&L.

## 放到 GitHub Pages

將本資料夾的檔案放在儲存庫根目錄。在 GitHub 的 **Settings → Pages** 選擇 **Deploy from a branch**，再選主分支和 **/(root)**。[GitHub 官方說明](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

# StanCapital 的研究與驗證證據

## 可重現的公開案例

[查看研究結果](research.html) · [輸入 CSV](sample_prices.csv) · [Python 與 SQL](research.py) · [測試](test_research.py) · [逐期 JSON](research-results.json)

此案例用合成價格串起資料驗證、SQL 訊號、逐期模擬、費用與基準比較。可重跑的證據是程式、固定輸入、逐期帳及測試結果。數字只描述這組合成資料。

```sh
python3 research.py
python3 research.py --fee-bps 30
python3 -m unittest -v test_research
```

SQL 用前 3 筆收盤價計算平均，前一日收盤價高於該平均時，下一個交易日才以開盤價進場、收盤價出場。基準在相同可交易期間每天做同樣的開進收出，使用相同費率。每次交易收兩次費用，空手當日報酬與費用皆為零。最大回撤以逐期淨值及初始淨值計算。

## 歷代專案留下的具體實作線索

以下只刊登檔名、用途與有根據的進度，方便面試時說清楚來源。封存原始碼與資料沒有一併公開。 [完整沿革](ARCHIVE.md)

| 階段 | 封存中找到的證據 | 在此版本能驗證的能力 |
| --- | --- | --- |
| 台股研究 | `量化交易分析` 的 `taiwanstock/report.py`、`taiwanstock/backtest.py` 與市場資料分類目錄 | 用逐日資料產生可追查的分析輸出 |
| 因子研究 | `StanQuant_Pro` 的 `factor_registry.py`、`factor_pipeline.py` | 把訊號定義與模擬步驟分開，讓規則可測試 |
| 交易狀態與資料時點 | `Projects` 的 `0003-oms-state-machine.md`、`0004-pit-contract-enforcement.md` | 以狀態轉移呈現風控，並測試當日價格不會反向改變先前訊號 |
| 回測與風控分工 | `StanQuant-Platform` 的 `ADR-0011-backtest-engine-contract.md`、`ADR-0012-pretrade-risk-engine.md` 與 `test_sync_replay_bus.py` | 把研究回測和交易前限制拆開，在固定輸入下重現兩種結果 |
| 行情介面 | StanCapital-App 第一版的 `ADR-0011-market-data-provider.md`、`test_replay_provider.py`、`test_provider_contract.py` | 用同一份合成行情反覆檢查計算及審核結果 |

歷史資料用來說明設計和開發方向。公開程式是另外整理的 AI 協作案例，歷史測試本次未重跑。資料只有 16 筆，未測驗跨市場表現、實際成交滑價或策略的統計顯著性。

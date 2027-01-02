# 匯率計算機（fxcalc）架構說明

## 專案定位
純前端單頁式 PWA 匯率計算機，支援 5 種幣別同時即時換算、四則運算、歷史紀錄、深／淺色模式與離線快取，部署於 GitHub Pages。

## 檔案結構

| 檔案 | 用途 |
| --- | --- |
| `index.html` | 單頁應用程式主體（HTML / CSS / JS 整合） |
| `guide.html` | 獨立使用說明頁（手帳風圖文，供 App 內彈窗 `iframe` 與獨立瀏覽） |
| `assets/guide/` | `guide.html` 使用的 4 張介面截圖（`main-twd.jpg`、`main-usd.jpg`、`picker.jpg`、`history.jpg`） |
| `manifest.webmanifest` | PWA 設定檔（名稱、圖示、直向鎖定、主題色） |
| `sw.js` | Service Worker，管理離線快取與背景更新 |
| `icon-192.png` / `icon-512.png` | PWA 應用程式圖示（`any` / `maskable`） |
| `.nojekyll` | 停用 GitHub Pages Jekyll 建置 |

## 資料流與快取架構

```mermaid
flowchart LR
  API["主來源：ExchangeRate-API\n(open.er-api.com)"] -->|"成功"| Fetch["fetchRates()"]
  API -->|"失敗切換備援"| Backup["備援：Currency API\n(cdn.jsdelivr.net)"]
  Backup -->|"成功（保留冷門快取）"| Fetch
  Fetch -->|"更新匯率與日期"| LS["localStorage\n(fx-calculator-rates-v1)"]
  Backup -->|"皆離線／失敗"| Cache["快取匯率或內建 FALLBACK_PER"]
  LS --> UI["主畫面 5 列即時換算"]
  Cache --> UI
  User["使用者操作\n(點選／拖曳／滑動／鍵盤)"] --> State["localStorage\n(fx-calculator-state-v1)"]
  State --> UI
```

## 前端核心模組（`index.html`）
- **幣別資料與搜尋**：以 `Intl.DisplayNames` / `Intl.NumberFormat` 搭配覆寫表與 `SEARCH_ALIASES`（常用國家別名）提供全球幣別資訊與地區分類。
- **計算引擎**：`evalExpr()` 支援四則優先順序、Unicode `−` / ASCII `-` 正規化與開頭負號；`press()` 處理輸入防呆、百分比與 `=` 歷史寫入（最多保留 20 筆）。
- **互動操作**：
  - 幣別列：點選切換基準／清空、左右滑開啟幣別選擇面板、長按拖曳調整順序。
  - 鍵盤：`initPad()` 啟動時建立一次（支援 `⌫` 長按清空、`0` 長按輸入 `00`），並監聽全域實體鍵盤事件。
  - 匯率刷新：`fetchJsonWithTimeout()` 設 5 秒逾時（含回應讀取）；點按右上角匯率列手動刷新；頁面 `visibilitychange` 切回前景且 UTC 日期變更時自動重抓；超過 2 天顯示過期警示。
  - 使用說明彈窗：點按標題旁書本圖示開啟全頁式 `.panel`（`.guideMode` 內嵌 `<iframe src="guide.html">`），不跳出 PWA，點右上 `×` 或 `Esc` 關閉。

## PWA 快取策略（`sw.js`）
- **安裝策略**：逐檔快取，`./index.html` 必抓成功才裝入新版並取代舊快取；其餘靜態檔單檔失敗則跳過。
- **匯率 API（`open.er-api.com`、`cdn.jsdelivr.net`）**：`network-first`，不經 Service Worker 回傳過期快取；離線由前端退回 `localStorage` 快取或內建參考匯率。
- **主頁（`index.html` 與導航請求）**：`cache-first` 搭配背景更新（Stale-While-Revalidate），統一讀寫 `./index.html` 快取鍵，點開秒進；無快取才等網路，推送更新後下次開啟生效（已排除 `/guide.html`，避免誤導回主頁）。
- **靜態資源（`manifest.webmanifest`、圖示及按需載入的 `guide.html` / `assets/guide/`）**：`cache-first` 搭配背景更新（Stale-While-Revalidate）；`guide.html` 與截圖不納入 `SHELL_FILES` 預快取。

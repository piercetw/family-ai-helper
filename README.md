# Family AI Helper — 詐騙判讀 + 爸媽電腦遠端顧問 + 任何螢幕都是 MCP tool

> Nusa Hackathon Demo 6。長輩收到可疑訊息、電腦出狀況時，AI 先幫你看一眼。

一個 `transform()`，三個入口：**LINE**（家人與長輩）、**MCP**（Claude / Cursor 使用者）、**NusaKVM**（AI 看得到畫面，也能動手）。

## 為什麼做這個（要解決的真實困難）

- **長輩常被詐騙**：假客服、假包裹、投資群、假冒子女借錢。長輩分不出來，也不好意思一直問家人。
- **子女變成 24 小時 IT 客服**：「電腦怪怪的」「一直跳廣告」，遠端教學要講半小時，還常常講不清楚。
- **很多系統沒有 API**：舊 ERP、政府網站、機台介面。只要有螢幕，就可以讓 AI 透過 KVM 看和點。

做法：把「判讀」和「動手」都做成 headless 能力，放進長輩已經在用的 LINE，也放進工程師已經在用的 MCP。

## 三個模式

### 1. 🛡️ 詐騙訊息判讀（scam）

貼上簡訊或 LINE 訊息 → 風險等級（低／中／高）、原因、該怎麼做。

規則式判讀（真的在跑，離線可用）：網址與短網址、可疑網域結尾、轉帳／ATM、假客服與公務機關、保證獲利與帶單、緊急威脅語氣、驗證碼與密碼、假包裹、中獎、加好友、假冒親友借錢。命中越多、組合越危險，分數越高。

### 2. 🖥️ 爸媽電腦遠端顧問（helper）

描述問題（可選附截圖）→ 診斷 + 一步一步的 **KVM 動作計畫**（`screenshot` / `click` / `type` / `key`）。

- 內建 6 本劇本：彈出廣告、電腦很慢、網路、印表機、沒聲音、更新。
- 預設是 dry run，只輸出計畫；`execute: true` 才會交給 KVM adapter 執行。
- 刪除、付款、改密碼這類動作要先確認，`needsConfirmation` 為 true 時不會執行。
- KVM adapter 是介面（`kvm/index.js`）：`mock` 只記錄動作；`nusakvm` 是 scaffold。

### 3. 🔌 任何螢幕都是 tool（MCP）

最小的 stdio MCP server（`@modelcontextprotocol/sdk`），工具：

| tool | 說明 |
|---|---|
| `kvm_screenshot` | 擷取 KVM 連接的螢幕（mock 回傳佔位圖） |
| `kvm_click` | 點擊座標 |
| `kvm_type` | 輸入文字 |
| `kvm_key` | 按快速鍵，例如 `["ctrl","shift","esc"]` |
| `check_scam` | 詐騙判讀 |
| `plan_computer_fix` | 回傳診斷和 KVM 動作計畫（只規劃，不執行） |

## 入口

| 入口 | 給誰 | 狀態 |
|---|---|---|
| Web UI（`npm start`） | 展示用 | ✅ 可用 |
| LINE Official Account（`POST /webhook/line`） | 家人與長輩 | 🧱 scaffold |
| MCP（`npm run mcp`） | Claude / Cursor / ChatGPT 使用者 | ✅ 可用（KVM 為 mock） |
| NusaKVM 硬體 | 實機操作 | 🧱 scaffold（尚未串接） |

## 怎麼跑

```bash
npm install
npm start
```

打開 [http://localhost:3000](http://localhost:3000)。不需要任何 API key。換 port：`PORT=3001 npm start`。

冒煙測試：`npm test`

### 範例：詐騙判讀 API

```bash
curl -s -X POST localhost:3000/api/check-scam -H 'content-type: application/json' \
  -d '{"text":"【國泰世華】您的帳戶因異常登入已被凍結，請於24小時內點擊 https://cathay-verify.top/login 驗證身分，否則將停用。客服專員 LINE：@cathay888"}'
```

→ `risk: "高"`，score 100。原因包含：要你轉帳或操作 ATM、自稱客服、緊急威脅語氣、要你加好友、網址結尾不尋常（`.top`）。

```bash
curl -s -X POST localhost:3000/api/check-scam -H 'content-type: application/json' \
  -d '{"text":"媽，我今天跟朋友約吃飯，晚點回家，不用等我。"}'
```

→ `risk: "低"`，score 0，沒有命中任何詐騙特徵。

### 範例：遠端顧問 API

```bash
curl -s -X POST localhost:3000/api/transform -H 'content-type: application/json' \
  -d '{"mode":"helper","problem":"電腦一直跳出廣告視窗","execute":true}'
```

→ 劇本 `popup-ad`，7 步 KVM 動作（截圖 → 關視窗 → 開通知設定 → 移除不明網站 → 截圖確認），並由 mock adapter 逐步記錄。

## 加到 Cursor / Claude（MCP）

先在此資料夾執行過 `npm install`，再把路徑換成你自己的絕對路徑。

**Cursor** — `~/.cursor/mcp.json`（或專案內 `.cursor/mcp.json`）：

```json
{
  "mcpServers": {
    "family-ai-helper": {
      "command": "node",
      "args": ["/絕對路徑/family-ai-helper/mcp-server.js"]
    }
  }
}
```

**Claude Desktop** — `claude_desktop_config.json`，格式相同。**Claude Code**：

```bash
claude mcp add family-ai-helper -- node /絕對路徑/family-ai-helper/mcp-server.js
```

之後可以直接問：「這則簡訊是詐騙嗎？……」或「幫我規劃怎麼關掉我媽電腦的彈出廣告。」

## 哪些是真的，哪些是 scaffold

**真的（可跑、有驗證）**

- 規則式詐騙判讀（`scam.js`）
- 遠端顧問的劇本式診斷與 KVM 動作計畫（`helper.js`），包含 dry run 與需確認的保護
- Express API、Web UI、`transform()` 共用入口
- MCP stdio server 與 6 個 tool（KVM 為 mock adapter）
- 可選 LLM 路徑：設定 `AI_API_KEY`（OpenAI 相容端點，可用 `AI_BASE_URL`、`AI_MODEL` 調整）；失敗時自動退回規則。這段只有程式碼，**沒有用真的 key 驗證過**

**Scaffold / TODO**

- **NusaKVM 實機串接**（`kvm/nusakvm.js`）：所有方法會直接丟錯，不會假裝控制真機。要對接 HDMI 擷取與 USB HID。
- **LINE webhook**（`line.js`）：簽章驗證與 Reply API 的程式碼已寫，但沒有對真的 LINE 頻道測過；沒有 token 時只會記錄回覆。尚未做圖片訊息與 Flex Message 卡片。
- **截圖分析**：mock 模式只確認有收到，不會讀圖。要走視覺模型。
- 遠端顧問計畫裡的點擊座標只是示意（沒有真的看到畫面）。
- 沒有登入、權限、稽核紀錄。真的讓 AI 操作家人電腦之前，這些都是必要的。

## Roadmap

1. 串接 NusaKVM：HDMI 擷取 + USB HID，並加上「執行前先問長輩」的確認流程
2. LINE：圖片訊息（截圖判讀）、Flex Message 風險卡片、家人群組通知
3. 視覺模型讀畫面，座標由模型決定，取代示意座標
4. 本地模型（例如 DGX Spark）處理，資料不出家門
5. Streamable HTTP + Bearer token 版 MCP，讓 Claude / ChatGPT 遠端使用
6. 動作稽核紀錄、危險操作白名單
7. 詐騙資料庫：串接 165 反詐騙的公開名單

## 更多應用（Roadmap）

> 以下都是**概念，尚未實作**。工時是粗估，以現有 headless 後端與 MCP 架構為基礎，沒有逐一做技術驗證。

| 點子 | 一句話 | 入口 | 粗估工時 |
|---|---|---|---|
| 家電代操作 | KVM 加鏡頭或 HDMI 接電視盒、冷氣面板、機上盒，在 LINE 說「轉到民視」「冷氣 26 度」就照做 | LINE + KVM | 7–10 人天 |
| AI 畫面巡檢 | 接收銀機、POS 或監控主機，AI 定時看畫面，異常就推播並截圖 | MCP + KVM | 5 人天 |
| 老系統變 API | 沒有 API 的舊 ERP 或政府網站，由 KVM 代點，包成 MCP tool 給 Claude / Cursor 叫用 | MCP + KVM | 7 人天 |
| 實機 QA 機器人 | Cursor 改完 code，透過 KVM 在真的手機或平板上點一遍，錄影回報 | MCP + KVM | 5–7 人天 |
| 吃藥／量血壓小幫手 | 拍藥袋或血壓計畫面，自動記錄、提醒，整理成週報給子女或醫生 | LINE | 3–4 人天 |
| 帳單與信件翻譯官 | 拍水電單、政府信、保單，用白話說重點、何時要繳、要不要處理 | LINE | 2–3 人天 |
| 家庭相簿說故事 | 老照片丟進群組，AI 問長輩幾個問題，整理成有聲回憶錄 | LINE | 4 人天 |
| 會議白板轉任務 | 拍白板或手寫筆記，轉成 Notion 或 Linear 任務並指派 | MCP | 2–3 人天 |
| 語音轉商品上架 | 小賣家口述商品，產生蝦皮或 LINE 購物的標題、描述、圖片文案 | LINE + MCP | 3–4 人天 |

本專案已實作的是前面三個模式（詐騙判讀、遠端顧問、任何螢幕都是 tool）；上表第 2、3 項（畫面巡檢、老系統變 API）可直接建立在目前的 KVM adapter 與 MCP server 上。

## 專案結構

```
server.js        Express：/api/transform、/api/check-scam、/webhook/line
ai.js            transform() — mock 預設，可選 LLM
scam.js          規則式詐騙判讀
helper.js        遠端顧問劇本
kvm/             KVM adapter 介面、mock、NusaKVM scaffold
line.js          LINE webhook scaffold
mcp-server.js    MCP stdio server
public/          Web UI
data/sample.json 範例輸入
```

## NUSA hackathon demo 系列

1. [`receipt-to-expense-report`](https://github.com/piercetw/receipt-to-expense-report) — 收據 → 報帳單
2. [`booking-email-to-itinerary`](https://github.com/piercetw/booking-email-to-itinerary) — 訂位信 → 行程表
3. [`drawing-to-storybook`](https://github.com/piercetw/drawing-to-storybook) — 小孩的畫 → 故事書
4. [`voice-notes-to-family-update`](https://github.com/piercetw/voice-notes-to-family-update) — 語音筆記 → 家庭近況
5. [`voice-pitch-to-deck`](https://github.com/piercetw/voice-pitch-to-deck) — 口頭 pitch → 簡報
6. `family-ai-helper` — 詐騙判讀 + 遠端顧問 + 任何螢幕都是 tool（本專案）

## License

MIT

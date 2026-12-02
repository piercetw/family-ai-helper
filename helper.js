"use strict";

/**
 * Remote helper planner: problem description -> diagnosis + KVM action plan.
 * Mock path = keyword playbooks (real logic, but the plans are generic and
 * coordinates are placeholders, because the mock never sees the real screen).
 * A screenshot, if supplied, is only acknowledged in mock mode; reading it
 * needs the LLM path (vision model).
 */

const PLAYBOOKS = [
  {
    id: "popup-ad",
    match: /彈出|彈窗|廣告|跳出|病毒|中毒|警告視窗|瀏覽器.*(怪|亂)/,
    diagnosis: "很可能是瀏覽器通知被惡意網站取得權限，或裝了不明擴充功能。它通常不是真的中毒。",
    safe: "安全。只關視窗與關閉通知權限，不會刪資料。",
    actions: [
      { type: "screenshot", why: "先看畫面現況" },
      { type: "key", keys: ["alt", "F4"], why: "關掉最上層的彈出視窗（不要點視窗裡的任何按鈕）" },
      { type: "key", keys: ["ctrl", "l"], why: "切到網址列" },
      { type: "type", text: "chrome://settings/content/notifications", why: "開啟通知權限設定" },
      { type: "key", keys: ["enter"], why: "前往" },
      { type: "click", target: "不明網站旁的「⋮」→ 移除", x: 1100, y: 320, why: "移除不認得的網站" },
      { type: "screenshot", why: "確認結果" },
    ],
  },
  {
    id: "slow",
    match: /很慢|變慢|卡|當機|沒反應|lag/i,
    diagnosis: "常見原因是開機啟動項目太多、硬碟快滿，或有程式吃滿記憶體。",
    safe: "安全。只查看工作管理員，結束程序前會先請你確認。",
    actions: [
      { type: "screenshot", why: "先看畫面現況" },
      { type: "key", keys: ["ctrl", "shift", "esc"], why: "開啟工作管理員" },
      { type: "click", target: "「記憶體」欄位標題（由大到小排序）", x: 640, y: 120, why: "找出吃最多記憶體的程式" },
      { type: "screenshot", why: "把結果回報給子女確認要關哪個" },
      { type: "click", target: "「啟動」分頁", x: 300, y: 80, why: "檢查開機啟動項目" },
      { type: "screenshot", why: "列出可停用的項目，等確認後再停用" },
    ],
  },
  {
    id: "wifi",
    match: /wi-?fi|網路|上不了網|連不上|斷線|無線/i,
    diagnosis: "可能是 Wi-Fi 被關閉、飛航模式開啟，或路由器需要重新開機。",
    safe: "安全。只開關網路設定，不會改密碼。",
    actions: [
      { type: "screenshot", why: "看工作列的網路圖示狀態" },
      { type: "key", keys: ["win", "a"], why: "開啟快速設定" },
      { type: "click", target: "Wi-Fi 開關（若是關的就打開）", x: 1700, y: 900, why: "確認 Wi-Fi 已開啟、飛航模式已關閉" },
      { type: "screenshot", why: "確認是否已連上網路" },
    ],
  },
  {
    id: "printer",
    match: /印表機|列印|打印|printer/i,
    diagnosis: "常見原因是印表機離線、佇列卡住，或預設印表機被改掉。",
    safe: "安全。只清除列印佇列，不會移除印表機。",
    actions: [
      { type: "screenshot", why: "先看畫面現況" },
      { type: "key", keys: ["win", "r"], why: "開啟執行視窗" },
      { type: "type", text: "control printers", why: "開啟印表機設定" },
      { type: "key", keys: ["enter"], why: "前往" },
      { type: "click", target: "目標印表機 → 開啟佇列 → 取消所有文件", x: 600, y: 400, why: "清除卡住的工作" },
      { type: "screenshot", why: "確認印表機狀態為「就緒」" },
    ],
  },
  {
    id: "sound",
    match: /聲音|沒聲|音量|喇叭|靜音|麥克風|視訊|鏡頭/,
    diagnosis: "多半是被靜音、輸出裝置選錯，或應用程式的權限被關掉。",
    safe: "安全。只調整音量與輸出裝置。",
    actions: [
      { type: "screenshot", why: "先看畫面現況" },
      { type: "click", target: "工作列右下角喇叭圖示", x: 1750, y: 1060, why: "查看是否靜音、音量多少" },
      { type: "screenshot", why: "確認輸出裝置是否選對" },
    ],
  },
  {
    id: "update",
    match: /更新|update|升級|重開機/i,
    diagnosis: "系統更新卡住或需要重新啟動才能完成。",
    safe: "需要確認。重新開機前請先請長輩存檔。",
    actions: [
      { type: "screenshot", why: "先看畫面現況" },
      { type: "key", keys: ["win", "i"], why: "開啟設定" },
      { type: "click", target: "Windows Update", x: 200, y: 700, why: "查看更新狀態" },
      { type: "screenshot", why: "回報狀態，等長輩同意後才按「立即重新啟動」" },
    ],
  },
];

const FALLBACK = {
  id: "unknown",
  diagnosis: "描述還不夠具體，我先看一下畫面再判斷。",
  safe: "安全。只截圖，不做任何操作。",
  actions: [
    { type: "screenshot", why: "先看畫面現況" },
    { type: "screenshot", why: "（等你補充描述，或換成 LLM 路徑讀畫面後再規劃）" },
  ],
};

function mockPlan({ problem, hasScreenshot }) {
  const text = String(problem || "");
  const book = PLAYBOOKS.find((p) => p.match.test(text)) || FALLBACK;
  const needsConfirm = /需要確認/.test(book.safe);
  return {
    playbook: book.id,
    diagnosis: book.diagnosis,
    safety: book.safe,
    needsConfirmation: needsConfirm,
    screenshotNote: hasScreenshot
      ? "已收到截圖，但 mock 模式不會讀圖。設定 AI_API_KEY 走 LLM 路徑才會用視覺模型分析。"
      : "沒有附截圖。實機接上 NusaKVM 後，第一步會自己擷取畫面。",
    actions: book.actions.map((a, i) => ({ step: i + 1, ...a })),
    coordinatesAreExamples: true,
  };
}

module.exports = { mockPlan, PLAYBOOKS };

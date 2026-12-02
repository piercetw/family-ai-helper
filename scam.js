"use strict";

/**
 * Rule-based scam heuristic (real, runs offline).
 * Each rule has a weight; the score maps to 低 / 中 / 高 risk.
 * Written for Taiwan-style SMS / LINE scams, but the structure is generic.
 */

const RULES = [
  { id: "transfer", weight: 25, re: /轉帳|匯款|匯入|轉入|帳戶|安全帳戶|監管帳戶|ATM|提款機|解除分期|取消分期|重複扣款|誤設/i,
    reason: "要你轉帳、匯款或操作 ATM。真正的銀行和政府不會這樣要求。" },
  { id: "fake-service", weight: 25, re: /客服|專員|警察|檢察官|法院|地檢|刑事局|金管會|銀行通知|電信局|健保局|公務機關/,
    reason: "自稱客服、警察、檢察官或官方單位。這是最常見的冒充手法。" },
  { id: "guaranteed-profit", weight: 30, re: /保證獲利|穩賺|保本|高報酬|零風險|翻倍|月入[\d,]+萬?|內線|老師帶單|飆股|投資群|入群/,
    reason: "保證獲利、帶單或內線投資。沒有零風險的高報酬。" },
  { id: "urgency", weight: 15, re: /立即|馬上|限時|24\s*小時|今天內|否則|逾期|將被?(停用|凍結|註銷|起訴|扣押)|最後通知|緊急|即將失效/,
    reason: "用緊急或威脅的語氣，逼你沒時間想。" },
  { id: "credentials", weight: 30, re: /驗證碼|OTP|密碼|身分證|身份證|卡號|信用卡|CVV|安全碼|銀行帳號|簽署?授權/i,
    reason: "要你提供驗證碼、密碼、卡號或身分證。這些絕對不能給別人。" },
  { id: "parcel", weight: 15, re: /包裹|物流|宅配|無法投遞|地址不完整|運費|關稅|補繳|未?取件/,
    reason: "包裹或物流通知加上補繳費用，是常見的釣魚簡訊。" },
  { id: "prize", weight: 20, re: /恭喜.*(中獎|獲得|抽中)|中獎|領取獎金|免費領|贈品|紅包|點數即將/,
    reason: "中獎或免費領取，通常是為了騙你點連結或給資料。" },
  { id: "add-friend", weight: 15, re: /加(我)?(LINE|賴|好友)|line\.me\/ti|@\w{4,}|掃描?QR|掃碼/i,
    reason: "要你加陌生人好友或掃碼，把對話帶離平台。" },
  { id: "romance-loan", weight: 15, re: /借我|急用|周轉|週轉|借錢|我換新號碼|換手機了|我是你(兒子|女兒|孫|同學|朋友)/,
    reason: "假冒親友借錢或說換了新號碼，請先打原本的電話確認。" },
];

const SHORTENERS = /(bit\.ly|tinyurl\.com|reurl\.cc|pse\.is|t\.ly|is\.gd|cutt\.ly|lihi\d?\.cc|ppt\.cc|rb\.gy|shorturl\.at)/i;
const SUSPICIOUS_TLD = /\.(top|xyz|icu|vip|cc|click|work|support|live|shop|buzz|cfd|sbs|rest)(\/|$|\s|\?)/i;
const URL_RE = /(https?:\/\/[^\s]+|\b[a-z0-9-]+(\.[a-z0-9-]+)+\/[^\s]*)/gi;

function extractUrls(text) {
  return (text.match(URL_RE) || []).map((u) => u.replace(/[)。，,.]+$/, ""));
}

function analyze(text) {
  const t = String(text || "").trim();
  const reasons = [];
  const matched = [];
  let score = 0;

  for (const rule of RULES) {
    const m = t.match(rule.re);
    if (m) {
      score += rule.weight;
      matched.push({ id: rule.id, hit: m[0] });
      reasons.push(rule.reason);
    }
  }

  const urls = extractUrls(t);
  if (urls.length) {
    score += 10;
    if (urls.some((u) => SHORTENERS.test(u))) {
      score += 20;
      matched.push({ id: "short-url", hit: urls.find((u) => SHORTENERS.test(u)) });
      reasons.push("連結是短網址，看不出真正會連到哪裡。");
    } else if (urls.some((u) => SUSPICIOUS_TLD.test(u + " "))) {
      score += 20;
      matched.push({ id: "odd-domain", hit: urls.find((u) => SUSPICIOUS_TLD.test(u + " ")) });
      reasons.push("網址的結尾很不尋常（例如 .top、.xyz、.vip），官方網站很少用。");
    } else {
      reasons.push("訊息裡有連結。先不要點，自己從官方 App 或網站進去確認。");
    }
  }

  // Combination bonus: money/credentials + pressure is the classic pattern.
  const ids = new Set(matched.map((m) => m.id));
  if ((ids.has("transfer") || ids.has("credentials")) && (ids.has("urgency") || ids.has("fake-service"))) {
    score += 15;
  }

  // Impersonated relative asking for money is high risk on its own.
  if (ids.has("romance-loan") && ids.has("transfer")) score += 25;

  score = Math.min(100, score);
  const level = score >= 60 ? "高" : score >= 30 ? "中" : "低";

  const actions =
    level === "高"
      ? [
          "不要回覆、不要點連結、不要轉帳、不要給任何驗證碼或密碼。",
          "用你自己存的官方電話（或卡片背面的號碼）打回去問。",
          "打 165 反詐騙專線諮詢；已經轉帳請立刻打 165 和銀行。",
          "把訊息截圖，傳給家人看一下，再刪掉。",
        ]
      : level === "中"
        ? [
            "先不要點連結或回覆。",
            "自己開官方 App 或網站查詢，不要用訊息裡的連結。",
            "拿不定主意，就把截圖傳給家人，或打 165 問問看。",
          ]
        : [
            "目前沒有看到明顯的詐騙特徵，但仍要小心。",
            "只要涉及金錢、驗證碼或個資，就先打電話跟對方本人確認。",
          ];

  if (!reasons.length) reasons.push("沒有命中常見的詐騙關鍵字或網址特徵。");

  return { risk: level, score, reasons, actions, matched, urls };
}

module.exports = { analyze };

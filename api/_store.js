const fs = require("fs");
const path = require("path");

const STATE_KEY = "horizon_os_state_v1";
const TMP_FILE = path.join(process.env.VERCEL ? "/tmp" : process.cwd(), "horizon_os_state.json");

function getIstInfo(offsetDays = 0) {
  const istMs = Date.now() + 330 * 60000 + offsetDays * 86400000;
  const d = new Date(istMs);
  return {
    date: d.toISOString().slice(0, 10),
    hhmm: d.toISOString().slice(11, 16),
    minutes: d.getUTCHours() * 60 + d.getUTCMinutes(),
    isSunday: d.getUTCDay() === 0
  };
}

function getDefaultState() {
  const today = getIstInfo(0).date;
  return {
    northStarQuote: "We overestimate what we can do in 1 year, and underestimate what we can do in 10. Your 2036 self is counting on today.",
    visions: [
      { id: "v1", title: "Financial Independence & Consistent Systematic Trading/Business", targetYear: 2036, progress: 10, bridge2027: "Execute strict risk-managed trading + daily process for 12 straight months" }
    ],
    goals: [
      { id: "g1", title: "Execute my trading/business playbook with zero emotional discipline breaks", difficulty: "Hard", why: "True freedom and peace of mind for myself and my family", feeling: "Calm, proud, and in complete control", funded: true, progress: 15, visionId: "v1" },
      { id: "g2", title: "Build peak physical energy & 7.5h sleep discipline", difficulty: "Hard", why: "Sharp focus under pressure requires a healthy body", feeling: "Energetic, clear-headed, unstoppable", funded: true, progress: 20, visionId: "v1" }
    ],
    monthlyHabit: {
      name: "Daily Deep Execution + Pre-Market / Review Ritual",
      fullVersion: "60 mins focused execution + journal log before 10:00 PM",
      microVersion: "10 mins focused review + write 1 key lesson (Worst-Day Insurance)",
      reward: "Guilt-free favorite treat / evening show after logging",
      cue: "Favorite instrumental playlist + phone on Do Not Disturb",
      goalId: "g1",
      verdict: "Keep",
      startDate: today
    },
    premortems: [
      { id: "pm1", quarter: "Q1 2027", type: "Behavioral", fear: "Late nights or stressful day causes me to skip my routine twice", thenAction: "Immediately switch to the 10-min Micro Version before 8:30 PM to never miss twice" }
    ],
    dailyLogs: {},
    reviews: [],
    alerts: {
      morningOn: true,
      morningTime: "07:00",
      eveningOn: true,
      eveningTime: "21:00",
      sundayOn: true,
      sundayTime: "20:00",
      nmtOn: true,
      nmtTime: "14:00",
      appUrl: ""
    },
    lastSent: {}
  };
}

function getRedisCreds() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || "";
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || "";
  if (url && token) return { url: url.replace(/\/$/, ""), token };
  return null;
}

async function loadState() {
  const redis = getRedisCreds();
  if (redis) {
    const resp = await fetch(`${redis.url}/get/${STATE_KEY}`, {
      headers: { Authorization: `Bearer ${redis.token}` },
      cache: "no-store"
    });
    if (resp.ok) {
      const json = await resp.json();
      if (json && json.result) {
        try {
          const parsed = typeof json.result === "string" ? JSON.parse(json.result) : json.result;
          return { state: { ...getDefaultState(), ...parsed }, backend: "cloud" };
        } catch (_) {}
      }
    }
    return { state: getDefaultState(), backend: "cloud" };
  }

  try {
    if (fs.existsSync(TMP_FILE)) {
      const raw = fs.readFileSync(TMP_FILE, "utf8");
      return { state: { ...getDefaultState(), ...JSON.parse(raw) }, backend: "local" };
    }
  } catch (_) {}
  return { state: getDefaultState(), backend: "local" };
}

async function saveState(state) {
  const redis = getRedisCreds();
  if (redis) {
    const payload = JSON.stringify(state);
    const resp = await fetch(`${redis.url}/set/${STATE_KEY}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${redis.token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });
    if (!resp.ok) {
      throw new Error(`Redis save failed (${resp.status})`);
    }
    return { backend: "cloud" };
  }

  fs.writeFileSync(TMP_FILE, JSON.stringify(state, null, 2), "utf8");
  return { backend: "local" };
}

function escHtml(s) {
  return String(s || "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
}

function calcStreak(state) {
  const today = getIstInfo(0).date;
  const tLog = state.dailyLogs && state.dailyLogs[today];
  const startOff = tLog && (tLog.status === "full" || tLog.status === "micro") ? 0 : -1;
  let streak = 0;
  for (let i = startOff; i > -365; i--) {
    const d = getIstInfo(i).date;
    const l = state.dailyLogs && state.dailyLogs[d];
    if (l && (l.status === "full" || l.status === "micro")) streak++;
    else break;
  }
  return streak;
}

function buildTelegramMessage(kind, state) {
  const today = getIstInfo(0).date;
  const yest = getIstInfo(-1).date;
  const logs = state.dailyLogs || {};
  const tLog = logs[today];
  const yLog = logs[yest];
  const hasPrevHistory = Object.keys(logs).some((k) => k < today);
  const yMissed = hasPrevHistory && (!yLog || yLog.status === "miss" || yLog.status === "pending");
  const streak = calcStreak(state);
  const mh = state.monthlyHabit || {};
  const funded = (state.goals || []).filter((g) => g.funded).slice(0, 5);
  const appUrl = (state.alerts && state.alerts.appUrl) ? state.alerts.appUrl : "";
  const linkLine = appUrl ? `\n\n📱 <a href="${escHtml(appUrl)}">Open सankalp on Mobile</a>` : "";

  const goalsTxt = funded
    .map((g, idx) => `${idx + 1}. <b>${escHtml(g.title)}</b>\n   <i>WHY:</i> ${escHtml(g.why)}`)
    .join("\n");

  const nmtHeader = yMissed
    ? `🚨 <b>NEVER MISS TWICE ALERT!</b>\nKal miss hua tha — aaj streak bachane ke liye kam se kam <b>Micro Version</b> zaroor karein.\n\n`
    : "";

  if (kind === "morning") {
    return (
      `🌅 <b>सankalp — MORNING BRIEF (${today})</b>\n\n` +
      nmtHeader +
      `🔭 <b>10-Year North Star:</b>\n<i>${escHtml(state.northStarQuote)}</i>\n\n` +
      `🎯 <b>Active 2027 Priorities:</b>\n${goalsTxt || "No funded goals yet"}\n\n` +
      `🔥 <b>Today's Habit (Streak: ${streak}d):</b>\n` +
      `✅ <b>Full:</b> ${escHtml(mh.fullVersion)}\n` +
      `⚡ <b>Micro (Worst-Day):</b> ${escHtml(mh.microVersion)}\n` +
      `🎁 <b>Earn-It Reward:</b> ${escHtml(mh.reward)}` +
      linkLine
    );
  }

  if (kind === "nmt") {
    return (
      `🚨 <b>NEVER MISS TWICE — RESCUE NUDGE</b>\n\n` +
      `Kal aapka habit miss hua tha aur aaj abhi tak log nahi hua hai.\n` +
      `<i>"A habit never dies on the day you miss. It dies the day after."</i>\n\n` +
      `⚡ <b>Bas 10-Min Micro Version Abhi Karein:</b>\n${escHtml(mh.microVersion)}` +
      linkLine
    );
  }

  if (kind === "evening") {
    const doneToday = tLog && (tLog.status === "full" || tLog.status === "micro");
    const statusLine = doneToday
      ? `✅ Aaj already <b>${tLog.status.toUpperCase()}</b> logged hai! (Streak: ${streak}d). Apna Earn-It Reward enjoy karein.`
      : `⏳ Aaj abhi tak log nahi hua hai! Sone se pehle <b>Full</b> ya kam se kam <b>Micro Version</b> zaroor karein:\n⚡ <i>${escHtml(mh.microVersion)}</i>`;
    return (
      `🌙 <b>सankalp — EVENING CHECK-IN (${today})</b>\n\n` +
      nmtHeader +
      statusLine +
      linkLine
    );
  }

  if (kind === "sunday") {
    let wkDone = 0;
    for (let i = 0; i > -7; i--) {
      const l = logs[getIstInfo(i).date];
      if (l && (l.status === "full" || l.status === "micro")) wkDone++;
    }
    return (
      `📋 <b>SUNDAY 15-MIN REVIEW (${today})</b>\n\n` +
      `📊 <b>This Week:</b> ${wkDone}/7 days executed | Streak: ${streak}d\n\n` +
      `App khol kar yeh <b>3 Questions</b> likhein:\n` +
      `1️⃣ What did I commit to this week?\n` +
      `2️⃣ What did I miss twice (if anything)?\n` +
      `3️⃣ What needs to change next week?` +
      linkLine
    );
  }

  return (
    `✅ <b>सankalp TEST ALERT</b>\n` +
    `IST Date: ${today} | Time: ${getIstInfo(0).hhmm}\n` +
    `Streak: ${streak}d | Funded Goals: ${funded.length}/5` +
    linkLine
  );
}

async function sendTelegram(htmlText) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) {
    return { ok: false, error: "Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID environment variables." };
  }
  const resp = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text: htmlText,
      parse_mode: "HTML",
      disable_web_page_preview: true
    })
  });
  const data = await resp.json();
  if (!resp.ok || !data.ok) {
    return { ok: false, error: data.description || `Telegram HTTP ${resp.status}` };
  }
  return { ok: true, messageId: data.result && data.result.message_id };
}

module.exports = {
  getIstInfo,
  getDefaultState,
  loadState,
  saveState,
  buildTelegramMessage,
  sendTelegram
};

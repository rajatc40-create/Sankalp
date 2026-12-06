const { getIstInfo, loadState, saveState, buildTelegramMessage, sendTelegram } = require("./_store");

function parseHHMM(str, fallbackMin) {
  if (!str || !/^\d{2}:\d{2}$/.test(str)) return fallbackMin;
  const [h, m] = str.split(":").map(Number);
  return h * 60 + m;
}

function isWithinWindow(curMin, targetMin, windowLen = 16) {
  const diff = (curMin - targetMin + 1440) % 1440;
  return diff >= 0 && diff < windowLen;
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  // Optional secret guard (Vercel Cron sends Authorization: Bearer <CRON_SECRET> automatically)
  const expectedSecret = process.env.CRON_SECRET;
  if (expectedSecret) {
    const authHeader = req.headers.authorization || "";
    const querySecret = (req.query && req.query.secret) || "";
    if (authHeader !== `Bearer ${expectedSecret}` && querySecret !== expectedSecret) {
      return res.status(401).json({ ok: false, error: "Unauthorized" });
    }
  }

  try {
    const { state, backend } = await loadState();
    const ist = getIstInfo(0);
    const yestDate = getIstInfo(-1).date;
    const alerts = state.alerts || {};
    const lastSent = state.lastSent || {};
    const force = req.query && req.query.force;

    const logs = state.dailyLogs || {};
    const tLog = logs[ist.date];
    const yLog = logs[yestDate];
    const hasPrevHistory = Object.keys(logs).some((k) => k < ist.date);
    const yMissed = hasPrevHistory && (!yLog || yLog.status === "miss" || yLog.status === "pending");
    const tDone = tLog && (tLog.status === "full" || tLog.status === "micro");

    const sentResults = [];

    const maybeSend = async (slot, enabled, hhmm, defaultMin, extraCond = true) => {
      const targetMin = parseHHMM(hhmm, defaultMin);
      const due = force === slot || (enabled && extraCond && lastSent[slot] !== ist.date && isWithinWindow(ist.minutes, targetMin, 18));
      if (!due) return;

      const msg = buildTelegramMessage(slot, state);
      const r = await sendTelegram(msg);
      if (r.ok) {
        lastSent[slot] = ist.date;
      }
      sentResults.push({ slot, ...r });
    };

    await maybeSend("morning", alerts.morningOn !== false, alerts.morningTime, 7 * 60);
    await maybeSend("nmt", alerts.nmtOn !== false, alerts.nmtTime, 14 * 60, yMissed && !tDone);
    await maybeSend("evening", alerts.eveningOn !== false, alerts.eveningTime, 21 * 60);
    await maybeSend("sunday", alerts.sundayOn !== false, alerts.sundayTime, 20 * 60, ist.isSunday);

    if (sentResults.some((x) => x.ok)) {
      state.lastSent = lastSent;
      await saveState(state);
    }

    return res.status(200).json({
      ok: true,
      backend,
      istDate: ist.date,
      istTime: ist.hhmm,
      isSunday: ist.isSunday,
      sent: sentResults
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
};

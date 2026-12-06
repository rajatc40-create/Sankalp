const { loadState, buildTelegramMessage, sendTelegram } = require("./_store");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const mode = body.mode || "test";
    const { state } = await loadState();
    const msg = buildTelegramMessage(mode, state);
    const result = await sendTelegram(msg);
    if (!result.ok) {
      return res.status(400).json(result);
    }
    return res.status(200).json(result);
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
};

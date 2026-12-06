const { loadState, saveState } = require("./_store");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "GET") {
    try {
      const { state, backend } = await loadState();
      return res.status(200).json({ ok: true, backend, state });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err.message });
    }
  }

  if (req.method === "POST") {
    try {
      const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
      if (!body.state || typeof body.state !== "object") {
        return res.status(400).json({ ok: false, error: "Missing state payload" });
      }
      const { backend } = await saveState(body.state);
      return res.status(200).json({ ok: true, backend });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err.message });
    }
  }

  return res.status(405).json({ ok: false, error: "Method not allowed" });
};

/**
 * Vercel Serverless Function: /api/config
 * Stores and retrieves the Paarth Grand menu config in Upstash Redis.
 *
 * Required Environment Variables in Vercel:
 *   - UPSTASH_REDIS_REST_URL
 *   - UPSTASH_REDIS_REST_TOKEN
 */

const REDIS_KEY = "paarth_grand_menu_config";

module.exports = async function handler(req, res) {
  // Remove any trailing slash from the Upstash URL
  const rawUrl = process.env.UPSTASH_REDIS_REST_URL || "";
  const url = rawUrl.replace(/\/+$/, "");
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || "";

  // Prevent caching so all guest phones always get the latest menu
  res.setHeader("Cache-Control", "no-store, max-age=0");

  if (!url || !token) {
    return res.status(500).json({
      error: "Missing UPSTASH_REDIS_REST_URL or UPSTASH_REDIS_REST_TOKEN environment variables."
    });
  }

  try {
    // 1. GET /api/config -> Fetch saved menu config from Upstash Redis
    if (req.method === "GET") {
      const response = await fetch(`${url}/get/${REDIS_KEY}`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (!response.ok) {
        const text = await response.text().catch(() => "");
        return res.status(502).json({ error: `Failed to read from Redis: ${text || response.status}` });
      }

      const data = await response.json();
      if (!data.result) {
        return res.status(404).json({ error: "No saved config yet." });
      }

      const config = typeof data.result === "string" ? JSON.parse(data.result) : data.result;
      return res.status(200).json(config);
    }

    // 2. POST /api/config -> Save updated menu config to Upstash Redis
    if (req.method === "POST") {
      const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;

      if (!body || !Array.isArray(body.items)) {
        return res.status(400).json({ error: "Invalid menu config payload." });
      }

      // Use Upstash's standard command array format for reliable writes
      const response = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(["SET", REDIS_KEY, JSON.stringify(body)])
      });

      if (!response.ok) {
        const text = await response.text().catch(() => "");
        return res.status(502).json({ error: `Failed to write to Redis: ${text || response.status}` });
      }

      return res.status(200).json({ ok: true, savedAt: new Date().toISOString() });
    }

    res.setHeader("Allow", ["GET", "POST"]);
    return res.status(405).json({ error: `Method ${req.method} Not Allowed` });
  } catch (err) {
    console.error("API /api/config error:", err);
    return res.status(500).json({ error: err.message || "Internal server error." });
  }
};

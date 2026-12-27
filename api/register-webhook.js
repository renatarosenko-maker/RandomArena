
export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ ok: false });
  }

  const token = process.env.BOT_TOKEN;
  const secret = process.env.KIDSGRAM_WEBHOOK_SECRET;
  const setupKey = process.env.TEST_INVOICE_KEY;

  if (!token || !secret || !setupKey) {
    return res.status(500).json({
      ok: false,
      error: "Missing server configuration"
    });
  }

  if (req.query.key !== setupKey) {
    return res.status(403).json({
      ok: false,
      error: "Access denied"
    });
  }

  try {
    const response = await fetch(
      `https://api-kidsgram.duckdns.org/bot${token}/setWebhook`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: "https://randomarena-seven.vercel.app/api/webhook",
          secret_token: secret,
          drop_pending_updates: false
        })
      }
    );

    const data = await response.json();

    return res.status(response.ok ? 200 : 502).json({
      ok: data.ok === true,
      description: data.description || null,
      result: data.result ?? null
    });
  } catch (error) {
    return res.status(500).json({
      ok: false,
      error: "Connection error"
    });
  }
}

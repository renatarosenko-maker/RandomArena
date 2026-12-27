
export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const token = process.env.BOT_TOKEN;
  const key = process.env.TEST_INVOICE_KEY;

  if (!token || !key) {
    return res.status(500).json({ error: "Missing configuration" });
  }

  if (req.query.key !== key) {
    return res.status(403).json({ error: "Access denied" });
  }

  try {
    const response = await fetch(
      `https://api-kidsgram.duckdns.org/bot${token}/getWebhookInfo`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({})
      }
    );

    const data = await response.json();

    return res.status(200).json({
      http_status: response.status,
      api_ok: data.ok,
      webhook: data.result || null,
      description: data.description || null
    });
  } catch (error) {
    return res.status(500).json({
      error: "Connection error",
      details: String(error)
    });
  }
}

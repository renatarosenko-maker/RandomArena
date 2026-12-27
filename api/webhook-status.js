
export default async function handler(req, res) {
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
        body: JSON.stringify({}),
        signal: AbortSignal.timeout(20000)
      }
    );

    const raw = await response.text();

    return res.status(200).json({
      http_status: response.status,
      response: raw
    });
  } catch (error) {
    return res.status(500).json({
      error: error.name,
      message: error.message,
      cause: error.cause ? {
        code: error.cause.code,
        message: error.cause.message
      } : null
    });
  }
}

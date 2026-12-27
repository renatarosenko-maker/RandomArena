export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const token = process.env.BOT_TOKEN;
  const key = process.env.TEST_INVOICE_KEY;

  if (!token || !key) {
    return res.status(500).json({ error: "Missing environment variables" });
  }

  if (req.query.key !== key) {
    return res.status(403).json({ error: "Access denied" });
  }

  try {
    const response = await fetch(
      `https://api-kidsgram.duckdns.org/bot${token}/sendInvoice`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(20000),
        body: JSON.stringify({
          chat_id: 1780243462,
          title: "RandomArena — тест",
          description: "Тестовое пополнение баланса",
          payload: "randomarena_test_50",
          currency: "XTR",
          prices: [{ label: "50 Stars", amount: 50 }]
        })
      }
    );

    const raw = await response.text();

    return res.status(200).json({
      http_status: response.status,
      response: raw
    });
  } catch (error) {
    return res.status(500).json({
      error: "Connection error",
      details: String(error)
    });
  }
}

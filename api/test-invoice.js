
export default async function handler(req, res) {
  const token = process.env.BOT_TOKEN;

  if (!token) {
    return res.status(500).json({ error: "BOT_TOKEN missing" });
  }

  try {
    const response = await fetch(
      `https://api-kidsgram.duckdns.org/bot${token}/createInvoiceLink`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          title: "RandomArena Test",
          description: "Test invoice for 50 Stars",
          payload: "randomarena_test_50",
          currency: "XTR",
          prices: [
            { label: "50 Stars", amount: 50 }
          ]
        })
      }
    );

    const data = await response.json();

    return res.status(200).json({
      http_status: response.status,
      api_ok: data.ok,
      error_code: data.error_code || null,
      description: data.description || null,
      invoice_created: Boolean(data.result)
    });

  } catch (error) {
    return res.status(500).json({
      error: "Connection error",
      details: String(error)
    });
  }
}

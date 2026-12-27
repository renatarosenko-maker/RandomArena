
export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const token = process.env.BOT_TOKEN;

  if (!token) {
    return res.status(500).json({ error: "BOT_TOKEN missing" });
  }

  try {
    const response = await fetch(
      `https://api.telegram.org/bot${token}/createInvoiceLink`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "RandomArena — тест",
          description: "Тестовый счёт на 50 Stars",
          payload: "randomarena_test_50",
          currency: "XTR",
          prices: [{ label: "50 Stars", amount: 50 }]
        })
      }
    );

    const data = await response.json();

    if (!data.ok) {
      return res.status(400).json({
        ok: false,
        error: data.description
      });
    }

    return res.status(200).json({
      ok: true,
      invoice_url: data.result
    });
  } catch {
    return res.status(500).json({ error: "Server error" });
  }
}


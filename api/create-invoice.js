
export default async function handler(req, res) {
  if (req.method !== "POST" && req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const token = process.env.BOT_TOKEN;

  if (!token) {
    return res.status(500).json({
      ok: false,
      error: "BOT_TOKEN missing"
    });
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
          title: "Пополнение RandomArena",
          description: "Пополнение игрового баланса на 50 Stars",
          payload: `topup_${Date.now()}`,
          currency: "XTR",
          prices: [
            {
              label: "50 Stars",
              amount: 50
            }
          ]
        })
      }
    );

    const data = await response.json();

    if (!data.ok) {
      return res.status(400).json({
        ok: false,
        error: data.description || "Invoice creation failed"
      });
    }

    return res.status(200).json({
      ok: true,
      invoice_url: data.result
    });

  } catch (error) {
    return res.status(500).json({
      ok: false,
      error: "Server error"
    });
  }
}

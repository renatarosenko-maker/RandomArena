
export default async function handler(req, res) {
  const token = process.env.BOT_TOKEN;

  if (!token) {
    return res.status(500).json({ error: "BOT_TOKEN missing" });
  }

  try {
    const response = await fetch(
      `https://api-kidsgram.duckdns.org/bot${token}/getMe`
    );

    const data = await response.json();

    return res.status(200).json({
      bot_api: data.ok ? "connected" : "error",
      bot: data.result?.username || null,
      invoice_method: "createInvoiceLink",
      note: "Next we need to test invoice creation separately."
    });
  } catch {
    return res.status(500).json({ error: "Connection error" });
  }
}

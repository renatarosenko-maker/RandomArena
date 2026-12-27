export default async function handler(req, res) {
  const token = process.env.BOT_TOKEN;

  if (!token) {
    return res.status(500).json({ error: "BOT_TOKEN missing" });
  }

  try {
    const response = await fetch(
      `https://api-kidsgram.duckdns.org/bot${token}/getMe`,
      {
        method: "POST",
        signal: AbortSignal.timeout(15000)
      }
    );

    const data = await response.json();

    return res.status(200).json({
      http_status: response.status,
      api_ok: data.ok,
      description: data.description || null,
      bot: data.result || data.bot || null
    });
  } catch (error) {
    return res.status(500).json({
      error: "Connection error",
      details: String(error)
    });
  }
}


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

    return res.status(response.status).json({
      ok: data.ok,
      description: data.description || null,
      bot: data.result
        ? {
            username: data.result.username,
            first_name: data.result.first_name
          }
        : null
    });
  } catch {
    return res.status(500).json({ error: "Connection error" });
  }
}

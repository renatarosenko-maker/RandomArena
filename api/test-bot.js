
export default async function handler(req, res) {
  const token = process.env.BOT_TOKEN;

  if (!token) {
    return res.status(500).json({ error: "BOT_TOKEN missing" });
  }

  try {
    const response = await fetch(
      `https://api-kidsgram.duckdns.org/bot${token}/getUpdates`,
      { method: "POST" }
    );

    const data = await response.json();

    return res.status(200).json({
      ok: data.ok,
      updates: (data.result || []).map(update => ({
        update_id: update.update_id,
        message: update.message ? {
          chat_id: update.message.chat?.id,
          user_id: update.message.from?.id,
          username: update.message.from?.username,
          text: update.message.text
        } : null
      })),
      error: data.description || null
    });
  } catch (error) {
    return res.status(500).json({ error: String(error) });
  }
}

export default async function handler(req, res) {
  const token = process.env.BOT_TOKEN;

  if (!token) {
    return res.status(500).json({
      error: "BOT_TOKEN missing"
    });
  }

  try {
    const response = await fetch(
      `https://api-kidsgram.duckdns.org/bot${token}/getUpdates`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({})
      }
    );

    const data = await response.json();

    return res.status(200).json({
      ok: data.ok,
      updates: (data.result || []).map(update => ({
        update_id: update.update_id,
        message: update.message || null,
        pre_checkout_query: update.pre_checkout_query || null
      })),
      error: data.description || null
    });
  } catch (error) {
    return res.status(500).json({
      error: "Connection error",
      details: String(error)
    });
  }
}

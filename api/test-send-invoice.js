
export default async function handler(req, res) {
  const token = process.env.BOT_TOKEN;

  if (!token) {
    return res.status(500).json({
      error: "BOT_TOKEN missing"
    });
  }

  try {
    const response = await fetch(
      `https://api-kidsgram.duckdns.org/bot${token}/sendInvoice`,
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
      http_status: response.status,
      api_ok: data.ok,
      error_code: data.error_code || null,
      description: data.description || null,
      method_found: data.error_code !== 404
    });
  } catch (error) {
    return res.status(500).json({
      error: String(error)
    });
  }
}

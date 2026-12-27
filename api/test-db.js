
export default async function handler(req, res) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    return res.status(500).json({
      ok: false,
      message: "Supabase variables missing"
    });
  }

  try {
    const response = await fetch(
      `${url}/rest/v1/players?select=id&limit=1`,
      {
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`
        }
      }
    );

    if (!response.ok) {
      return res.status(500).json({
        ok: false,
        message: "Database connection failed",
        status: response.status
      });
    }

    return res.status(200).json({
      ok: true,
      message: "RandomArena database connected!"
    });
  } catch {
    return res.status(500).json({
      ok: false,
      message: "Connection error"
    });
  }
}

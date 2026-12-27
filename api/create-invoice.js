export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const token = process.env.BOT_TOKEN;

  if (!token) {
    return res.status(500).json({ error: "BOT_TOKEN is not configured" });
  }

  return res.status(200).json({
    message: "Сервер RandomArena работает!",
    payment: "Пока тестовый режим"
  });
}

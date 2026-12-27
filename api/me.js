
import { createHmac, timingSafeEqual } from "node:crypto";

function verifyInitData(initData, botToken) {
  const params = new URLSearchParams(initData);
  const receivedHash = params.get("hash");

  if (!receivedHash || !/^[a-f0-9]{64}$/i.test(receivedHash)) {
    return null;
  }

  const authDate = Number(params.get("auth_date"));

  if (!Number.isFinite(authDate)) return null;

  // Не принимаем данные старше 24 часов
  const now = Math.floor(Date.now() / 1000);

  if (authDate > now + 60 || now - authDate > 86400) {
    return null;
  }

  const dataCheckString = [...params.entries()]
    .filter(([key]) => key !== "hash" && key !== "signature")
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");

  const secretKey = createHmac("sha256", "WebAppData")
    .update(botToken)
    .digest();

  const calculatedHash = createHmac("sha256", secretKey)
    .update(dataCheckString)
    .digest();

  const expectedHash = Buffer.from(receivedHash, "hex");

  if (
    expectedHash.length !== calculatedHash.length ||
    !timingSafeEqual(expectedHash, calculatedHash)
  ) {
    return null;
  }

  try {
    const user = JSON.parse(params.get("user") || "null");

    if (!user || !user.id) return null;

    return user;
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const token = process.env.BOT_TOKEN;

  if (!token) {
    return res.status(500).json({ ok: false, error: "Server configuration error" });
  }

  try {
    const initData = req.body?.initData;

    if (typeof initData !== "string" || !initData) {
      return res.status(400).json({ ok: false, error: "Missing initData" });
    }

    const user = verifyInitData(initData, token);

    if (!user) {
      return res.status(401).json({
        ok: false,
        error: "Authentication failed"
      });
    }

    return res.status(200).json({
      ok: true,
      user: {
        id: String(user.id),
        username: user.username || null,
        first_name: user.first_name || null
      }
    });
  } catch (error) {
    return res.status(500).json({
      ok: false,
      error: "Server error"
    });
  }
}

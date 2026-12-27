
import { createHmac, timingSafeEqual } from "node:crypto";

function verifyInitData(initData, botToken) {
  const params = new URLSearchParams(initData);
  const receivedHash = params.get("hash");

  if (!receivedHash || !/^[a-f0-9]{64}$/i.test(receivedHash)) return null;

  const authDate = Number(params.get("auth_date"));
  const now = Math.floor(Date.now() / 1000);

  if (!Number.isFinite(authDate) || authDate > now + 60 || now - authDate > 86400) {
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
    return user?.id ? user : null;
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const token = process.env.BOT_TOKEN;
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!token || !supabaseUrl || !serviceKey) {
    return res.status(500).json({
      ok: false,
      error: "Server configuration error"
    });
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

    const baseUrl = supabaseUrl.replace(/\/$/, "");
    const headers = {
      "apikey": serviceKey,
      "Authorization": `Bearer ${serviceKey}`,
      "Content-Type": "application/json"
    };

    const kidsgramId = String(user.id);
    const username = user.username || null;

    // Создаём нового игрока, не перезаписывая существующий баланс.
    const insertResponse = await fetch(
      `${baseUrl}/rest/v1/players`,
      {
        method: "POST",
        headers: {
          ...headers,
          "Prefer": "resolution=ignore-duplicates,return=minimal"
        },
        body: JSON.stringify({
          kidsgram_id: kidsgramId,
          username
        })
      }
    );

    if (!insertResponse.ok) {
      return res.status(500).json({
        ok: false,
        error: "Could not create player"
      });
    }

    // Обновляем имя пользователя, не затрагивая баланс.
    if (username) {
      const updateUrl = new URL(`${baseUrl}/rest/v1/players`);
      updateUrl.searchParams.set("kidsgram_id", `eq.${kidsgramId}`);

      const updateResponse = await fetch(updateUrl, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ username })
      });

      if (!updateResponse.ok) {
        return res.status(500).json({
          ok: false,
          error: "Could not update player"
        });
      }
    }

    // Получаем настоящий баланс из базы.
    const selectUrl = new URL(`${baseUrl}/rest/v1/players`);
    selectUrl.searchParams.set("kidsgram_id", `eq.${kidsgramId}`);
    selectUrl.searchParams.set("select", "kidsgram_id,username,balance");

    const playerResponse = await fetch(selectUrl, {
      method: "GET",
      headers
    });

    if (!playerResponse.ok) {
      return res.status(500).json({
        ok: false,
        error: "Could not load player"
      });
    }

    const players = await playerResponse.json();
    const player = players[0];

    if (!player) {
      return res.status(500).json({
        ok: false,
        error: "Player not found"
      });
    }

    return res.status(200).json({
      ok: true,
      user: {
        id: player.kidsgram_id,
        username: player.username,
        balance: Number(player.balance)
      }
    });

  } catch (error) {
    return res.status(500).json({
      ok: false,
      error: "Server error"
    });
  }
}

/* eslint-disable @typescript-eslint/no-require-imports */
// Listează grupurile în care a fost adăugat botul, ca să copiezi chat_id-ul în
// TELEGRAM_ADMIN_CHAT_ID. Pași: adaugă botul în grup (ideal ca administrator),
// scrie un mesaj în grup (sau folosește /start@botul), apoi rulează:
//   node --env-file=.env.local scripts/telegram-chats.js
const token = process.env.TELEGRAM_BOT_TOKEN;

(async () => {
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN lipsește din .env.local");
  console.log("configurat acum:", process.env.TELEGRAM_ADMIN_CHAT_ID || "(gol)");

  const me = await (await fetch(`https://api.telegram.org/bot${token}/getMe`)).json();
  if (me.ok) console.log("bot:", me.result.username);

  const response = await fetch(`https://api.telegram.org/bot${token}/getUpdates?limit=100&allowed_updates=%5B%22message%22%2C%22my_chat_member%22%2C%22channel_post%22%5D`);
  const data = await response.json();
  if (!data.ok) {
    console.log("getUpdates a eșuat:", JSON.stringify(data));
    if (data.error_code === 409) console.log("Există un webhook setat — șterge-l cu deleteWebhook ca să poți citi update-urile.");
    return;
  }

  const chats = new Map();
  for (const update of data.result || []) {
    const chat = update.message?.chat || update.my_chat_member?.chat || update.channel_post?.chat;
    if (chat) chats.set(chat.id, { id: chat.id, type: chat.type, title: chat.title || chat.username || chat.first_name });
  }

  if (chats.size === 0) {
    console.log("Nu am găsit niciun grup. Botul primește mesaje în grup doar dacă e administrator");
    console.log("sau dacă e menționat (@bot). Scrie un mesaj în grup (cu @bot) și rulează din nou.");
    return;
  }

  console.log("grupuri găsite:");
  for (const chat of chats.values()) console.log(`  ${chat.id}  | ${chat.type} | ${chat.title}`);
  console.log("\nPune-le pe toate în TELEGRAM_ADMIN_CHAT_ID, separate prin virgulă.");
})().catch((error) => console.error("ERR", error.message));

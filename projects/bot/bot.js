// Telegram-бот записи в стоматологию.
// Без зависимостей: Node.js 18+ (fetch), Telegram Bot API, long polling.
// Запуск: BOT_TOKEN=... ADMIN_CHAT_ID=... node bot.js

const TOKEN = process.env.BOT_TOKEN;
const ADMIN_CHAT_ID = process.env.ADMIN_CHAT_ID;
const API = `https://api.telegram.org/bot${TOKEN}`;

if (!TOKEN) {
  console.error("Нет BOT_TOKEN. Получите токен у @BotFather и запустите снова.");
  process.exit(1);
}

const services = [
  ["Консультация", "consult"],
  ["Лечение кариеса", "caries"],
  ["Гигиена", "hygiene"],
  ["Имплантация", "implant"],
  ["Брекеты", "braces"],
];

const serviceNames = Object.fromEntries(services.map(([name, key]) => [key, name]));
const sessions = new Map();

const t = {
  hello:
    "Здравствуйте! Это бот клиники «Дентал Хаус».\nПомогу записаться на приём за 5 шагов.",
  chooseService: "Выберите услугу:",
  chooseDate: "На какую дату?",
  chooseTime: "Выберите время:",
  askName: "Как вас зовут?",
  askPhone: "Телефон для связи? Например: +7 900 123-45-67",
  badPhone: "В номере не хватает цифр. Попробуйте ещё раз.",
  confirmed: "Готово! Заявка принята.",
  cancelled: "Запись отменена. Если нужно — начните заново: /start",
};

async function call(method, payload = {}) {
  const res = await fetch(`${API}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!data.ok) throw new Error(`${method}: ${data.description}`);
  return data.result;
}

const send = (chatId, text, keyboard) =>
  call("sendMessage", {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    reply_markup: keyboard ? { inline_keyboard: keyboard } : undefined,
  });

const edit = (chatId, messageId, text, keyboard) =>
  call("editMessageText", {
    chat_id: chatId,
    message_id: messageId,
    text,
    parse_mode: "HTML",
    reply_markup: keyboard ? { inline_keyboard: keyboard } : undefined,
  });

const answer = (id, text) => call("answerCallbackQuery", { callback_query_id: id, text });

function days() {
  const out = [];
  for (let i = 1; i <= 3; i++) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    out.push({
      label: d.toLocaleDateString("ru-RU", { day: "numeric", month: "long" }),
      value: d.toISOString().slice(0, 10),
    });
  }
  return out;
}

function session(chatId) {
  if (!sessions.has(chatId)) sessions.set(chatId, { step: "menu" });
  return sessions.get(chatId);
}

function reset(chatId) {
  sessions.set(chatId, { step: "menu" });
}

function bookingId() {
  return "DH-" + Math.floor(1000 + Math.random() * 9000);
}

async function notifyAdmin(s) {
  if (!ADMIN_CHAT_ID) return;
  const text =
    `🦷 <b>Новая заявка ${s.id}</b>\n\n` +
    `Услуга: ${s.service}\n` +
    `Дата: ${s.dateLabel}\n` +
    `Время: ${s.time}\n` +
    `Имя: ${s.name}\n` +
    `Телефон: ${s.phone}\n` +
    `Чат: ${s.chatId}`;
  await send(ADMIN_CHAT_ID, text);
}

async function start(chatId) {
  reset(chatId);
  await send(chatId, t.hello);
  await send(chatId, t.chooseService, [
    services.slice(0, 3).map(([name, key]) => ({ text: name, callback_data: `svc:${key}` })),
    services.slice(3).map(([name, key]) => ({ text: name, callback_data: `svc:${key}` })),
    [{ text: "Цены", callback_data: "prices" }, { text: "Адрес", callback_data: "address" }],
  ]);
}

async function handleCallback(q) {
  const chatId = q.message.chat.id;
  const msgId = q.message.message_id;
  const data = q.data;
  const s = session(chatId);

  await answer(q.id);

  if (data === "prices") {
    await send(
      chatId,
      "<b>Цены</b>\n• Консультация — 0 ₽\n• Лечение кариеса — 4 500 ₽\n• Гигиена — 3 900 ₽\n• Имплантация — от 35 000 ₽\n• Брекеты — от 120 000 ₽"
    );
    return;
  }
  if (data === "address") {
    await send(chatId, "Казань, ул. Профсоюзная, 12.\nПн–Пт 09:00–20:00, Сб 10:00–16:00.");
    return;
  }
  if (data === "cancel") {
    reset(chatId);
    await edit(chatId, msgId, t.cancelled);
    return;
  }

  if (data.startsWith("svc:")) {
    s.service = serviceNames[data.slice(4)] || "Не указана";
    s.step = "date";
    const list = days();
    await edit(chatId, msgId, `${t.chooseDate}`, [
      list.map((d) => ({ text: d.label, callback_data: `date:${d.value}:${d.label}` })),
      [{ text: "Отмена", callback_data: "cancel" }],
    ]);
    return;
  }

  if (data.startsWith("date:")) {
    const [, value, label] = data.split(":");
    s.date = value;
    s.dateLabel = label;
    s.step = "time";
    await edit(chatId, msgId, `${t.chooseTime}`, [
      ["10:00", "12:30", "15:00", "18:00"].map((time) => ({
        text: time,
        callback_data: `time:${time}`,
      })),
      [{ text: "Отмена", callback_data: "cancel" }],
    ]);
    return;
  }

  if (data.startsWith("time:")) {
    s.time = data.slice(5);
    s.step = "name";
    await edit(chatId, msgId, `Дата: ${s.dateLabel}, время: ${s.time}.\n${t.askName}`);
    return;
  }

  if (data === "confirm") {
    s.id = bookingId();
    s.step = "done";
    const receipt =
      `✅ <b>Заявка ${s.id}</b>\n\n` +
      `Услуга: ${s.service}\nДата: ${s.dateLabel}\nВремя: ${s.time}\n` +
      `Имя: ${s.name}\nТелефон: ${s.phone}\n\n` +
      `Администратор свяжется с вами в течение 15 минут в рабочее время.`;
    await edit(chatId, msgId, receipt);
    await notifyAdmin({ ...s, chatId });
    return;
  }
}

async function handleMessage(msg) {
  const chatId = msg.chat.id;
  const text = (msg.text || "").trim();
  const s = session(chatId);

  if (text === "/start") return start(chatId);
  if (text === "/cancel") {
    reset(chatId);
    return send(chatId, t.cancelled);
  }

  if (s.step === "name") {
    if (text.length < 2) return send(chatId, "Имя слишком короткое. Напишите ещё раз.");
    s.name = text.slice(0, 80);
    s.step = "phone";
    return send(chatId, t.askPhone);
  }

  if (s.step === "phone") {
    const digits = text.replace(/\D/g, "");
    if (digits.length < 10) return send(chatId, t.badPhone);
    s.phone = text.slice(0, 30);
    s.step = "confirm";
    return send(
      chatId,
      `Проверьте заявку:\n\nУслуга: ${s.service}\nДата: ${s.dateLabel}\nВремя: ${s.time}\nИмя: ${s.name}\nТелефон: ${s.phone}`,
      [
        [{ text: "Подтвердить", callback_data: "confirm" }],
        [{ text: "Отмена", callback_data: "cancel" }],
      ]
    );
  }

  if (s.step === "done") {
    return send(chatId, "Заявка уже принята. Чтобы создать новую, отправьте /start");
  }

  return send(chatId, "Нажмите /start, чтобы начать запись.");
}

async function poll() {
  let offset = 0;
  console.log("Бот запущен. Ожидаю сообщения…");
  for (;;) {
    try {
      const updates = await call("getUpdates", { offset, timeout: 30 });
      for (const u of updates) {
        offset = u.update_id + 1;
        if (u.callback_query) await handleCallback(u.callback_query);
        else if (u.message) await handleMessage(u.message);
      }
    } catch (e) {
      console.error("poll error:", e.message);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}

poll();

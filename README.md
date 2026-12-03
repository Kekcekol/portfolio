# Kekcek Studio — портфолио

Живая версия: https://kekcekol.github.io/portfolio/

Пять демо-проектов и два хакатон-проекта. Не выдуманные кейсы: всё открывается, код в репозитории.

| Проект | Что показывает | Стек | Ссылка |
|---|---|---|---|
| Лендинг стоматологии | коммерческая страница, форма, schema.org | HTML/CSS/JS | [/projects/dental/](https://kekcekol.github.io/portfolio/projects/dental/) |
| Лендинг автосервиса | другой сегмент, тёмная тема, запись на ремонт | HTML/CSS/JS | [/projects/auto/](https://kekcekol.github.io/portfolio/projects/auto/) |
| Telegram-бот записи | сценарий, валидация, карточка заявки, исходник бота | Node.js, Bot API | [/projects/bot/](https://kekcekol.github.io/portfolio/projects/bot/) |
| Парсер + дашборд | 147 товаров, фильтры, сортировка, CSV | Node.js, fetch | [/projects/parser/](https://kekcekol.github.io/portfolio/projects/parser/) |
| SEO-аудит | оценки, 12 находок P0/P1/P2, план на 30 дней | HTML, методика | [/projects/audit/](https://kekcekol.github.io/portfolio/projects/audit/) |
| SolDiligence | AI-агент due diligence для токенов Solana: CoinGecko, onchain-авторитеты, risk score, Markdown-мемо с источниками | Node.js, CoinGecko API, Solana RPC | [/hackathons/longtail-soldiligence/demo/](https://kekcekol.github.io/portfolio/hackathons/longtail-soldiligence/demo/) |
| Solana Breadth | дашборд широты и ротации 20 токенов Solana: breadth, медиана, дисперсия, бакеты, onchain-пульс | Node.js, CoinGecko API, Solana RPC | [/hackathons/longtail-solana-breadth/demo/](https://kekcekol.github.io/portfolio/hackathons/longtail-solana-breadth/demo/) |

## Hackathon builds

Два проекта Superteam Earn × CoinGecko «Long Tail», собраны в окно хакатона, Node 18+, zero dependencies, только чтение публичных данных.

| Проект | Демо | Репозиторий |
|---|---|---|
| SolDiligence | [demo](https://kekcekol.github.io/portfolio/hackathons/longtail-soldiligence/demo/) | [hackathons/longtail-soldiligence](https://github.com/Kekcekol/portfolio/tree/main/hackathons/longtail-soldiligence) |
| Solana Breadth | [demo](https://kekcekol.github.io/portfolio/hackathons/longtail-solana-breadth/demo/) | [hackathons/longtail-solana-breadth](https://github.com/Kekcekol/portfolio/tree/main/hackathons/longtail-solana-breadth) |

## Структура

```
portfolio/
  index.html                 # хаб
  assets/                    # стили, favicon, скриншоты
  projects/
    dental/index.html
    auto/index.html
    bot/index.html + bot.js + README.md
    parser/index.html + parser.mjs + data.json + README.md
    audit/index.html
  hackathons/
    longtail-soldiligence/   # агент due diligence: agent/, demo/, public/, test/, cli.mjs, server.mjs
    longtail-solana-breadth/ # дашборд широты: agent/, demo/, public/, out/, test/, cli.mjs, server.mjs
```

## Локальный запуск

Из корня репозитория:

```bash
node serve.mjs 4173
```

Затем открыть `http://127.0.0.1:4173/`.

## Проверки

- `web-gate`: главная, страница TokenPocket, demo-страницы SolDiligence и Solana Breadth — PAGE OK, errors 0.
- Тесты: SolDiligence 7/7, Solana Breadth 2/2 (`node --test`).
- `node --check` для `bot.js` и `parser.mjs`.
- Скриншоты 1280×800 и 390×844.

## Что это не

Это не клиентские проекты и не «кейсы с результатами». Это демонстрация того, как я собираю, проверяю и сдаю работу.

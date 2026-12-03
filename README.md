# Kekcek Studio — портфолио

Живая версия: https://kekcek1.github.io/agent-go/portfolio/

Пять демо-проектов. Не выдуманные кейсы: всё открывается, код в репозитории.

| Проект | Что показывает | Стек | Ссылка |
|---|---|---|---|
| Лендинг стоматологии | коммерческая страница, форма, schema.org | HTML/CSS/JS | [/projects/dental/](https://kekcek1.github.io/agent-go/portfolio/projects/dental/) |
| Лендинг автосервиса | другой сегмент, тёмная тема, запись на ремонт | HTML/CSS/JS | [/projects/auto/](https://kekcek1.github.io/agent-go/portfolio/projects/auto/) |
| Telegram-бот записи | сценарий, валидация, карточка заявки, исходник бота | Node.js, Bot API | [/projects/bot/](https://kekcek1.github.io/agent-go/portfolio/projects/bot/) |
| Парсер + дашборд | 147 товаров, фильтры, сортировка, CSV | Node.js, fetch | [/projects/parser/](https://kekcek1.github.io/agent-go/portfolio/projects/parser/) |
| SEO-аудит | оценки, 12 находок P0/P1/P2, план на 30 дней | HTML, методика | [/projects/audit/](https://kekcek1.github.io/agent-go/portfolio/projects/audit/) |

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
```

## Локальный запуск

Из корня репозитория:

```bash
node serve.mjs 4174
```

Затем открыть `http://127.0.0.1:4174/portfolio/`.

## Проверки

- `web-gate`: все страницы — PAGE OK, errors 0.
- `node --check` для `bot.js` и `parser.mjs`.
- Скриншоты 1280×800 и 390×844.

## Что это не

Это не клиентские проекты и не «кейсы с результатами». Это демонстрация того, как я собираю, проверяю и сдаю работу.

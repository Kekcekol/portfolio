// Парсер демо-каталога webscraper.io → data.json
// Без зависимостей: Node.js 18+ (fetch).
// Запуск: node parser.mjs

import { writeFile } from "node:fs/promises";

const BASE = "https://webscraper.io";
const CATEGORIES = [
  ["laptops", `${BASE}/test-sites/e-commerce/allinone/computers/laptops`],
  ["phones", `${BASE}/test-sites/e-commerce/allinone/phones/touch`],
  ["tablets", `${BASE}/test-sites/e-commerce/allinone/computers/tablets`],
];

const decode = (s) =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

function parseCards(html, category) {
  const cards = html.split('<div class="card thumbnail"').slice(1);
  const items = [];

  for (const card of cards) {
    const title =
      card.match(/class="title"[^>]*title="([^"]+)"/)?.[1] ||
      card.match(/class="title"[^>]*>([\s\S]*?)<\/a>/)?.[1];
    const price = card.match(/itemprop="price">\$?([\d.,]+)</)?.[1];
    const reviews = card.match(/itemprop="reviewCount">(\d+)</)?.[1] || "0";
    const rating = card.match(/data-rating="(\d)"/)?.[1] || "0";
    const href = card.match(/<a href="([^"]+)"[^>]*class="title"/)?.[1];
    const description = card.match(/itemprop="description">([\s\S]*?)<\/p>/)?.[1];

    if (!title || !price) continue;

    items.push({
      id: `${category}-${items.length + 1}`,
      category,
      name: decode(title),
      price: Number(price.replace(",", ".")),
      rating: Number(rating),
      reviews: Number(reviews),
      description: description ? decode(description).slice(0, 160) : "",
      url: href ? BASE + href : BASE,
    });
  }
  return items;
}

async function main() {
  const all = [];
  for (const [category, url] of CATEGORIES) {
    const res = await fetch(url, {
      headers: { "user-agent": "Mozilla/5.0 (portfolio demo parser)" },
    });
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    const html = await res.text();
    const items = parseCards(html, category);
    console.log(`${category}: ${items.length}`);
    all.push(...items);
  }

  const data = {
    source: "https://webscraper.io/test-sites/e-commerce/allinone",
    generatedAt: new Date().toISOString(),
    count: all.length,
    items: all,
  };

  await writeFile("data.json", JSON.stringify(data, null, 2), "utf8");
  console.log(`saved data.json: ${all.length} items`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

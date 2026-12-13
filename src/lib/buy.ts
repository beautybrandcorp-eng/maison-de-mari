import { sum, usdText, type CartItem } from "./cart";

/**
 * Что можно положить в корзину у аромата: распив 5/10 ml (сум), полный флакон под заказ ($) или «цена по запросу».
 * Одна функция для окна аромата, витрины и страницы нового аромата из админки.
 */
export type BuyOption = {
  /** подпись в корзине — ключ позиции вместе со slug */
  label: string;
  /** короткая подпись для кнопок-таблеток: «5 ml», «Флакон 100 ml» */
  short: string;
  /** подпись над ценой: «Распив · 5 ml», «Флакон · 100 ml» */
  title: string;
  /** цена за qty штук */
  price: (qty?: number) => string;
  item: Omit<CartItem, "qty">;
};

type Buyable = {
  slug: string;
  price: number;
  variants?: { label: string; price: number }[];
  usd?: { label: string; usd: number }[];
  bottle?: string;
  ask?: boolean;
};

/** «100 ml — 550 $» → { vol: "100 ml", usd: 550 }; «Флакон — 250 $» → { vol: "", usd: 250 } */
function parseBottle(s?: string) {
  const m = s?.match(/^(.+?)\s*—\s*(\d[\d\s]*)\s*\$\s*$/);
  if (!m) return null;
  const vol = /флакон/i.test(m[1]) ? "" : m[1].trim();
  return { vol, usd: Number(m[2].replace(/\s/g, "")) };
}

const bottleOption = (slug: string, vol: string, usd: number, extra: Partial<CartItem>): BuyOption => ({
  label: vol ? `флакон ${vol}` : "флакон",
  short: vol ? `Флакон ${vol}` : "Флакон",
  title: vol ? `Флакон · ${vol}` : "Полный флакон",
  price: (q = 1) => usdText(usd * q),
  item: { slug, label: vol ? `флакон ${vol}` : "флакон", price: 0, usd, ...extra },
});

export function buyOptions(a: Buyable, extra: Partial<Pick<CartItem, "name" | "img">> = {}, fallbackDecant = true): BuyOption[] {
  const out: BuyOption[] = [];
  if (a.usd?.length) {
    for (const u of a.usd) out.push(bottleOption(a.slug, u.label, u.usd, extra));
    return out;
  }
  const decants = a.ask ? [] : (a.variants ?? (fallbackDecant && a.price ? [{ label: "10 ml", price: a.price }] : []));
  for (const x of decants)
    out.push({
      label: x.label,
      short: x.label,
      title: `Распив · ${x.label}`,
      price: (q = 1) => sum(x.price * q),
      item: { slug: a.slug, label: x.label, price: x.price, ...extra },
    });
  const b = parseBottle(a.bottle);
  if (b) out.push(bottleOption(a.slug, b.vol, b.usd, extra));
  if (!out.length)
    out.push({
      label: "по запросу",
      short: "По запросу",
      title: "Распив или флакон",
      price: () => "цена по запросу",
      item: { slug: a.slug, label: "по запросу", price: 0, ask: true, ...extra },
    });
  return out;
}

/** флакон, который уже стал вариантом покупки, отдельной строкой «Полный флакон — …» не показываем */
export const bottleIsOption = (a: Buyable) => !a.usd?.length && !!parseBottle(a.bottle);

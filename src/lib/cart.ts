"use client";

import { useSyncExternalStore } from "react";

/** Корзина распива: позиция = аромат + объём + количество. Хранится в localStorage этого браузера. */
/** name и img — у новых ароматов из админки (их нет в коде сайта) */
/** usd — полный флакон под заказ: цена за штуку в долларах (price тогда 0); ask — цена по запросу (price 0) */
export type CartItem = { slug: string; label: string; price: number; qty: number; name?: string; img?: string; usd?: number; ask?: boolean };

const KEY = "mdm-cart";
const MAX = 9; // больше 9 одинаковых распивов — уже разговор с менеджером
const EMPTY: CartItem[] = [];
let items: CartItem[] = EMPTY;
let loaded = false;
const subs = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = window.localStorage.getItem(KEY);
    // старые корзины были без количества — считаем по одному
    if (raw) items = (JSON.parse(raw) as Partial<CartItem>[]).map((i) => ({ ...(i as CartItem), qty: Math.max(1, Math.min(MAX, i.qty ?? 1)) }));
  } catch {
    items = EMPTY;
  }
}

function emit(next: CartItem[]) {
  items = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* приватный режим — корзина живёт до перезагрузки */
  }
  subs.forEach((f) => f());
}

const same = (i: CartItem, slug: string, label: string) => i.slug === slug && i.label === label;

export const cart = {
  has: (slug: string, label: string) => (load(), items.some((i) => same(i, slug, label))),
  /** положить (или добавить к уже лежащему) */
  add(item: Omit<CartItem, "qty">, qty = 1) {
    load();
    const cur = items.find((i) => same(i, item.slug, item.label));
    emit(cur ? items.map((i) => (i === cur ? { ...i, qty: Math.min(MAX, i.qty + qty) } : i)) : [...items, { ...item, qty: Math.min(MAX, qty) }]);
  },
  /** кнопка «в корзину / убрать» в витрине */
  toggle(item: Omit<CartItem, "qty">) {
    load();
    if (cart.has(item.slug, item.label)) cart.remove(item.slug, item.label);
    else cart.add(item);
  },
  setQty(slug: string, label: string, qty: number) {
    load();
    emit(items.map((i) => (same(i, slug, label) ? { ...i, qty: Math.max(1, Math.min(MAX, qty)) } : i)));
  },
  remove(slug: string, label: string) {
    load();
    emit(items.filter((i) => !same(i, slug, label)));
  },
  clear() {
    emit(EMPTY);
  },
  max: MAX,
};

export function useCart() {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => {
      load();
      return items;
    },
    () => EMPTY,
  );
}

/** сколько флакончиков всего (с учётом количества) */
export const countOf = (list: CartItem[]) => list.reduce((s, i) => s + i.qty, 0);
export const totalOf = (list: CartItem[]) => list.reduce((s, i) => s + i.price * i.qty, 0);

export const sum = (n: number) => n.toLocaleString("ru-RU").replace(/ /g, " ") + " сум";
export const usdText = (n: number) => n.toLocaleString("ru-RU").replace(/ /g, " ") + " $";

/** флаконы под заказ в корзине хранятся с подписью «флакон 100 ml», распив — «5 ml» */
export const isBottle = (i: Pick<CartItem, "label">) => i.label.startsWith("флакон");
/** что это за позиция: «Распив · 5 ml», «Флакон · 100 ml», «Распив или флакон» */
export const kindOf = (i: Pick<CartItem, "label" | "ask">) =>
  i.ask ? "Распив или флакон" : isBottle(i) ? `Флакон${i.label.slice(6) ? ` · ${i.label.slice(7)}` : ""}` : `Распив · ${i.label}`;
/** сумма строки: в сумах, в долларах или «по запросу» */
export const lineMoney = (i: CartItem) => (i.ask ? "цена по запросу" : i.usd ? usdText(i.usd * i.qty) : sum(i.price * i.qty));
export const usdTotalOf = (list: CartItem[]) => list.reduce((s, i) => s + (i.usd ?? 0) * i.qty, 0);
/** итог корзины: «1 200 000 сум + 440 $», «+ цена по запросу» */
export function totalText(list: CartItem[]) {
  const parts = [totalOf(list) ? sum(totalOf(list)) : "", usdTotalOf(list) ? usdText(usdTotalOf(list)) : ""].filter(Boolean);
  if (list.some((i) => i.ask)) parts.push(parts.length ? "по запросу" : "цена по запросу");
  return parts.join(" + ") || sum(0);
}

/* --- панель корзины: открыта или нет (одна на весь сайт) --- */
let open = false;
const openSubs = new Set<() => void>();
export const cartPanel = {
  open() {
    open = true;
    openSubs.forEach((f) => f());
  },
  close() {
    open = false;
    openSubs.forEach((f) => f());
  },
};
export function useCartOpen() {
  return useSyncExternalStore(
    (f) => {
      openSubs.add(f);
      return () => openSubs.delete(f);
    },
    () => open,
    () => false,
  );
}

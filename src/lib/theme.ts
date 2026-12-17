"use client";

/**
 * Тема сайта: атрибут data-theme на <html> (кнопки смены темы на сайте сейчас нет — всегда светлая).
 * Цвета — токены в globals.css; WebGL-части (бумага, подиум) подписываются через onTheme.
 */
export type Theme = "light" | "dark";

export const getTheme = (): Theme => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");

/** подписка на смену темы; возвращает отписку */
export function onTheme(cb: () => void) {
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => mo.disconnect();
}

/** цвет токена из CSS (например --color-paper) */
export function cssColor(name: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

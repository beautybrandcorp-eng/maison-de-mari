/**
 * Куда писать, чтобы заказать: два менеджера в Telegram. Первый — основной (в кнопках «спросить», где ссылка одна).
 * Меняются здесь — и везде на сайте сразу: корзина, «Как заказать», вопросы и ответы, подвал, кнопки «спросить».
 */
export const MANAGERS = ["beautybranduzz", "Beautybrandcosmetics"] as const;
export type Manager = (typeof MANAGERS)[number];

/** ссылка на чат; с text — Telegram подставит готовое сообщение */
export const tgLink = (user: string, text?: string) => `https://t.me/${user}${text ? `?text=${encodeURIComponent(text)}` : ""}`;

/** одна ссылка «спросить / заказать» — основной менеджер */
export const ORDER_TG = tgLink(MANAGERS[0]);

/** «@beautybranduzz или @Beautybrandcosmetics» — для текстов */
export const MANAGERS_TEXT = MANAGERS.map((m) => `@${m}`).join(" или ");

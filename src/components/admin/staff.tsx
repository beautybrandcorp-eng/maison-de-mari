"use client";

import { createContext, useContext } from "react";

/**
 * Сотрудницы — те же, что в админке BeautyBrand (база Supabase общая): свой логин (почта) и пароль у каждой.
 * Имя попадает в базу само (триггеры в supabase/mdm.sql) — подделать его из браузера нельзя.
 * Чтобы добавить сотрудницу: строка здесь + аккаунт в Supabase + запись в таблице admins (см. supabase/mdm.sql).
 */
export type Staff = { name: string; login: string; role: string; color: string };

export const STAFF: Staff[] = [
  { name: "Малика", login: "malika@beautybrand.uz", role: "Администратор", color: "#c9a468" },
  { name: "Дилноза", login: "dilnoza@beautybrand.uz", role: "Менеджер заказов", color: "#c9828f" },
  { name: "Севара", login: "sevara@beautybrand.uz", role: "Контент и ароматы", color: "#8fb8c9" },
];

export const staffByName = (name?: string | null) => STAFF.find((s) => s.name === name);

/** Кто сейчас работает в админке */
export const MeContext = createContext<string>("");
export const useMe = () => useContext(MeContext);

export function Avatar({ name, size = 20 }: { name: string; size?: number }) {
  const s = staffByName(name);
  return (
    <span
      aria-hidden
      className="grid shrink-0 place-items-center rounded-full font-bold text-[#1b120f]"
      style={{ width: size, height: size, fontSize: size * 0.48, background: s?.color ?? "var(--a-muted)" }}
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

/** Маленький значок «кто сделал»: кружок с буквой + имя (+ что сделала) */
export function StaffBadge({ name, action, title }: { name?: string | null; action?: string; title?: string }) {
  if (!name) return null;
  return (
    <span
      title={title ?? (action ? `${action}: ${name}` : name)}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--a-line)] bg-[var(--a-raised)]/60 py-0.5 pl-0.5 pr-2 text-[0.7rem] font-medium text-[var(--a-text)]"
    >
      <Avatar name={name} size={16} />
      {action ? <span className="text-[var(--a-muted)]">{action}</span> : null}
      {name}
    </span>
  );
}

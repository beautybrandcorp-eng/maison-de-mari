"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { aromas } from "@/data/aromas";
import { photoSrc } from "@/data/photos";
import { type Api, type AromaRowEx } from "./data";
import { StaffBadge } from "./staff";

/** сколько дней удалённый аромат лежит в архиве (в базе его потом убирает ночная очистка mdm_purge_archive) */
export const KEEP_DAYS = 30;
const DAY = 86400_000;

type Entry = { row: AromaRowEx; brand: string; name: string; image: string; deletedAt: number; left: number };

const days = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? "день" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "дня" : "дней");
const date = (t: number) => new Date(t).toLocaleString("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

/** то, что в архиве сейчас: удалено не раньше 30 дней назад и ещё не удалено навсегда */
export function archiveEntries(rows: AromaRowEx[], now = Date.now()): Entry[] {
  const code = new Map(aromas.map((a) => [a.slug, a]));
  return rows
    .filter((r) => r.deleted_at && !r.gone)
    .map((r) => {
      const a = code.get(r.slug);
      const deletedAt = +new Date(r.deleted_at!);
      return {
        row: r,
        brand: r.brand ?? a?.brand ?? "",
        name: r.name ?? a?.name ?? r.slug,
        image: r.extra ? (r.image ?? "") : photoSrc(r.slug),
        deletedAt,
        left: Math.max(0, Math.ceil((deletedAt + KEEP_DAYS * DAY - now) / DAY)),
      };
    })
    .filter((e) => e.left > 0)
    .sort((x, y) => y.deletedAt - x.deletedAt);
}

/**
 * Архив ароматов: удалённые кнопкой «Удалить» — 30 дней, потом навсегда.
 * «Вернуть» — снова на сайте, «Вернуть скрытым» — в списке ароматов, но на сайте не виден, «Удалить навсегда» — сразу.
 */
export function AromasArchive({ api, rows, onChange, onBack }: { api: Api; rows: AromaRowEx[]; onChange: () => void; onBack: () => void }) {
  const list = useMemo(() => archiveEntries(rows), [rows]);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const reduce = useReducedMotion();

  const act = async (e: Entry, kind: "back" | "hidden" | "forever") => {
    const title = `«${e.brand} ${e.name}»`;
    if (kind === "forever" && !confirm(`Удалить ${title} навсегда?\n\nВернуть его будет уже нельзя.`)) return;
    setBusy(e.row.slug);
    setNote(null);
    try {
      if (kind === "forever") {
        // добавленный через админку — стираем строку целиком; аромат из кода сайта помечаем: больше не показывать никогда
        if (e.row.extra) await api.deleteAroma(e.row.slug);
        else await api.saveAroma({ slug: e.row.slug, extra: false, gone: true });
      } else {
        await api.saveAroma({ slug: e.row.slug, extra: e.row.extra, deleted_at: null, published: kind === "back" });
      }
      setNote({
        text:
          kind === "back"
            ? `${title} снова на сайте.`
            : kind === "hidden"
              ? `${title} вернулся в «Ароматы» скрытым — на сайте его нет, показать можно кнопкой «Показать».`
              : `${title} удалён навсегда.`,
      });
      onChange();
    } catch {
      setNote({ text: "Изменение не сохранилось. Проверьте интернет и попробуйте ещё раз.", bad: true });
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <button type="button" onClick={onBack} className="a-btn a-btn-quiet -ml-3 mb-2">
            ← К ароматам
          </button>
          <h1 className="font-display text-3xl font-medium sm:text-4xl">Архив</h1>
        </div>
      </div>
      <p className="a-panel mb-5 px-4 py-3 text-sm text-[var(--a-muted)]">
        Удалённые ароматы лежат здесь {KEEP_DAYS} дней, потом удаляются навсегда. «Вернуть» — аромат снова на сайте. «Вернуть скрытым» — он появится в разделе «Ароматы», но
        на сайте его не будет, пока не нажмёте «Показать».
      </p>
      {note ? (
        <p className={`a-panel mb-4 px-4 py-3 text-sm ${note.bad ? "border-[var(--a-rose)]/40 text-[var(--a-rose)]" : "text-[var(--a-text)]"}`} role={note.bad ? "alert" : "status"}>
          {note.text}
        </p>
      ) : null}

      {list.length ? (
        <ul className="a-panel divide-y divide-[var(--a-line)] overflow-hidden">
          <AnimatePresence initial={false}>
            {list.map((e) => (
              <motion.li
                key={e.row.slug}
                layout={!reduce}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }}
                transition={{ duration: 0.25 }}
                className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4 sm:px-5"
              >
                <div className="flex min-w-0 flex-1 basis-64 items-center gap-3">
                  {e.image ? (
                    // eslint-disable-next-line @next/next/no-img-element -- маленькое превью
                    <img src={e.image} alt="" loading="lazy" className="size-12 shrink-0 rounded-lg bg-white object-contain p-0.5 opacity-60 grayscale" />
                  ) : (
                    <span className="size-12 shrink-0 rounded-lg bg-[var(--a-raised)]" />
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-xs text-[var(--a-muted)]">{e.brand}</p>
                    <p className="truncate font-medium">{e.name}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-[var(--a-muted)]">
                      Удалён {date(e.deletedAt)}
                      <StaffBadge name={e.row.deleted_by} action="удалила" />
                    </p>
                  </div>
                </div>
                <div className="w-full sm:w-40">
                  <p className="a-num text-xs text-[var(--a-muted)]">
                    навсегда через <span className="font-semibold text-[var(--a-text)]">{e.left}</span> {days(e.left)}
                  </p>
                  {/* сколько ещё пролежит в архиве */}
                  <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-[var(--a-line)]">
                    <span className="block h-full rounded-full bg-[var(--a-gold)]" style={{ width: `${(e.left / KEEP_DAYS) * 100}%` }} />
                  </span>
                </div>
                <div className="flex w-full flex-wrap gap-2 sm:w-auto">
                  <button type="button" className="a-btn a-btn-gold flex-1 sm:flex-none" onClick={() => void act(e, "back")} disabled={busy === e.row.slug}>
                    Вернуть
                  </button>
                  <button type="button" className="a-btn a-btn-line flex-1 sm:flex-none" onClick={() => void act(e, "hidden")} disabled={busy === e.row.slug}>
                    Вернуть скрытым
                  </button>
                  <button type="button" className="a-btn a-btn-quiet w-full hover:!text-[var(--a-rose)] sm:w-auto" onClick={() => void act(e, "forever")} disabled={busy === e.row.slug}>
                    Удалить навсегда
                  </button>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      ) : (
        <p className="a-panel px-5 py-10 text-center text-sm text-[var(--a-muted)]">
          Архив пуст. Ароматы, удалённые кнопкой «Удалить», лежат здесь {KEEP_DAYS} дней — их можно вернуть на сайт.
        </p>
      )}
    </>
  );
}

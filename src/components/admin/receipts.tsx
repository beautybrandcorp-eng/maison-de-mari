"use client";

import { QRCodeSVG } from "qrcode.react";
import { useEffect, useMemo, useRef, useState } from "react";
import { sum, type Order, type OrderPatch } from "./data";
import { StaffBadge } from "./staff";

const when = (iso: string) =>
  new Date(iso).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });

const AFTER = {
  exchange: { label: "Обмен", color: "var(--a-blue)" },
  refund: { label: "Возврат", color: "var(--a-rose)" },
} as const;

type Filter = "all" | "exchange" | "refund" | "none";

/** Из поиска или QR: номер чека MDM-251211-4821 (в QR лежит он сам); иначе — поиск по тексту */
function parseQuery(q: string) {
  const code = q.toUpperCase().match(/MDM-\d{6}-\d{3,5}/)?.[0];
  return { code, text: code ? "" : q.trim().toLowerCase().replace(/\s+/g, "") };
}

/**
 * Раздел «Чеки» — как в админке BeautyBrand: все заказы с номером, поиск по номеру и телефону,
 * сканер QR камерой (QR на распечатанном чеке — это его номер), бумажный чек, обмен и возврат с подписью сотрудницы.
 */
export function Receipts({ orders, onPatch, demo }: { orders: Order[]; onPatch: (id: number, patch: OrderPatch) => void; demo: boolean }) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sel, setSel] = useState<number | null>(null);
  const [scan, setScan] = useState(false);

  const withCode = useMemo(() => orders.filter((o) => o.code), [orders]);
  const { code, text } = parseQuery(q);
  const codeOrder = code ? withCode.find((o) => o.code?.toUpperCase() === code) : undefined;

  const list = useMemo(
    () =>
      withCode.filter((o) => {
        if (filter === "none" ? o.after_sale : filter !== "all" && o.after_sale !== filter) return false;
        if (code) return o.code?.toUpperCase() === code;
        if (!text) return true;
        return `${o.code} ${o.phone} ${o.name}`.toLowerCase().replace(/\s+/g, "").includes(text);
      }),
    [withCode, filter, text, code],
  );

  const current = codeOrder ?? (sel != null ? withCode.find((o) => o.id === sel) : undefined) ?? (text && list.length === 1 ? list[0] : undefined);

  const stats = {
    count: withCode.length,
    total: withCode.reduce((s, o) => s + (o.status === "cancelled" ? 0 : o.total), 0),
    exchange: withCode.filter((o) => o.after_sale === "exchange").length,
    refund: withCode.filter((o) => o.after_sale === "refund").length,
  };

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-3xl font-medium sm:text-4xl">Чеки</h1>
        <button type="button" className="a-btn a-btn-gold" onClick={() => setScan(true)}>
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10" />
          </svg>
          Сканировать QR
        </button>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Чеков", String(stats.count)],
          ["На сумму", sum(stats.total)],
          ["Обменов", String(stats.exchange)],
          ["Возвратов", String(stats.refund)],
        ].map(([l, v]) => (
          <div key={l} className="a-panel px-5 py-4">
            <p className="text-xs text-[var(--a-muted)]">{l}</p>
            <p className="a-num font-display mt-1 text-2xl">{v}</p>
          </div>
        ))}
      </div>

      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          className="a-input sm:max-w-md"
          type="search"
          placeholder="Номер чека, телефон или имя"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setSel(null);
          }}
          aria-label="Найти чек"
        />
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Обращения">
          {(
            [
              ["all", "Все"],
              ["exchange", "Обмены"],
              ["refund", "Возвраты"],
              ["none", "Без обращений"],
            ] as [Filter, string][]
          ).map(([f, l]) => (
            <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className="a-tab rounded-full border border-[var(--a-line)] px-3 py-1.5 text-sm text-[var(--a-muted)] hover:text-[var(--a-text)]">
              {l}
            </button>
          ))}
        </div>
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="a-panel overflow-x-auto">
          <table className="w-full min-w-[44rem] text-left text-sm">
            <thead className="text-xs text-[var(--a-muted)]">
              <tr className="border-b border-[var(--a-line)]">
                <th className="px-4 py-3 font-medium">Чек</th>
                <th className="px-4 py-3 font-medium">Покупатель</th>
                <th className="px-4 py-3 font-medium">Доставка</th>
                <th className="px-4 py-3 text-right font-medium">Сумма</th>
                <th className="px-4 py-3 font-medium">Обращение</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--a-line)]">
              {list.map((o) => {
                const active = current?.id === o.id;
                return (
                  <tr key={o.id} onClick={() => setSel(o.id)} className={`cursor-pointer hover:bg-[var(--a-raised)]/40 ${active ? "bg-[var(--a-raised)]/70" : ""}`}>
                    <td className="px-4 py-2.5">
                      <button type="button" className={`whitespace-nowrap font-mono text-[0.82rem] ${active ? "text-[var(--a-gold)]" : ""}`}>
                        {o.code}
                      </button>
                      <span className="block whitespace-nowrap text-xs text-[var(--a-muted)]">{when(o.created_at)}</span>
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="block whitespace-nowrap">{o.name}</span>
                      <span className="a-num block whitespace-nowrap text-xs text-[var(--a-muted)]">{o.phone}</span>
                    </td>
                    <td className="max-w-[12rem] truncate px-4 py-2.5 text-[var(--a-muted)]">{o.address || "—"}</td>
                    <td className="a-num whitespace-nowrap px-4 py-2.5 text-right">{sum(o.total)}</td>
                    <td className="px-4 py-2.5">
                      {o.after_sale ? (
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="a-chip" style={{ color: AFTER[o.after_sale].color, background: "color-mix(in srgb, currentColor 13%, transparent)" }}>
                            {AFTER[o.after_sale].label}
                          </span>
                          <StaffBadge name={o.after_sale_by} />
                        </span>
                      ) : (
                        <span className="text-xs text-[var(--a-muted)]">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {list.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-[var(--a-muted)]">
              {withCode.length ? "Ничего не нашлось." : "Чеков пока нет: они появляются, когда покупатели оформляют заказ на сайте."}
            </p>
          ) : null}
        </div>

        <aside className="xl:sticky xl:top-6">
          {current ? (
            <ReceiptCard key={current.id} order={current} onPatch={onPatch} demo={demo} />
          ) : (
            <p className="a-panel px-5 py-8 text-center text-sm text-[var(--a-muted)]">
              {code ? `Чека ${code} нет в базе за последние 90 дней.` : "Выберите чек в списке, найдите по номеру или отсканируйте QR с распечатанного чека."}
            </p>
          )}
        </aside>
      </div>

      {scan ? (
        <Scanner
          onClose={() => setScan(false)}
          onResult={(v) => {
            setScan(false);
            setQ(v);
            setSel(null);
          }}
        />
      ) : null}
    </>
  );
}

/** Бумажный чек бутика: номер, дата, адрес доставки, распивы, итог, QR с номером — для печати и обмена */
export function ReceiptPaper({ o, className = "" }: { o: Order; className?: string }) {
  return (
    <div className={`relative mx-auto w-full max-w-[22rem] bg-[#fdfdfa] px-6 pb-8 pt-6 font-mono text-[0.8rem] leading-relaxed text-[#262624] shadow-[0_24px_40px_-24px_rgba(40,35,25,0.45)] ${className}`}>
      <p className="text-center text-base font-bold uppercase tracking-[0.08em]">Maison De Mari</p>
      <p className="text-center text-[0.7rem]">Парфюмерный бутик · Ташкент · t.me/Maisondemari</p>
      <hr className="my-3 border-dashed border-[#2a2a2a]/40" />
      <p>Заказ #{o.code}</p>
      <p>{when(o.created_at)}</p>
      <p>Доставка: {o.address || "—"}</p>
      <hr className="my-3 border-dashed border-[#2a2a2a]/40" />
      <ul className="space-y-1">
        {o.items.map((x, k) => (
          <li key={k} className="flex justify-between gap-3">
            <span className="min-w-0">
              {x.qty} x {x.name} ({x.label})
            </span>
            <span className="shrink-0 tabular-nums">{sum(x.qty * x.price)}</span>
          </li>
        ))}
      </ul>
      <hr className="my-3 border-dashed border-[#2a2a2a]/40" />
      <p className="flex justify-between text-[0.95rem] font-bold">
        <span>ИТОГО</span>
        <span className="tabular-nums">{sum(o.total)}</span>
      </p>
      <hr className="my-3 border-dashed border-[#2a2a2a]/40" />
      <div className="flex flex-col items-center gap-2">
        <QRCodeSVG value={o.code ?? String(o.id)} level="M" marginSize={0} bgColor="transparent" fgColor="#262624" size={112} />
        <p className="text-center text-[0.68rem]">Сохраните чек: по нему обмен и возврат</p>
        <p className="tracking-[0.25em]">{o.code}</p>
      </div>
    </div>
  );
}

/** Чек + обмен/возврат */
function ReceiptCard({ order, onPatch, demo }: { order: Order; onPatch: (id: number, patch: OrderPatch) => void; demo: boolean }) {
  const [note, setNote] = useState(order.after_sale_note ?? "");
  const mark = (after_sale: "exchange" | "refund" | null) =>
    onPatch(order.id, after_sale ? { after_sale, after_sale_note: note.trim() || null, after_sale_at: new Date().toISOString() } : { after_sale: null, after_sale_note: null, after_sale_at: null });
  return (
    <div className="space-y-3">
      <div className="rounded-2xl bg-[#e9e4dc] p-4">
        <ReceiptPaper o={order} className="a-print !max-w-none text-[0.76rem]" />
      </div>
      <div className="a-panel space-y-3 p-4 text-sm">
        <p className="flex flex-wrap items-center justify-between gap-2">
          <span>
            {order.name} ·{" "}
            <a className="a-num underline underline-offset-4" href={`tel:${order.phone.replace(/[^\d+]/g, "")}`}>
              {order.phone}
            </a>
          </span>
          {order.after_sale ? (
            <span className="a-chip" style={{ color: AFTER[order.after_sale].color, background: "color-mix(in srgb, currentColor 13%, transparent)" }}>
              {AFTER[order.after_sale].label} · {when(order.after_sale_at ?? order.created_at)}
            </span>
          ) : null}
        </p>
        {order.after_sale_by ? (
          <p>
            <StaffBadge name={order.after_sale_by} action="оформила" />
          </p>
        ) : null}
        <label className="block">
          <span className="mb-1.5 block text-xs text-[var(--a-muted)]">Комментарий: что меняем или возвращаем, причина, сумма</span>
          <textarea className="a-input min-h-20" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Например: поменяли распив 5 ml на 10 ml" />
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="a-btn a-btn-gold" onClick={() => mark("exchange")}>
            Оформить обмен
          </button>
          <button type="button" className="a-btn a-btn-line" onClick={() => mark("refund")}>
            Оформить возврат
          </button>
          {order.after_sale ? (
            <button type="button" className="a-btn a-btn-quiet" onClick={() => mark(null)}>
              Снять отметку
            </button>
          ) : null}
        </div>
        {demo ? <p className="text-xs text-[var(--a-muted)]">Демо: отметки видны, но не сохраняются.</p> : null}
        <button type="button" className="a-btn a-btn-quiet -ml-3" onClick={() => window.print()}>
          Распечатать чек
        </button>
      </div>
    </div>
  );
}

/** Сканер QR камерой (Chrome/Android, Safari 17+); иначе — подсказка ввести номер */
function Scanner({ onClose, onResult }: { onClose: () => void; onResult: (v: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState("");
  const done = useRef(onResult);
  useEffect(() => {
    done.current = onResult;
  });

  useEffect(() => {
    let stream: MediaStream | null = null;
    let raf = 0;
    let stop = false;
    type Detector = { detect: (s: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
    const BD = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
    if (!BD) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- браузер без сканера: сразу подсказка
      setErr("Этот браузер не умеет читать QR камерой. Откройте админку в Chrome на телефоне или введите номер чека в поиск.");
      return;
    }
    const detector = new BD({ formats: ["qr_code"] });
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment" } })
      .then(async (s) => {
        stream = s;
        if (stop || !video.current) return;
        video.current.srcObject = s;
        await video.current.play();
        const tick = async () => {
          if (stop || !video.current) return;
          try {
            const codes = await detector.detect(video.current);
            if (codes[0]?.rawValue) return done.current(codes[0].rawValue);
          } catch {
            /* кадр не готов */
          }
          raf = requestAnimationFrame(tick);
        };
        tick();
      })
      .catch(() => setErr("Нет доступа к камере. Разрешите камеру в настройках браузера или введите номер чека в поиск."));
    return () => {
      stop = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <div role="dialog" aria-modal="true" aria-label="Сканер QR" className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4">
      <div className="a-panel w-full max-w-sm p-4">
        <div className="mb-3 flex items-center justify-between">
          <p className="font-display text-lg">Наведите камеру на QR чека</p>
          <button type="button" className="a-btn a-btn-quiet" onClick={onClose}>
            Закрыть
          </button>
        </div>
        {err ? (
          <p className="text-sm text-[var(--a-muted)]">{err}</p>
        ) : (
          <div className="relative aspect-square overflow-hidden rounded-xl bg-black">
            <video ref={video} className="size-full object-cover" muted playsInline />
            <span aria-hidden className="absolute inset-[18%] rounded-2xl border-2 border-[var(--a-gold)]" />
          </div>
        )}
      </div>
    </div>
  );
}

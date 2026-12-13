"use client";

import { useMemo, useState } from "react";
import { aromas } from "@/data/aromas";
import { photoSrc } from "@/data/photos";
import { AddAroma, type EditTarget } from "./add-aroma";
import { sum, type Api, type AromaRowEx } from "./data";
import { StaffBadge } from "./staff";

type Item = {
  slug: string;
  brand: string;
  name: string;
  image: string;
  variants?: { label: string; price: number }[];
  usd?: { label: string; usd: number }[];
  bottle?: string;
  description: string;
  soldOut: boolean;
  origin: "catalog" | "edited" | "admin";
  hidden?: boolean;
  by?: string | null;
  createdBy?: string | null;
  original?: { brand: string; name: string; description: string };
};

type Show = "all" | "stock" | "sold" | "edited" | "admin";
const SHOW: [Show, string][] = [
  ["all", "Все ароматы"],
  ["stock", "В наличии"],
  ["sold", "Нет в наличии"],
  ["edited", "Изменённые"],
  ["admin", "Из админки"],
];

/**
 * Ароматы — как «Товары» в админке BeautyBrand: все ароматы сайта и добавленные через админку, поиск,
 * «Редактировать» (цены распива, флакон, наличие, название, описание) — правки сразу видны на сайте.
 */
export function AromasAdmin({ api, rows, onAdd, onChange }: { api: Api; rows: AromaRowEx[]; onAdd: () => void; onChange: () => void }) {
  const [q, setQ] = useState("");
  const [show, setShow] = useState<Show>("all");
  const [editing, setEditing] = useState<EditTarget | null>(null);
  const [error, setError] = useState("");

  const all = useMemo<Item[]>(() => {
    const by = new Map(rows.map((r) => [r.slug, r]));
    const catalog = aromas.map((a): Item => {
      const r = by.get(a.slug);
      const original = { brand: a.brand, name: a.name, description: a.description.ru };
      const base: Item = { slug: a.slug, brand: a.brand, name: a.name, image: photoSrc(a.slug), variants: a.variants, usd: a.usd, bottle: a.bottle, description: a.description.ru, soldOut: false, origin: "catalog", original };
      if (!r) return base;
      return {
        ...base,
        brand: r.brand ?? a.brand,
        name: r.name ?? a.name,
        description: r.description ?? a.description.ru,
        variants: r.variants?.length ? r.variants : a.variants,
        bottle: r.bottle ?? a.bottle,
        soldOut: r.sold_out,
        origin: "edited",
        by: r.updated_by,
      };
    });
    const known = new Set(aromas.map((a) => a.slug));
    const added = rows
      .filter((r) => r.extra && !known.has(r.slug))
      .map(
        (r): Item => ({
          slug: r.slug,
          brand: r.brand ?? "",
          name: r.name ?? r.slug,
          image: r.image ?? "",
          variants: r.variants ?? undefined,
          bottle: r.bottle ?? undefined,
          description: r.description ?? "",
          soldOut: r.sold_out,
          origin: "admin",
          hidden: !r.published,
          createdBy: r.created_by,
          by: r.updated_by,
        }),
      );
    // сначала добавленные и изменённые сотрудницами — их видно сразу
    return [...added, ...catalog.filter((p) => p.origin === "edited"), ...catalog.filter((p) => p.origin === "catalog")];
  }, [rows]);

  const list = useMemo(() => {
    const query = q.trim().toLowerCase();
    return all.filter(
      (p) =>
        (show === "all" || (show === "stock" && !p.soldOut) || (show === "sold" && p.soldOut) || p.origin === show) &&
        (!query || `${p.brand} ${p.name}`.toLowerCase().includes(query)),
    );
  }, [q, show, all]);

  const startEdit = (p: Item) => {
    document.getElementById("admin-root")?.scrollTo({ top: 0 });
    setEditing({
      slug: p.slug,
      isCatalog: p.origin !== "admin",
      hasEdit: p.origin === "edited",
      aroma: { brand: p.brand, name: p.name, variants: p.variants, usd: p.usd, bottle: p.bottle, description: p.description, image: p.image, soldOut: p.soldOut },
      original: p.original,
      onDone: () => setEditing(null),
    });
  };

  // «нет в наличии» — одной кнопкой прямо из списка
  const toggleStock = async (p: Item) => {
    setError("");
    try {
      await api.saveAroma({ slug: p.slug, extra: p.origin === "admin", sold_out: !p.soldOut });
      onChange();
    } catch {
      setError("Изменение не сохранилось. Проверьте интернет и попробуйте ещё раз.");
    }
  };

  if (editing) return <AddAroma key={editing.slug} api={api} rows={rows} onSaved={onChange} edit={editing} />;

  const price = (p: Item) =>
    p.variants?.length ? p.variants.map((v) => `${v.label} — ${sum(v.price)}`) : p.usd?.length ? p.usd.map((u) => `${u.label} — ${u.usd} $`) : ["по запросу"];
  const href = (p: Item) => (p.origin === "admin" ? `/aromat/?s=${p.slug}` : `/aromaty/${p.slug}/`);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-3xl font-medium sm:text-4xl">Ароматы</h1>
        <button type="button" className="a-btn a-btn-gold" onClick={onAdd}>
          + Добавить аромат
        </button>
      </div>
      <p className="a-panel mb-5 px-4 py-3 text-sm text-[var(--a-muted)]">
        Здесь все {all.length} ароматов сайта. Любой можно изменить кнопкой «Редактировать» — цены распива, полный флакон, наличие, название, описание.
        Изменения видны на сайте сразу, без пересборки. Новые ароматы — кнопкой «Добавить аромат».
      </p>
      {error ? (
        <p className="a-panel mb-4 border-[var(--a-rose)]/40 px-4 py-3 text-sm text-[var(--a-rose)]" role="alert">
          {error}
        </p>
      ) : null}
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <input className="a-input sm:max-w-sm" type="search" placeholder="Поиск по названию или бренду" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Поиск ароматов" />
        <select className="a-input sm:max-w-56" value={show} onChange={(e) => setShow(e.target.value as Show)} aria-label="Показать">
          {SHOW.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </div>
      <div className="a-panel overflow-x-auto">
        <table className="w-full min-w-[48rem] text-left text-sm">
          <thead className="text-xs text-[var(--a-muted)]">
            <tr className="border-b border-[var(--a-line)]">
              <th className="px-4 py-3 font-medium">Аромат</th>
              <th className="px-4 py-3 font-medium">Цена</th>
              <th className="px-4 py-3 font-medium">Наличие</th>
              <th className="px-4 py-3 font-medium">
                <span className="sr-only">Действия</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--a-line)]">
            {list.map((p) => (
              <tr key={p.slug} className="hover:bg-[var(--a-raised)]/40">
                <td className="px-4 py-2.5">
                  <div className="flex items-center gap-3">
                    {p.image ? (
                      // eslint-disable-next-line @next/next/no-img-element -- маленькое превью
                      <img src={p.image} alt="" loading="lazy" className="size-11 shrink-0 rounded-lg bg-white object-contain p-0.5" />
                    ) : (
                      <span className="size-11 shrink-0 rounded-lg bg-[var(--a-raised)]" />
                    )}
                    <span className="min-w-0">
                      <span className="block text-xs text-[var(--a-muted)]">{p.brand}</span>
                      <span className="block truncate">{p.name}</span>
                    </span>
                    {p.origin === "edited" ? <span className="a-chip shrink-0 text-[var(--a-gold)]">изменён</span> : null}
                    {p.origin === "admin" ? <span className="a-chip shrink-0 text-[var(--a-blue)]">{p.hidden ? "скрыт" : "из админки"}</span> : null}
                    {p.createdBy ? <StaffBadge name={p.createdBy} action="добавила" /> : null}
                    {p.by && p.by !== p.createdBy ? <StaffBadge name={p.by} action={p.origin === "edited" ? "изменила" : "правила"} /> : null}
                  </div>
                </td>
                <td className="a-num px-4 py-2.5">
                  {price(p).map((l) => (
                    <span key={l} className="block whitespace-nowrap">
                      {l}
                    </span>
                  ))}
                  {p.bottle ? <span className="block whitespace-nowrap text-xs text-[var(--a-muted)]">полный: {p.bottle}</span> : null}
                </td>
                <td className="whitespace-nowrap px-4 py-2.5">
                  <button
                    type="button"
                    onClick={() => void toggleStock(p)}
                    title={p.soldOut ? "Отметить: есть в наличии" : "Отметить: нет в наличии"}
                    className="a-chip hover:opacity-80"
                    style={{ color: p.soldOut ? "var(--a-grey)" : "var(--a-green)", background: "color-mix(in srgb, currentColor 13%, transparent)" }}
                  >
                    {p.soldOut ? "Нет в наличии" : "В наличии"}
                  </button>
                </td>
                <td className="px-4 py-2.5">
                  <div className="flex justify-end gap-1.5">
                    <button type="button" className="a-btn a-btn-line" onClick={() => startEdit(p)}>
                      <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z" />
                        <path d="m13.5 6.5 4 4" />
                      </svg>
                      Редактировать
                    </button>
                    <a className="a-btn a-btn-quiet" href={href(p)} target="_blank" rel="noopener">
                      Открыть
                    </a>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {list.length === 0 ? <p className="px-4 py-8 text-center text-sm text-[var(--a-muted)]">Ничего не нашлось.</p> : null}
      </div>
    </>
  );
}

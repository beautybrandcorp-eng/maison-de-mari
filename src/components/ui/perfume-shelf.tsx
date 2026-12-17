"use client";

/**
 * Витрина ароматов — полки по настроениям по дизайн-системе «Витрина-полки» (VITRINA-DESIGN.md, референс VITRINA.png):
 * каждое настроение — стена во всю ширину из своего материала (известь → песок → эспрессо → травертин, тёмная одна
 * и третья), между стенами светлый шов 3 px. На стене полки на 80% ширины (на телефоне шире), флаконы раскладываются
 * по полкам поровну и стоят в точках k/(n+1) полки; подписи — под полкой по оси флакона, один шрифт Jost.
 * Полка своя у каждой стены: тонкое стекло на латунных опорах, толстый акрил с тёплым светом снизу, дымчатое стекло
 * с янтарным светом на тёмной стене. Флаконы — наши фото. Нажатие: флакон перелетает со своего места на полке на страницу аромата и делает
 * оборот (перёд → бок → спина → перёд, по нашим фото сбоку и сзади). Его можно крутить пальцем: пока
 * держишь — 1:1, отпустил — докручивается с той же скоростью и встаёт лицом. Назад или Escape — флакон
 * возвращается на своё место. Пружины без отскока, при «уменьшить движение» — простое проявление.
 */

import { setCovered } from "@/lib/cover";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent } from "react";
import { RevealText } from "./reveal-text";
import { SectionHead } from "./section-head";
import { AnimatePresence, LayoutGroup, animate, motion, useMotionValue, useReducedMotion, useTransform, type MotionValue } from "framer-motion";
import { ChevronLeft, Minus, Plus } from "lucide-react";
import { aromas as ALL, FRONT_ONLY, minSum, minUsd, type AromaWithImages } from "@/data/aromas";
import { PHOTO, photoSrc, thumbSrc } from "@/data/photos";
import { DETAILS, NOTE, type Note } from "@/data/notes";
import { MOODS, MOOD_OF, MOOD_TITLE } from "@/data/moods";
import { cart, cartPanel, sum, useCart } from "@/lib/cart";
import { FavHeart } from "./fav-heart";
import { AromaReviews } from "./aroma-reviews";
import { useReviews } from "@/lib/reviews";
import { bottleIsOption, buyOptions } from "@/lib/buy";
import { track, useLiveAroma, useLiveMap, type LiveAroma } from "@/lib/live";
import { gsap, MOTION_OK, useGSAP } from "@/lib/gsap";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const TG = "https://t.me/Maisondemari";
const SPRING = { type: "spring" as const, bounce: 0, duration: 0.55 };
/** фото флакона: у кого есть новое студийное (photos.ts) — оно со всех сторон, как у флаконов только со снимком спереди */
const img = (slug: string, view: "front" | "back" | "side") =>
  PHOTO.has(slug) ? photoSrc(slug) : `${BASE}/models/${slug}-${FRONT_ONLY.has(slug) ? "front" : view}.webp`;
/** облегчённое фото (640 px) — для полки, где флакон небольшой */
const thumb = thumbSrc;


/** Плоские флаконы — у них есть фото сбоку; толщина относительно ширины (для поворота) */
const FLAT: Record<string, number> = {
  "orto-parisi-boccanera": 0.45, "creed-spring-flower": 0.55, "gritti-tutu": 0.9, "ysl-libre-berry-crush": 0.42,
  "bvlgari-le-gemme-tygar": 0.6, "parfums-de-marly-althair": 0.5, "phlur-vanilla-skin": 0.62, "essential-parfums-bois-imperial": 0.55,
  "tom-ford-tobacco-vanille": 0.55, "creed-wild-vetiver": 0.55, "amouage-purpose-50": 0.45, "hormone-paris-this-is-not-caffeine": 0.45,
  "mfk-724": 0.6, "bleu-de-chanel-parfum": 0.38,
};

const priceFrom = (a: AromaWithImages) => (a.ask ? "цена по запросу" : a.usd ? `от ${minUsd(a)} $` : `от ${sum(minSum(a))}`);
const notes = (list: readonly Note[]) => list.map((n) => NOTE[n][0]).join(" · ");
/**
 * Флаконов на полке: с 1024 px — 4 (как на референсе), уже — 3. Два на телефоне (как в таблице дизайн-системы)
 * при нечётном числе ароматов оставляли бы один флакон на отдельной полке — поэтому и на телефоне 3.
 */
const WIDE = "(min-width: 1024px)";
const subscribeWide = (cb: () => void) => {
  const m = window.matchMedia(WIDE);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
const usePerShelf = () =>
  useSyncExternalStore(subscribeWide, () => (window.matchMedia(WIDE).matches ? 4 : 3), () => 4);

/** поровну по полкам: 13 при 4 на полке — 4 + 3 + 3 + 3, а не 4 + 4 + 4 + 1; одинокого флакона на полке не бывает */
const spread = <T,>(xs: T[], per: number) => {
  const rows = Math.ceil(xs.length / per);
  const base = Math.floor(xs.length / rows);
  const extra = xs.length % rows;
  const out: T[][] = [];
  for (let r = 0, i = 0; r < rows; r++) {
    const n = base + (r < extra ? 1 : 0);
    out.push(xs.slice(i, i + n));
    i += n;
  }
  return out;
};

/** колонки полки: n предметов в точках k/(n+1) — полшага, n шагов, полшага; каждая колонка — шаг, подпись по оси флакона */
const shelfCols = (n: number) => `1fr repeat(${n}, 2fr) 1fr`;

/**
 * Ширина флакона (--bw) — от полки, а не от числа предметов в ряду: высота флаконов на всех полках стены одна.
 * Шаг — 1/(per+1) полки; флакон занимает до 90–96% шага, но не крупнее 150–160 px.
 */
const BW: Record<number, string> = { 3: "[--bw:min(150px,24cqw)]", 4: "[--bw:min(160px,18cqw)]" };

// ───────────────────────── стены (VITRINA-DESIGN.md)

type Wall = "limewash" | "sand" | "espresso" | "travertine";
/** порядок референса: светлая — светлая — тёмная — светлая; при повторе тёмная никогда не встанет две подряд */
const WALLS: Wall[] = ["limewash", "sand", "espresso", "travertine"];
const WALL_BG: Record<Wall, string> = { limewash: "vt-limewash", sand: "vt-sand", espresso: "vt-espresso", travertine: "vt-travertine" };

/**
 * Текст на стене — с проверенным контрастом: метка бренда тёмной латунью (5,4 / 4,8), на травертине мелкий текст
 * только чернилами (7,0); на эспрессо — слоновая кость и светлая латунь (9,8 / 5,3).
 */
const TONE: Record<Wall, { head: string; brand: string; name: string; price: string; ring: string; refl: string; shadow: string; labels: string }> = {
  limewash: {
    head: "text-vt-ink", brand: "text-vt-brass-text", name: "text-vt-ink", price: "text-vt-taupe",
    ring: "focus-visible:ring-vt-brass-text", refl: "opacity-25", shadow: "bg-[radial-gradient(closest-side,rgba(56,42,30,0.34),transparent)]", labels: "mt-5 sm:mt-6",
  },
  sand: {
    head: "text-vt-ink", brand: "text-vt-brass-text", name: "text-vt-ink", price: "text-vt-taupe",
    ring: "focus-visible:ring-vt-brass-text", refl: "opacity-15", shadow: "bg-[radial-gradient(closest-side,rgba(56,42,30,0.3),transparent)]", labels: "mt-5 sm:mt-6",
  },
  espresso: {
    head: "text-vt-ivory-text", brand: "text-vt-brass-hi", name: "text-vt-ivory-text", price: "text-vt-ivory-soft",
    ring: "focus-visible:ring-vt-brass-hi", refl: "opacity-30", shadow: "bg-[radial-gradient(closest-side,rgba(10,6,3,0.55),transparent)]", labels: "mt-8 sm:mt-9",
  },
  travertine: {
    head: "text-vt-ink", brand: "text-vt-ink", name: "text-vt-ink", price: "text-vt-ink",
    ring: "focus-visible:ring-vt-ink", refl: "opacity-25", shadow: "bg-[radial-gradient(closest-side,rgba(56,42,30,0.34),transparent)]", labels: "mt-5 sm:mt-6",
  },
};

const aromasWord = (n: number) => {
  const d = n % 10;
  const h = n % 100;
  if (d === 1 && h !== 11) return "аромат";
  if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return "аромата";
  return "ароматов";
};

// ───────────────────────── флакон, который можно повернуть

/**
 * Поворот из фото: spin в оборотах (1 = 360°). Перёд и спина сменяют друг друга; у плоских флаконов
 * на ребре видно фото сбоку, а перёд/спина при этом сужаются (как настоящая коробка в перспективе).
 */
function TurnableBottle({ a, spin, priority }: { a: AromaWithImages; spin?: MotionValue<number>; priority?: boolean }) {
  const fallback = useMotionValue(0);
  const s = spin ?? fallback;
  const depth = PHOTO.has(a.slug) ? undefined : FLAT[a.slug];
  const flat = depth !== undefined;
  const cos = useTransform(s, (v) => Math.cos(v * Math.PI * 2));
  // круглый флакон: силуэт не меняется, перёд плавно перетекает в спину (сумма всегда 1 — не пропадает)
  const frontO = useTransform(cos, (c) => (flat ? (c > 0 ? smooth(0.25, 0.6, c) : 0) : smooth(-0.2, 0.2, c)));
  const backO = useTransform(cos, (c) => (flat ? (c < 0 ? smooth(0.25, 0.6, -c) : 0) : 1 - smooth(-0.2, 0.2, c)));
  const sideO = useTransform(cos, (c) => (flat ? 1 - smooth(0.25, 0.6, Math.abs(c)) : 0));
  const faceX = useTransform(cos, (c) => (flat ? Math.max(Math.abs(c), depth) : 1));
  const sideX = useTransform(s, (v) => (flat ? Math.max(Math.abs(Math.sin(v * Math.PI * 2)), 0.3) : 1));
  const loading = priority ? "eager" : "lazy";
  return (
    <div className="relative size-full">
      <motion.img src={img(a.slug, "front")} alt="" loading={loading} draggable={false} style={{ opacity: frontO, scaleX: faceX }} className="absolute inset-0 size-full object-contain object-bottom" />
      <motion.img src={img(a.slug, "back")} alt="" loading="lazy" draggable={false} style={{ opacity: backO, scaleX: faceX }} className="absolute inset-0 size-full object-contain object-bottom" />
      {flat && <motion.img src={img(a.slug, "side")} alt="" loading="lazy" draggable={false} style={{ opacity: sideO, scaleX: sideX }} className="absolute inset-0 size-full object-contain object-bottom" />}
    </div>
  );
}

function smooth(e0: number, e1: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

// ───────────────────────── полки

/** initial — аромат, открытый сразу (страница /aromaty/<slug>: ссылка, которой поделились) */
export function PerfumeShelf({ items = ALL, initial = null }: { items?: AromaWithImages[]; initial?: string | null }) {
  const root = useRef<HTMLElement>(null);
  // цены и наличие с правками из админки
  const live = useLiveMap();
  const price = (a: AromaWithImages) => {
    const l: LiveAroma = live.get(a.slug) ?? a;
    return l.soldOut ? "нет в наличии" : priceFrom(l);
  };

  // полки появляются при прокрутке: полка прочерчивается, флаконы встают на неё волной, по стеклу бежит блик,
  // подписи проявляются. Параллакса рядов нет: полка прикручена к стене и с ней не разъезжается
  const per = usePerShelf();
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        gsap.utils.toArray<HTMLElement>("[data-shelf-row]").forEach((row) => {
          const tl = gsap.timeline({ scrollTrigger: { trigger: row, start: "top 88%", once: true } });
          // тихо: сначала стекло полки прочерчивается от центра к краям, затем флаконы проступают из лёгкой дымки
          // и чуть опускаются на стекло (от центра полки к краям), по стеклу проходит блик, последними — подписи
          const bottles = gsap.utils.toArray<HTMLElement>(row.querySelectorAll("[data-shelf-bottle]"));
          tl.from(row.querySelector("[data-shelf-glass]"), { scaleX: 0, transformOrigin: "50% 50%", duration: 1.3, ease: "expo.out" })
            .from(bottles, { y: -14, autoAlpha: 0, filter: "blur(8px)", duration: 1.6, ease: "expo.out", stagger: { each: 0.14, from: "center" }, clearProps: "filter" }, 0.25)
            .fromTo(
              row.querySelector("[data-shelf-glint]"),
              { xPercent: -120, autoAlpha: 1 },
              { xPercent: 950, duration: 1.8, ease: "sine.inOut", onComplete: function () { gsap.set(this.targets(), { autoAlpha: 0 }); } },
              0.7,
            )
            .from(row.querySelectorAll("[data-shelf-label]"), { autoAlpha: 0, y: 6, duration: 1.1, ease: "power2.out", stagger: { each: 0.12, from: "center" } }, 0.85);
        });
      });
      return () => mm.revert();
    },
    // ряды перестраиваются при смене числа флаконов на полке (3 ↔ 4) — анимации заводятся заново
    { scope: root, dependencies: [per], revertOnUpdate: true },
  );
  const [openId, setOpenId] = useState<string | null>(initial);
  // адрес в строке браузера — у открытого аромата свой (им можно поделиться), закрыли — снова все ароматы
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      if (openId === initial) return;
    }
    const want = `${BASE}/aromaty/${openId ? `${openId}/` : ""}`;
    if (window.location.pathname !== want) window.history.replaceState(window.history.state, "", want);
  }, [openId, initial]);
  const open = items.find((a) => a.slug === openId) ?? null;

  useEffect(() => {
    if (!openId) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenId(null);
    window.addEventListener("keydown", onKey);
    document.documentElement.style.overflow = "hidden";
    // когда фон окна стал непрозрачным — витрина, снег и рельеф под ним засыпают
    const t = setTimeout(() => setCovered(true), 350);
    return () => {
      clearTimeout(t);
      setCovered(false);
      window.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = "";
    };
  }, [openId]);

  // стены по порядку настроений; материал — по месту стены, чтобы ритм «светлая — светлая — тёмная — светлая» держался всегда
  const walls = MOODS.map((mood) => ({ mood, list: items.filter((a) => MOOD_OF[a.slug] === mood) })).filter((w) => w.list.length);

  return (
    <section ref={root} id="shelf" aria-labelledby="shelf-title" className="relative w-full scroll-mt-0 pb-16 text-ink">
      <LayoutGroup>
        <div className="mx-auto w-full max-w-[1100px] px-4 pt-20 sm:px-6">
          {/* полки — своя страница (/aromaty), поэтому главный заголовок страницы; «Витрина» — это 3D-страница /vitrina */}
          <SectionHead as="h1" id="shelf-title" eyebrow="Полки по настроению" title="Ароматы" className="mb-12 sm:mb-14" />
        </div>

        {/* стены одна под другой; между ними — светлый шов 3 px (фон обёртки в промежутках) */}
        <div className="flex flex-col gap-[3px] bg-vt-seam py-[3px] dark:bg-paper">
          {walls.map(({ mood, list }, w) => {
            const wall = WALLS[w % WALLS.length];
            const t = TONE[wall];
            return (
              <div key={mood} id={`mood-${mood}`} className={`relative scroll-mt-16 overflow-x-clip sm:scroll-mt-20 ${WALL_BG[wall]}`}>
                {wall === "limewash" && <LeafShadow />}
                <div className="mx-auto w-full max-w-[1280px] px-4 pb-4 pt-12 sm:px-6 sm:pb-6 sm:pt-16">
                  {/* ширина полки: 80% на широком экране (как на референсе), на планшете 88%, на телефоне — во всю колонку */}
                  <div className={`@container mx-auto w-full sm:w-[88%] lg:w-[80%] ${BW[per]}`}>
                    {/* заголовок стены — над полкой, по её левому краю; число ароматов — по правому */}
                    <div className="flex items-baseline justify-between gap-4">
                      <RevealText as="h2" text={MOOD_TITLE[mood]} className={`text-[clamp(1.75rem,3.4vw,2.5rem)] font-light leading-none tracking-[-0.01em] ${t.head}`} />
                      <p className={`shrink-0 text-[11px] font-medium uppercase tracking-[0.24em] ${t.brand}`}>
                        {list.length} {aromasWord(list.length)}
                      </p>
                    </div>

                    {spread(list, per).map((row, r) => {
                      const cols = shelfCols(row.length);
                      return (
                        // сверху воздух — 10/75 высоты флакона (на референсе 10% полосы над флаконом в 75%)
                        <div key={r} data-shelf-row className="relative pb-8 pt-[calc(var(--bw)*0.2)] sm:pb-9">
                          <ul className="relative z-10 grid items-end" style={{ gridTemplateColumns: cols }}>
                            {row.map((a, i) => (
                              <li key={a.slug} data-shelf-bottle className="group relative flex justify-center" style={{ gridColumn: i + 2 }}>
                                {/* мягкая тень на полке — вправо от флакона (свет сверху слева); когда флакон приподнят, она сжимается */}
                                <span
                                  aria-hidden
                                  className={`pointer-events-none absolute bottom-[-3px] left-1/2 h-[12px] w-[calc(var(--bw)*0.66)] -translate-x-[36%] transition-[opacity,scale] duration-500 group-hover:scale-x-90 group-hover:opacity-50 ${t.shadow}`}
                                />
                                {openId === a.slug ? (
                                  <div className="aspect-[2/3] w-[var(--bw)]" />
                                ) : (
                                  <motion.button
                                    layoutId={`shelf-${a.slug}`}
                                    type="button"
                                    onClick={() => setOpenId(a.slug)}
                                    aria-label={`${a.brand} ${a.name}, ${price(a)}`}
                                    transition={SPRING}
                                    whileHover={{ y: -6 }}
                                    className={`relative aspect-[2/3] w-[var(--bw)] cursor-pointer rounded-xl outline-none focus-visible:ring-2 ${t.ring}`}
                                  >
                                    {/* на полке — одна лёгкая картинка; фото для поворота грузятся только на странице аромата */}
                                    {/* eslint-disable-next-line @next/next/no-img-element -- статический экспорт, картинки уже подготовлены */}
                                    <img
                                      src={thumb(a.slug)}
                                      alt=""
                                      loading="lazy"
                                      decoding="async"
                                      draggable={false}
                                      className="absolute inset-0 size-full object-contain object-bottom"
                                    />
                                    {/* отражение в полке: узкая полоска под флаконом — обрезана рамкой (надёжно и в Safari) и тает вниз */}
                                    <span aria-hidden className={`refl-shelf pointer-events-none absolute inset-x-0 top-full h-[9%] overflow-hidden ${t.refl}`}>
                                      {/* eslint-disable-next-line @next/next/no-img-element -- то же фото, отражённое */}
                                      <img
                                        src={thumb(a.slug)}
                                        alt=""
                                        loading="lazy"
                                        decoding="async"
                                        draggable={false}
                                        // низ флакона — у верхнего края полоски; переворот вокруг этого края — отражение уходит вниз
                                        className="absolute inset-x-0 bottom-full h-[1111%] w-full object-contain object-bottom"
                                        style={{ transformOrigin: "50% 100%", transform: "scaleY(-1)" }}
                                      />
                                    </span>
                                  </motion.button>
                                )}
                              </li>
                            ))}
                          </ul>
                          {wall === "sand" ? <AcrylicShelf /> : wall === "espresso" ? <SmokedShelf /> : <GlassShelf />}
                          {/* подписи — под полкой, каждая по оси своего флакона и шириной в его шаг */}
                          <div className={`grid ${t.labels}`} style={{ gridTemplateColumns: cols }}>
                            {row.map((a, i) => (
                              <div key={a.slug} data-shelf-label className="min-w-0 px-1 text-center sm:px-2" style={{ gridColumn: i + 2 }}>
                                <div className={`line-clamp-2 text-[11px] font-medium uppercase leading-snug tracking-[0.1em] [overflow-wrap:anywhere] sm:tracking-[0.24em] ${t.brand}`}>{a.brand}</div>
                                <div className={`mt-1.5 line-clamp-2 text-[15px] leading-snug sm:text-[17px] ${t.name}`}>{a.name}</div>
                                <div className={`mt-1 text-[12px] tabular-nums sm:text-[13px] ${t.price}`}>{price(a)}</div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <AnimatePresence>{open && <AromaPage key={open.slug} a={open} onClose={() => setOpenId(null)} />}</AnimatePresence>
      </LayoutGroup>
    </section>
  );
}

/** блик, который пробегает по полке, когда она появляется (GSAP) */
function Glint({ h, amber = false }: { h: string; amber?: boolean }) {
  return (
    <div className={`pointer-events-none absolute inset-x-0 top-0 z-10 overflow-hidden ${h}`}>
      <div
        data-shelf-glint
        className={`invisible absolute inset-y-0 left-0 w-[12%] skew-x-[-30deg] ${
          amber ? "bg-[linear-gradient(90deg,transparent,rgba(255,214,170,0.75),transparent)]" : "bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.95),transparent)]"
        }`}
      />
    </div>
  );
}

/**
 * Тонкое прозрачное стекло на двух латунных опорах (известь, травертин): верх почти прозрачный, кромка зеленоватая
 * (glass-edge), опоры — на 5% длины полки от краёв; на стене под полкой мягкая тень и полоска преломлённого света.
 */
function GlassShelf() {
  return (
    <div aria-hidden data-shelf-glass className="relative isolate -mt-[4px] h-[11px]">
      <Glint h="h-[10px]" />
      <div className="absolute inset-x-[1%] top-[10px] h-[30px] bg-[radial-gradient(50%_100%_at_52%_0%,rgba(56,42,30,0.15),transparent)]" />
      <div className="absolute inset-x-[16%] top-[17px] h-px bg-[linear-gradient(to_right,transparent,rgba(255,255,255,0.75),rgba(228,238,226,0.6),transparent)]" />
      {["left-[5%] -translate-x-1/2", "right-[5%] translate-x-1/2"].map((pos) => (
        <div
          key={pos}
          className={`absolute top-[6px] ${pos} h-[13px] w-[11px] rounded-b-[3px] rounded-t-[1px] bg-[linear-gradient(to_right,#6e4a26,#9a6c3e_22%,#e3c39a_48%,#c2986e_62%,#7e5730)] shadow-[2px_3px_4px_rgba(56,42,30,0.28)]`}
        />
      ))}
      <div className="absolute inset-x-[3px] top-0 h-[5px] bg-[linear-gradient(to_bottom,rgba(214,224,214,0.3),rgba(246,249,245,0.8))] [clip-path:polygon(0.4%_0,99.6%_0,100%_100%,0_100%)]" />
      <div className="absolute inset-x-0 top-[5px] h-[5px] rounded-[1.5px] bg-[linear-gradient(to_bottom,#f4f6f1,#c9cdbf_35%,#b3b5a6_70%,#d9ddd2)] shadow-[0_1px_2px_rgba(56,42,30,0.18)]" />
      <div className="absolute inset-x-[2px] top-[5px] h-px bg-white/90" />
    </div>
  );
}

/**
 * Толстый акрил (песок): светлый торец со скошенными концами, по нижней грани — светящаяся полоса,
 * тёплый свет (glow-warm) ложится на стену под полкой.
 */
function AcrylicShelf() {
  return (
    <div aria-hidden data-shelf-glass className="relative isolate -mt-[5px] h-[21px]">
      <Glint h="h-[20px]" />
      <div className="absolute -inset-x-[2%] top-[18px] h-[58px] bg-[radial-gradient(50%_100%_at_50%_0%,rgba(254,236,205,0.95),rgba(254,236,205,0.4)_40%,transparent)]" />
      <div className="absolute inset-x-[4px] top-0 h-[6px] bg-[linear-gradient(to_bottom,rgba(250,243,234,0.45),rgba(255,251,245,0.95))] [clip-path:polygon(0.5%_0,99.5%_0,100%_100%,0_100%)]" />
      <div className="absolute inset-x-0 top-[6px] h-[13px] bg-[linear-gradient(to_bottom,#fffbf5,#f2e8db_30%,#e6d7c5_70%,#f7ecdc)] [clip-path:polygon(10px_0,calc(100%_-_10px)_0,100%_40%,calc(100%_-_10px)_100%,10px_100%,0_40%)]" />
      {/* скошенные торцы: грань светлая сверху и уходит в цвет торца (acrylic-edge) */}
      <div className="absolute left-0 top-[6px] h-[13px] w-[10px] bg-[linear-gradient(135deg,#ffffff,#e4d3c0_45%,#b99f84)] [clip-path:polygon(100%_0,100%_100%,0_40%)]" />
      <div className="absolute right-0 top-[6px] h-[13px] w-[10px] bg-[linear-gradient(225deg,#ffffff,#e4d3c0_45%,#b99f84)] [clip-path:polygon(0_0,100%_40%,0_100%)]" />
      <div className="absolute inset-x-[10px] top-[6px] h-px bg-white/90" />
      <div className="absolute inset-x-[1.5%] top-[18px] h-[2px] rounded-full bg-[#fff4df] shadow-[0_0_8px_2px_rgba(254,236,205,0.9)]" />
    </div>
  );
}

/**
 * Дымчатое стекло на тёмной стене (эспрессо): тёмная плита с тёплым бликом по кромке; янтарный свет (glow-amber)
 * снизу ложится на стену, а стена за флаконами у полки теплеет (espresso-lit).
 */
function SmokedShelf() {
  return (
    <div aria-hidden data-shelf-glass className="relative isolate -mt-[4px] h-[11px]">
      <div className="absolute inset-x-[3%] bottom-full h-[110px] bg-[radial-gradient(55%_100%_at_50%_100%,rgba(121,82,52,0.55),transparent)]" />
      <Glint h="h-[10px]" amber />
      <div className="absolute -inset-x-[2%] top-[10px] h-[40px] bg-[radial-gradient(50%_100%_at_50%_0%,rgba(216,153,92,0.55),rgba(121,82,52,0.22)_45%,transparent)]" />
      <div className="absolute inset-x-[3px] top-0 h-[5px] bg-[linear-gradient(to_bottom,rgba(96,70,50,0.55),rgba(72,52,36,0.95))] [clip-path:polygon(0.4%_0,99.6%_0,100%_100%,0_100%)]" />
      <div className="absolute inset-x-0 top-[5px] h-[5px] rounded-[1.5px] bg-[linear-gradient(to_bottom,#4a3524,#2c1a0b_45%,#1f1207)]" />
      <div className="absolute inset-x-[2px] top-[5px] h-px bg-[rgba(255,214,170,0.35)]" />
      <div className="absolute inset-x-[1%] top-[10px] h-px bg-[rgba(216,153,92,0.9)] shadow-[0_0_8px_2px_rgba(216,153,92,0.55)]" />
    </div>
  );
}

/** листья ветки вдоль кривой: [доля пути, сторона, длина листа] — рассчитаны один раз, одинаково на сервере и в браузере */
const LEAVES = (() => {
  const P = [
    [-20, 6],
    [90, 30],
    [190, 96],
    [330, 210],
  ];
  const at = (t: number) => {
    const u = 1 - t;
    const k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
    return [0, 1].map((d) => k.reduce((s, c, i) => s + c * P[i][d], 0));
  };
  const list: [number, number, number, number, number][] = [];
  [0.1, 0.18, 0.26, 0.34, 0.42, 0.5, 0.58, 0.66, 0.74, 0.82, 0.9].forEach((t, i) => {
    const [x, y] = at(t);
    const [x2, y2] = at(t + 0.01);
    const dir = (Math.atan2(y2 - y, x2 - x) * 180) / Math.PI;
    const side = i % 2 ? 1 : -1;
    const len = 20 + ((i * 7) % 9);
    const ang = dir + side * (38 + ((i * 11) % 14));
    const rad = (ang * Math.PI) / 180;
    list.push([+(x + Math.cos(rad) * len).toFixed(1), +(y + Math.sin(rad) * len).toFixed(1), +ang.toFixed(1), len, 7 + (i % 3)]);
  });
  return list;
})();

/** тень листвы в левом верхнем углу известковой стены (как на референсе): размыта, едва заметна, чуть покачивается */
function LeafShadow() {
  const id = `vt-leaf${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <svg aria-hidden viewBox="0 0 360 240" className="vt-leaves pointer-events-none absolute left-0 top-0 w-[min(62vw,440px)] opacity-[0.1]">
      <defs>
        <filter id={id} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="4.5" />
        </filter>
      </defs>
      <g filter={`url(#${id})`} fill="#3a2a1c">
        <path d="M-20 6 C 90 30, 190 96, 330 210" fill="none" stroke="#3a2a1c" strokeWidth="3" />
        {LEAVES.map(([x, y, a, rx, ry], i) => (
          <ellipse key={i} cx={x} cy={y} rx={rx} ry={ry} transform={`rotate(${a} ${x} ${y})`} />
        ))}
      </g>
    </svg>
  );
}

// ───────────────────────── страница аромата

// проявление строк правой части: по очереди, из лёгкой дымки; линии прочерчиваются слева направо
const pageList = {
  hidden: { transition: { staggerChildren: 0.03, staggerDirection: -1 } },
  show: { transition: { delayChildren: 0.25, staggerChildren: 0.09 } },
};
const pageItem = {
  hidden: { opacity: 0, y: 12, filter: "blur(6px)", transition: { duration: 0.2 } },
  show: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.9, ease: [0.22, 1, 0.36, 1] as const } },
};
const pageLine = {
  hidden: { scaleX: 0, transition: { duration: 0.2 } },
  show: { scaleX: 1, transition: { duration: 1.2, ease: [0.22, 1, 0.36, 1] as const } },
};

/** цвет ауры — средний цвет флакона на фото, насыщеннее и светлее; пока не посчитан — золото */
function useAura(slug: string) {
  const [c, setC] = useState("rgba(201,164,99,0.55)");
  useEffect(() => {
    let alive = true;
    const img = new Image();
    img.src = thumb(slug);
    img.onload = () => {
      if (!alive) return;
      const cv = document.createElement("canvas");
      cv.width = cv.height = 24;
      const x = cv.getContext("2d", { willReadFrequently: true });
      if (!x) return;
      x.drawImage(img, 0, 0, 24, 24);
      const p = x.getImageData(0, 0, 24, 24).data;
      let r = 0, g = 0, b = 0, n = 0;
      for (let i = 0; i < p.length; i += 4) {
        if (p[i + 3] < 200) continue;
        const sat = Math.max(p[i], p[i + 1], p[i + 2]) - Math.min(p[i], p[i + 1], p[i + 2]);
        const w = 1 + sat / 40; // цветное важнее серого стекла
        r += p[i] * w; g += p[i + 1] * w; b += p[i + 2] * w; n += w;
      }
      if (!n) return;
      r /= n; g /= n; b /= n;
      // насыщеннее и светлее — аура, а не грязь
      const m = (r + g + b) / 3;
      const k = 2.1;
      const f = (v: number) => Math.round(Math.min(255, Math.max(0, m + (v - m) * k)) * 0.85 + 255 * 0.15);
      setC(`rgba(${f(r)},${f(g)},${f(b)},0.95)`);
    };
    return () => {
      alive = false;
    };
  }, [slug]);
  return c;
}

/** «Поделиться»: на телефоне — системное меню (Telegram и др.), на компьютере — ссылка копируется */
function ShareButton({ a }: { a: AromaWithImages }) {
  const [done, setDone] = useState(false);
  const share = async () => {
    const url = `${window.location.origin}${BASE}/aromaty/${a.slug}/`;
    const title = `${a.brand} ${a.name} — Maison De Mari`;
    try {
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) return await navigator.share({ title, url });
      await navigator.clipboard.writeText(url);
      setDone(true);
      window.setTimeout(() => setDone(false), 1800);
    } catch {
      /* отменили меню — ничего */
    }
  };
  return (
    <motion.button
      variants={pageItem}
      type="button"
      onClick={share}
      className="group absolute right-0 top-0 inline-flex min-h-11 items-center gap-2 px-1 text-[11px] font-medium uppercase tracking-[0.26em] text-soft transition-colors hover:text-ink"
    >
      <svg aria-hidden viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 15V3M7.5 7.5 12 3l4.5 4.5" />
        <path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
      </svg>
      <span aria-live="polite">{done ? "Ссылка скопирована" : "Поделиться"}</span>
    </motion.button>
  );
}

function AromaPage({ a: base, onClose }: { a: AromaWithImages; onClose: () => void }) {
  // цены и наличие — с правками из админки
  const a = useLiveAroma(base);
  const reduce = useReducedMotion();
  useEffect(() => track("view", base.slug), [base.slug]);
  const spin = useMotionValue(0);
  const d = DETAILS[a.slug];
  // распив, полный флакон или «по запросу» — всё кладётся в корзину
  const variants = buyOptions(a);
  const [v, setV] = useState(0);
  const [qty, setQty] = useState(1);
  const [section, setSection] = useState<string | null>("Ноты");
  const items = useCart();
  const variant = variants[v];
  const inCart = !!variant && items.some((i) => i.slug === a.slug && i.label === variant.label);
  const closeRef = useRef<HTMLButtonElement>(null);
  const aura = useAura(a.slug);
  const reviews = useReviews(a.slug);
  const drag = useRef<{ x: number; v: number; samples: { x: number; t: number }[] } | null>(null);

  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
    if (reduce) return;
    // один оборот при появлении
    const c = animate(spin, 1, { duration: 1.4, ease: [0.25, 0.1, 0.25, 1], delay: 0.15 });
    return () => c.stop();
  }, [spin, reduce]);

  // крутить пальцем: пока держишь — 1:1, отпустил — докручивается и встаёт лицом
  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    spin.stop();
    drag.current = { x: e.clientX, v: spin.get(), samples: [{ x: e.clientX, t: e.timeStamp }] };
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const dr = drag.current;
    if (!dr) return;
    spin.set(dr.v - (e.clientX - dr.x) / 420);
    dr.samples.push({ x: e.clientX, t: e.timeStamp });
    if (dr.samples.length > 5) dr.samples.shift();
  };
  const onUp = () => {
    const dr = drag.current;
    drag.current = null;
    if (!dr) return;
    const f = dr.samples[0];
    const l = dr.samples[dr.samples.length - 1];
    const vx = l.t > f.t ? ((l.x - f.x) / (l.t - f.t)) * 1000 : 0;
    const velocity = -vx / 420;
    const projected = spin.get() + ((velocity / 1000) * 0.998) / (1 - 0.998);
    animate(spin, Math.round(projected), { type: "spring", bounce: 0, duration: 0.9, velocity });
  };

  // уже в корзине — кнопка открывает корзину; иначе кладёт выбранное количество
  const add = () => {
    if (!variant) return;
    if (inCart) return cartPanel.open();
    if (a.soldOut) return;
    cart.add(variant.item, qty);
    track("cart", a.slug);
  };

  const sections: [string, React.ReactNode][] = [
    ...(d
      ? ([
          [
            "Ноты",
            <ul key="n" className="flex flex-col gap-3">
              {(
                [
                  ["Верх", d.top, 10],
                  ["Сердце", d.heart, 17],
                  ["База", d.base, 24],
                ] as const
              )
                .filter(([, list]) => list.length)
                .map(([k, list, w]) => (
                  <li key={k} className="grid grid-cols-[26px_5.2rem_1fr] items-baseline gap-x-2">
                    <span aria-hidden className="flex justify-center self-center">
                      <span className="h-[3px] rounded-full bg-gold/75" style={{ width: w }} />
                    </span>
                    <span className="text-[10px] font-medium uppercase tracking-[0.26em] text-soft">{k}</span>
                    <span className="font-serif text-[16px] text-ink">{notes(list)}</span>
                  </li>
                ))}
            </ul>,
          ],
          ["Когда носить", <p key="w">{d.wear.ru}</p>],
        ] as [string, React.ReactNode][])
      : []),
    ["Отзывы", <AromaReviews key="r" slug={a.slug} title={`${a.brand} ${a.name}`} list={reviews.list} failed={reviews.failed} />],
    ["Как заказать", <p key="o">Распив и полный флакон кладутся в корзину, заказ уходит менеджеру в Telegram. Доставка по Ташкенту.</p>],
  ];

  return (
    <motion.div role="dialog" aria-modal="true" aria-label={`${a.brand} ${a.name}`} className="no-scrollbar fixed inset-0 z-50 overflow-y-auto overflow-x-hidden overscroll-contain">
      <motion.div className="fixed inset-0 bg-night" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }} />
      <div className="relative mx-auto grid min-h-full max-w-[1100px] grid-cols-1 items-center gap-8 px-5 pt-16 pb-12 md:grid-cols-[1.05fr_1fr] md:gap-14">
        {/* сцена аромата — тихо и изящно: едва заметное сияние цвета аромата, тонкая золотая дуга, светлая ниша и отражение */}
        <div className="relative flex flex-col items-center justify-center md:h-[calc(100dvh-7rem)]">
          <div className="relative">
            {/* сияние: очень мягкое, цвет аромата едва угадывается */}
            <motion.span
              aria-hidden
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: 1.2, delay: 0.3 } }}
              exit={{ opacity: 0, transition: { duration: 0.2 } }}
              className="pointer-events-none absolute left-1/2 top-[44%] aspect-square h-[82%] -translate-x-1/2 -translate-y-1/2 rounded-full blur-[60px]"
              style={{ background: `radial-gradient(circle, ${aura} 0%, transparent 68%)`, opacity: 0.45 }}
            />
            {/* арка-ниша: волосяная золотая линия, сверху — полукруг, как витринная ниша бутика */}
            <motion.svg
              aria-hidden
              viewBox="0 0 200 300"
              preserveAspectRatio="none"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: 1, delay: 0.35 } }}
              exit={{ opacity: 0, transition: { duration: 0.2 } }}
              className="pointer-events-none absolute left-1/2 top-[-4%] h-[100%] w-[112%] -translate-x-1/2 overflow-visible"
            >
              <path
                d="M8,300 L8,100 A92,92 0 0 1 192,100 L192,300"
                fill="none"
                stroke="var(--color-gold)"
                strokeOpacity="0.5"
                strokeWidth="0.6"
                vectorEffect="non-scaling-stroke"
              />
            </motion.svg>

            <motion.div
              layoutId={`shelf-${a.slug}`}
              transition={SPRING}
              className="relative z-10 aspect-[2/3] h-[42vh] cursor-grab touch-none select-none active:cursor-grabbing md:h-[56vh]"
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
            >
              <TurnableBottle a={a} spin={spin} priority />
            </motion.div>

            {/* отражение флакона на глянцевом полу, быстро тает */}
            <motion.div
              aria-hidden
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.14, transition: { duration: 0.8, delay: 0.5 } }}
              exit={{ opacity: 0, transition: { duration: 0.15 } }}
              className="refl-page pointer-events-none absolute left-0 top-full h-[16%] w-full -scale-y-100 overflow-hidden"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- то же фото, отражённое */}
              <img src={img(a.slug, "front")} alt="" draggable={false} className="absolute bottom-0 left-0 h-[625%] w-full object-contain object-bottom" />
            </motion.div>
            {/* пол: тонкая линия и мягкая тень под флаконом */}
            <span aria-hidden className="pointer-events-none absolute bottom-0 left-1/2 h-[3%] w-[64%] -translate-x-1/2 translate-y-1/2 rounded-[50%] bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--color-ink)_20%,transparent),transparent)]" />
            <span aria-hidden className="pointer-events-none absolute bottom-0 left-1/2 h-px w-[150%] -translate-x-1/2 bg-[linear-gradient(to_right,transparent,color-mix(in_srgb,var(--color-gold)_55%,transparent),transparent)]" />
          </div>

        </div>

        {/* правая часть — тихий «паспорт» аромата: строки проявляются по очереди из лёгкой дымки, золотые линии прочерчиваются */}
        <motion.div variants={pageList} initial="hidden" animate="show" exit="hidden" className="relative z-20 flex flex-col">
          <motion.button
            variants={pageItem}
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="group -ml-1 mb-8 inline-flex min-h-11 items-center gap-2 self-start px-1 text-[11px] font-medium uppercase tracking-[0.26em] text-soft transition-colors hover:text-ink"
          >
            <ChevronLeft className="size-4 transition-transform duration-300 group-hover:-translate-x-1" strokeWidth={1.5} /> Ко всем ароматам
          </motion.button>
          <ShareButton a={a} />

          <motion.div variants={pageItem} className="flex items-center justify-between gap-4">
            <p className="text-[11px] font-medium uppercase tracking-[0.36em] text-gold">{a.brand}</p>
            {/* в избранное — страница /izbrannoe */}
            <FavHeart slug={a.slug} name={`${a.brand} ${a.name}`} className="-my-3" />
          </motion.div>
          <RevealText as="h2" text={a.name} inView={false} ink inkTime={3} delay={0.3} className="mt-3 font-serif text-[clamp(2.4rem,4.6vw,3.6rem)] font-normal leading-[1.02] tracking-[-0.01em]" />
          {(d?.conc || d) && (
            <motion.p variants={pageItem} className="mt-2 font-serif text-[17px] italic text-soft">
              {[d?.conc, d?.family.ru].filter(Boolean).join(" · ")}
            </motion.p>
          )}

          <motion.span variants={pageLine} aria-hidden className="mt-7 block h-px w-full origin-left bg-[linear-gradient(to_right,var(--color-gold),color-mix(in_srgb,var(--color-gold)_10%,transparent))] opacity-60" />

          <motion.p variants={pageItem} className="mt-6 max-w-[50ch] font-serif text-[18px] italic leading-relaxed text-ink/90">
            {a.description.ru}
          </motion.p>

          {variant && (
            <>
              {/* объём — строки, а не кнопки: выбранная подчёркнута золотом, подчёркивание переезжает */}
              <motion.div variants={pageItem} role="radiogroup" aria-label="Что заказать" className="mt-9 flex flex-wrap gap-x-8 gap-y-3">
                {variants.map((x, i) => {
                  const on = i === v;
                  return (
                    <button
                      key={x.label}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setV(i)}
                      className={`relative pb-2 text-left transition-colors duration-300 ${on ? "text-ink" : "text-soft hover:text-ink"}`}
                    >
                      <span className="block text-[10px] font-medium uppercase tracking-[0.26em]">{x.title}</span>
                      <span className="mt-1 block font-serif text-[22px] tabular-nums">{x.price()}</span>
                      {on && <motion.span layoutId={`vol-line-${a.slug}`} className="absolute inset-x-0 bottom-0 h-px bg-gold" transition={{ type: "spring", bounce: 0.15, duration: 0.5 }} />}
                    </button>
                  );
                })}
              </motion.div>

              <motion.div variants={pageItem} className="mt-8 flex items-center gap-5">
                <div className="flex items-center gap-1 text-ink" aria-label="Количество">
                  <button type="button" aria-label="Меньше" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty === 1} className="grid size-10 place-items-center rounded-full text-ink/70 transition-colors hover:text-ink disabled:text-ink/20">
                    <Minus className="size-4" strokeWidth={1.4} />
                  </button>
                  <span className="w-6 text-center font-serif text-[20px] tabular-nums" aria-live="polite">
                    {qty}
                  </span>
                  <button type="button" aria-label="Больше" onClick={() => setQty((q) => Math.min(9, q + 1))} className="grid size-10 place-items-center rounded-full text-ink/70 transition-colors hover:text-ink">
                    <Plus className="size-4" strokeWidth={1.4} />
                  </button>
                </div>
                {a.soldOut && !inCart ? (
                  <a
                    href={TG}
                    target="_blank"
                    rel="noopener"
                    className="inline-flex h-[52px] flex-1 items-center justify-center rounded-full text-[11px] font-medium uppercase tracking-[0.24em] text-soft ring-1 ring-ink/15 transition-colors hover:text-ink"
                  >
                    Нет в наличии · спросить
                  </a>
                ) : (
                <button
                  type="button"
                  onClick={add}
                  className={`group relative h-[52px] flex-1 overflow-hidden rounded-full text-[11px] font-medium uppercase tracking-[0.28em] transition-[color,box-shadow] duration-500 ${
                    inCart ? "text-gold ring-1 ring-gold/60" : "bg-ink text-night hover:text-ink"
                  }`}
                >
                  {/* золото заливает кнопку снизу при наведении */}
                  {!inCart && <span aria-hidden className="absolute inset-0 translate-y-full bg-[linear-gradient(180deg,#d4b072,#a57d3c)] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-y-0" />}
                  <span className="relative" aria-live="polite">
                    {inCart ? "В корзине · открыть" : `В корзину · ${variant.price(qty)}`}
                  </span>
                </button>
                )}
              </motion.div>
            </>
          )}
          {a.bottle && !bottleIsOption(a) && (
            <motion.p variants={pageItem} className="mt-5 font-serif text-[15px] italic text-soft">
              Полный флакон — <span className="not-italic text-ink/85">{a.bottle}</span>
            </motion.p>
          )}

          {/* разделы: заголовки шрифтом Times, тонкие линии, плюс превращается в минус */}
          <motion.div variants={pageItem} className="mt-10">
            {sections.map(([title, body]) => {
              const isOpen = section === title;
              return (
                <div key={title} className="border-t border-ink/10 last:border-b">
                  <button type="button" aria-expanded={isOpen} onClick={() => setSection(isOpen ? null : title)} className="flex min-h-14 w-full items-center justify-between py-3 text-left font-serif text-[19px]">
                    <span>
                      {title}
                      {title === "Отзывы" && reviews.list?.length ? <span className="ml-2 text-[15px] tabular-nums text-soft">{reviews.list.length}</span> : null}
                    </span>
                    <span aria-hidden className="relative size-3.5">
                      <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-ink/60" />
                      <span className={`absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-ink/60 transition-transform duration-500 ${isOpen ? "scale-y-0" : ""}`} />
                    </span>
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={SPRING} className="overflow-hidden">
                        <div className="pb-6 text-[15px] leading-relaxed text-ink/80">{body}</div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </motion.div>
        </motion.div>
      </div>
    </motion.div>
  );
}

export default PerfumeShelf;

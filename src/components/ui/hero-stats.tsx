"use client";

import { animate, motion, useMotionValue, useReducedMotion, useTransform, type MotionValue } from "framer-motion";
import { useEffect } from "react";

/**
 * Цифры первого экрана: число набегает от нуля, цифры — золотая фольга с бликом (.mdm-foil),
 * линия над ними прорисовывается слева направо, в середине загорается ромб; между колонками — золотые ромбы
 * на тающей волосяной линии (как «надпись между линиями» в PRINTER-DESIGN.md).
 */
const EASE = [0.22, 1, 0.36, 1] as const;

function useCount(to: number, delay: number, reduce: boolean | null) {
  const v = useMotionValue(reduce ? to : 0);
  useEffect(() => {
    if (reduce) {
      v.set(to);
      return;
    }
    const c = animate(v, to, { duration: 1.8, delay, ease: [0.16, 1, 0.3, 1] });
    return () => c.stop();
  }, [v, to, delay, reduce]);
  return useTransform(v, (x) => Math.round(x));
}

function Num({ value }: { value: MotionValue<number> }) {
  return <motion.span>{value}</motion.span>;
}

function Diamond({ className = "", delay = 0 }: { className?: string; delay?: number }) {
  return (
    <motion.span
      aria-hidden
      initial={{ opacity: 0, scale: 0, rotate: 45 }}
      animate={{ opacity: 1, scale: 1, rotate: 45 }}
      transition={{ duration: 0.6, ease: EASE, delay }}
      className={`block size-[7px] border border-gold/70 bg-night shadow-[0_0_10px_rgb(214_179_111/0.55)] ${className}`}
    />
  );
}

export function HeroStats({ count, brands, delay = 0.6 }: { count: number; brands: number; delay?: number }) {
  const reduce = useReducedMotion();
  const a = useCount(count, delay + 0.5, reduce);
  const b = useCount(brands, delay + 0.7, reduce);
  const c5 = useCount(5, delay + 0.9, reduce);
  const c10 = useCount(10, delay + 0.9, reduce);

  const items: [React.ReactNode, string][] = [
    [<Num key="a" value={a} />, "ароматов"],
    [<Num key="b" value={b} />, "брендов"],
    [
      <span key="c">
        <Num value={c5} />
        <span className="px-[0.18em]">·</span>
        <Num value={c10} />
      </span>,
      "мл распив",
    ],
  ];

  return (
    <div className="mx-auto mt-12 max-w-[32rem] lg:mx-0">
      {/* линия-орнамент: прорисовывается, в середине — ромб */}
      <div className="relative flex items-center">
        <motion.span
          aria-hidden
          initial={{ scaleX: reduce ? 1 : 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 1.4, ease: EASE, delay }}
          className="block h-px flex-1 origin-left bg-[linear-gradient(90deg,transparent,var(--color-gold)_18%,var(--color-gold)_82%,transparent)] opacity-50"
        />
        <Diamond className="absolute left-1/2 -translate-x-1/2" delay={delay + 0.8} />
      </div>

      <dl className="grid grid-cols-3 pt-7">
        {items.map(([n, l], i) => (
          <motion.div
            key={l}
            initial={{ opacity: 0, y: reduce ? 0 : 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.9, ease: EASE, delay: delay + 0.35 + i * 0.15 }}
            className="group relative px-2 text-center first:pl-0 lg:px-6 lg:text-left lg:first:pl-0"
          >
            {/* разделитель: тающая золотая линия с ромбом посередине */}
            {i > 0 && (
              <span aria-hidden className="absolute inset-y-0 left-0 flex w-px flex-col items-center justify-center">
                <span className="block w-px flex-1 bg-[linear-gradient(to_bottom,transparent,rgb(169_131_56/0.45))]" />
                <Diamond className="my-1.5 shrink-0" delay={delay + 1 + i * 0.1} />
                <span className="block w-px flex-1 bg-[linear-gradient(to_top,transparent,rgb(169_131_56/0.45))]" />
              </span>
            )}
            <dt className="sr-only">{l}</dt>
            <dd
              className="mdm-foil inline-block font-serif text-[clamp(2.3rem,3.8vw,3.1rem)] italic leading-none tabular-nums transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-1"
              style={{ animationDelay: `${i * 0.6}s` }}
            >
              {n}
            </dd>
            <dd className="mt-3 text-[11px] font-medium uppercase tracking-[0.24em] text-soft transition-colors duration-500 group-hover:text-gold">{l}</dd>
          </motion.div>
        ))}
      </dl>
    </div>
  );
}

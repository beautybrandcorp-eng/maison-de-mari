"use client";

import { GlassRing, type GlassRingEvents, type RingSpec } from "./glass-showcase/glass-ring";
import { PHOTO_BOTTLES } from "@/data/photo-bottles";

/**
 * Витрина в арке на главной — тот же стол, что на /vitrina (тот же порядок флаконов), в режиме hero.
 * Модуль грузится отдельно (import() из HomeHero): three.js и данные флаконов не утяжеляют первый экран.
 */
const FIRST = ["clive-christian-out-of-the-blue", "clive-christian-uncovered"];
const RING: RingSpec[] = [
  ...FIRST.flatMap((slug) => PHOTO_BOTTLES.filter((p) => p.slug === slug).map((photo) => ({ photo }))),
  ...PHOTO_BOTTLES.filter((p) => !FIRST.includes(p.slug)).map((photo) => ({ photo })),
];
const slugOf = (s: RingSpec) => ("photo" in s ? s.photo.slug : s.slug);

/** флаконы стола без скрытых и удалённых в админке; slugs[i] — аромат i-го флакона (для перехода на его страницу) */
export function heroRing(hidden: ReadonlySet<string>) {
  const ring = RING.filter((s) => !hidden.has(slugOf(s)));
  return { ring, slugs: ring.map(slugOf) };
}

export function mountHeroRing(host: HTMLElement, ring: RingSpec[], ev: GlassRingEvents, base: string, lite: boolean) {
  return new GlassRing(host, ring, ev, base, lite, true);
}

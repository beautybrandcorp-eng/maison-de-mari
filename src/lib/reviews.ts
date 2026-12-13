"use client";

import { useCallback, useEffect, useState } from "react";
import { rest, supabaseEnabled } from "./supabase";

/**
 * Отзывы об ароматах (таблица mdm_reviews, supabase/mdm.sql). Покупатель пишет отзыв — он уходит «на проверку»;
 * на сайте видны только те, что сотрудница опубликовала в админке (раздел «Отзывы»).
 * Базы нет (ключи не заданы) — список пустой, а отзыв уходит сообщением в Telegram бутика.
 */
export type SiteReview = { id: string; created_at: string; name: string; rating: number; text: string };

export const reviewsEnabled = supabaseEnabled;

export function fetchReviews(slug: string) {
  return rest<SiteReview[]>(
    `mdm_reviews?select=id,created_at,name,rating,text&slug=eq.${encodeURIComponent(slug)}&status=eq.approved&order=created_at.desc&limit=50`,
  );
}

export function submitReview(r: { slug: string; name: string; rating: number; text: string }) {
  return rest("mdm_reviews", {
    method: "POST",
    body: JSON.stringify({ ...r, status: "pending" }),
    headers: { Prefer: "return=minimal" },
  });
}

/** опубликованные отзывы аромата: null — ещё грузятся */
export function useReviews(slug: string) {
  const [list, setList] = useState<SiteReview[] | null>(reviewsEnabled ? null : []);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    if (!reviewsEnabled) return;
    fetchReviews(slug)
      .then((l) => {
        setList(l ?? []);
        setFailed(false);
      })
      .catch(() => {
        setList([]);
        setFailed(true);
      });
  }, [slug]);
  useEffect(load, [load]);
  return { list, failed };
}

export const reviewWord = (n: number) => {
  const a = n % 10;
  const h = n % 100;
  if (a === 1 && h !== 11) return "отзыв";
  if (a >= 2 && a <= 4 && (h < 12 || h > 14)) return "отзыва";
  return "отзывов";
};

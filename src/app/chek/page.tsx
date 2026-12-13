import type { Metadata } from "next";
import { ReceiptView } from "@/components/ui/receipt-view";

export const metadata: Metadata = { title: "Чек — Maison De Mari", robots: { index: false, follow: false } };

/** Чек заказа: данные в ссылке из QR-кода (#…), страница одна для всех чеков; без ссылки — «Мои чеки» */
export default function ReceiptPage() {
  return (
    <main id="main" tabIndex={-1} className="px-5 pb-24 pt-28 outline-none sm:pt-36">
      <ReceiptView />
    </main>
  );
}

import type { Metadata, Viewport } from "next";
import { AdminApp } from "@/components/admin/admin-app";
import "./admin.css";

export const metadata: Metadata = {
  title: "Админка — Maison De Mari",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#15100d" };

/** админка: на весь экран поверх сайта (шапка, снег и фон на /admin скрыты); тема — как у админки BeautyBrand */
export default function AdminPage() {
  return (
    <>
      {/* светлая тема, если её выбрали раньше, — до первой отрисовки, без вспышки */}
      <script
        dangerouslySetInnerHTML={{
          __html: `try{if(localStorage.getItem("admin-theme")==="light")document.documentElement.dataset.adminTheme="light"}catch(e){}`,
        }}
      />
      <AdminApp />
    </>
  );
}

"use client";

import { useState } from "react";
import { when, type Api, type PasswordRequest } from "./data";
import { Avatar, STAFF, useMe } from "./staff";

/**
 * «Мой аккаунт»: смена своего пароля (старый + новый).
 * Администратор здесь же видит просьбы «Забыли пароль?» и ставит сотрудницам новые пароли:
 * на логины @maisondemari.uz письма не приходят, поэтому сброс по почте невозможен.
 */

const MIN = 8;

/** пароль без похожих знаков (0/O, 1/l/I) — удобно продиктовать */
function makePassword() {
  const abc = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const s = Array.from(crypto.getRandomValues(new Uint32Array(10)), (n) => abc[n % abc.length]).join("");
  return `${s.slice(0, 5)}-${s.slice(5)}`;
}

/** родительный падеж для «пароль для …»: Королева → Королевы, Арина → Арины, Мари — не склоняется */
const forName = (name: string) => (/[кгхжшчщ]а$/.test(name) ? `${name.slice(0, -1)}и` : name.endsWith("а") ? `${name.slice(0, -1)}ы` : name);

export function Account({ api, owner, requests, onRequests }: { api: Api; owner: boolean; requests: PasswordRequest[]; onRequests: (r: PasswordRequest[]) => void }) {
  return (
    <>
      <div className="mb-6">
        <h1 className="font-display text-3xl font-medium sm:text-4xl">Мой аккаунт</h1>
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <ChangePassword api={api} />
        {owner ? (
          <StaffPasswords api={api} requests={requests} onRequests={onRequests} />
        ) : (
          <p className="a-panel px-5 py-4 text-sm leading-relaxed text-[var(--a-muted)]">
            Забудете пароль — на экране входа нажмите «Забыли пароль?». Администратор увидит просьбу и поставит вам новый пароль.
          </p>
        )}
      </div>
    </>
  );
}

function ChangePassword({ api }: { api: Api }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setDone("");
    if (!current) return setErr("Введите текущий пароль.");
    if (next.length < MIN) return setErr(`Новый пароль — не короче ${MIN} знаков.`);
    if (next !== again) return setErr("Новые пароли не совпадают.");
    if (next === current) return setErr("Новый пароль должен отличаться от старого.");
    setErr("");
    setBusy(true);
    try {
      await api.changePassword(current, next);
      setCurrent("");
      setNext("");
      setAgain("");
      setDone("Пароль изменён. В следующий раз входите с новым паролем.");
    } catch (e) {
      const code = e instanceof Error ? e.message : "";
      setErr(
        code === "wrong"
          ? "Текущий пароль неверный."
          : code === "same_password"
            ? "Новый пароль должен отличаться от старого."
            : code === "weak_password"
              ? "Пароль слишком простой — добавьте цифры и большие буквы."
              : code === "reauthentication_needed"
                ? "Supabase просит войти заново: нажмите «Выйти», войдите и повторите."
                : code === "no_database"
                  ? "Сменить пароль можно будет после подключения базы. Пока действует выданный пароль."
                  : "Не получилось — проверьте интернет и попробуйте ещё раз.",
      );
    } finally {
      setBusy(false);
    }
  }

  const type = show ? "text" : "password";
  return (
    <form onSubmit={submit} noValidate className="a-panel grid gap-4 p-5 sm:p-6">
      <h2 className="font-display text-xl">Сменить пароль</h2>
      <div>
        <label htmlFor="pw-current" className="mb-1.5 block text-sm font-medium">
          Текущий пароль
        </label>
        <input id="pw-current" type={type} autoComplete="current-password" className="a-input" value={current} onChange={(e) => setCurrent(e.target.value)} />
      </div>
      <div>
        <label htmlFor="pw-next" className="mb-1.5 block text-sm font-medium">
          Новый пароль
        </label>
        <input id="pw-next" type={type} autoComplete="new-password" aria-describedby="pw-hint" className="a-input" value={next} onChange={(e) => setNext(e.target.value)} />
        <p id="pw-hint" className="mt-1.5 text-xs text-[var(--a-muted)]">
          Не короче {MIN} знаков. Лучше с цифрами и большими буквами.
        </p>
      </div>
      <div>
        <label htmlFor="pw-again" className="mb-1.5 block text-sm font-medium">
          Повторите новый пароль
        </label>
        <input id="pw-again" type={type} autoComplete="new-password" className="a-input" value={again} onChange={(e) => setAgain(e.target.value)} />
      </div>
      <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-sm">
        <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} className="size-4 accent-[var(--a-gold)]" />
        Показать пароли
      </label>
      {err ? (
        <p role="alert" className="text-sm text-[var(--a-rose)]">
          {err}
        </p>
      ) : null}
      {done ? (
        <p role="status" className="text-sm text-[var(--a-green)]">
          {done}
        </p>
      ) : null}
      <div>
        <button type="submit" disabled={busy} className="a-btn a-btn-gold">
          {busy ? "Меняем…" : "Сменить пароль"}
        </button>
      </div>
    </form>
  );
}

function StaffPasswords({ api, requests, onRequests }: { api: Api; requests: PasswordRequest[]; onRequests: (r: PasswordRequest[]) => void }) {
  const me = useMe();
  const [open, setOpen] = useState<string | null>(null);
  const [pwd, setPwd] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<{ name: string; pwd: string } | null>(null);
  const staff = STAFF.filter((s) => s.name !== me);

  const start = (name: string) => {
    setOpen(name);
    setPwd(makePassword());
    setErr("");
    setDone(null);
  };

  async function save(name: string) {
    if (pwd.length < MIN) return setErr(`Пароль — не короче ${MIN} знаков.`);
    setErr("");
    setBusy(true);
    try {
      await api.setPassword(name, pwd);
      onRequests(requests.filter((q) => q.name !== name));
      setDone({ name, pwd });
      setOpen(null);
    } catch (e) {
      setErr(
        String(e).includes("only owner")
          ? "Ставить пароли может только администратор."
          : String(e).includes("no_database")
            ? "Поставить новый пароль можно будет после подключения базы."
            : "Не сохранилось — проверьте интернет и попробуйте ещё раз.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="a-panel p-5 sm:p-6" aria-labelledby="staff-pw-title">
      <h2 id="staff-pw-title" className="font-display text-xl">
        Пароли сотрудниц
      </h2>
      <p className="mt-1 text-sm text-[var(--a-muted)]">Забыла пароль — поставьте новый и передайте его лично. Потом она сможет сменить его здесь, в «Мой аккаунт».</p>

      {done ? (
        <p role="status" className="mt-4 rounded-xl border border-[var(--a-line-strong)] px-4 py-3 text-sm">
          Новый пароль для {forName(done.name)}: <strong className="a-num select-all font-semibold text-[var(--a-gold)]">{done.pwd}</strong>
        </p>
      ) : null}

      <ul className="mt-4 divide-y divide-[var(--a-line)]">
        {staff.map((s) => {
          const req = requests.find((q) => q.name === s.name);
          return (
            <li key={s.name} className="py-3.5">
              <div className="flex flex-wrap items-center gap-3">
                <Avatar name={s.name} size={36} />
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{s.name}</p>
                  <p className="text-xs text-[var(--a-muted)]">{s.role}</p>
                  {req ? (
                    <span className="a-chip mt-1.5" style={{ color: "var(--a-gold)", background: "color-mix(in srgb, currentColor 13%, transparent)" }}>
                      Просит новый пароль · {when(req.created_at)}
                    </span>
                  ) : null}
                </div>
                {open !== s.name ? (
                  <button type="button" className={`a-btn ${req ? "a-btn-gold" : "a-btn-line"}`} onClick={() => start(s.name)}>
                    Поставить новый пароль
                  </button>
                ) : null}
              </div>
              {open === s.name ? (
                <div className="mt-3 grid gap-2">
                  <label htmlFor={`pw-${s.name}`} className="text-sm font-medium">
                    Новый пароль для {forName(s.name)}
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <input
                      id={`pw-${s.name}`}
                      type="text"
                      autoComplete="off"
                      spellCheck={false}
                      className="a-input a-num min-w-0 flex-1"
                      value={pwd}
                      onChange={(e) => setPwd(e.target.value)}
                    />
                    <button type="button" className="a-btn a-btn-line" onClick={() => setPwd(makePassword())}>
                      Другой
                    </button>
                  </div>
                  {err ? (
                    <p role="alert" className="text-sm text-[var(--a-rose)]">
                      {err}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap justify-end gap-2">
                    <button type="button" className="a-btn a-btn-quiet" onClick={() => setOpen(null)}>
                      Отмена
                    </button>
                    <button type="button" disabled={busy} className="a-btn a-btn-gold" onClick={() => save(s.name)}>
                      {busy ? "Сохраняем…" : "Сохранить пароль"}
                    </button>
                  </div>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * Вкладка открыта до обновления сайта: при переходе браузер просит файлы старой версии, которых на хостинге уже нет,
 * и страница падает. Лечится одной полной перезагрузкой — её делают страницы ошибки (app/error.tsx, app/global-error.tsx).
 * Не чаще раза в 30 секунд: если ошибка настоящая, перезагрузка не пойдёт по кругу, а покажется экран ошибки.
 */
const KEY = "mdm-auto-reload";

export function canAutoReload() {
  try {
    return Date.now() - Number(sessionStorage.getItem(KEY) || 0) > 30_000;
  } catch {
    return false;
  }
}

export function autoReload() {
  try {
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    /* без хранилища — просто перезагрузка */
  }
  location.reload();
}

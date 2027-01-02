const KEY = 'orrery-last-visit';
const LONG_AWAY = 14 * 24 * 60 * 60 * 1000;

/** Notes a visit. Returns whether it is the first one, or the first after 14 days, when the hint is due. */
export function visit(
  now = Date.now(),
  storage: () => Pick<Storage, 'getItem' | 'setItem'> = () => localStorage,
) {
  try {
    const last = Number(storage().getItem(KEY));
    storage().setItem(KEY, String(now));
    return !last || now - last >= LONG_AWAY;
  } catch {
    return true;
  }
}

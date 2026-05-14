/**
 * 검색 이력 - localStorage 기반
 *  - 최대 20개 보관, 같은 PNU는 최신만 유지
 */

const KEY = "searchHistory";
const MAX = 20;

export async function addHistory(entry) {
  const list = await getHistory();
  const filtered = list.filter((it) => it.pnu !== entry.pnu);
  filtered.unshift({
    pnu: entry.pnu,
    addr: entry.addr,
    juso: entry.juso,
    timestamp: Date.now(),
  });
  const trimmed = filtered.slice(0, MAX);
  try {
    localStorage.setItem(KEY, JSON.stringify(trimmed));
  } catch (e) {
    console.warn("localStorage 저장 실패:", e);
  }
  return trimmed;
}

export async function getHistory() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export async function clearHistory() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}

export function formatHistoryDate(ts) {
  if (!ts) return "";
  const d = new Date(ts);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const h = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${m}/${day} ${h}:${min}`;
}

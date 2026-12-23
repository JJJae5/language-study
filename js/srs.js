// 간격 반복 (라이트너 상자 방식)
// 상자 0~6, 맞히면 한 칸 위로, 틀리면 1번 상자로. 상자마다 다음 복습까지의 날짜.
export const INTERVALS = [0, 1, 2, 4, 7, 15, 30];
export const MASTER_BOX = 4; // 이 상자 이상이면 "외웠어요"

export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const dayNum = s => { const [y, m, d] = s.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
const numDay = n => new Date(n * 864e5).toISOString().slice(0, 10);

// ok: 맞혔는지. srs=false면 하루 기록만 남기고 복습 일정은 건드리지 않음.
// 복습 날짜가 아직 안 된 글자를 맞히면 상자를 올리지 않는다 (같은 날 여러 번 풀어도 "외움"이 부풀지 않게).
export function grade(state, id, ok, srs = true) {
  const first = !state.items[id];
  const it = state.items[id] || { b: 0, r: 0, w: 0 };
  if (srs) {
    const due = first || !it.d || it.d <= today();
    const b = !ok ? 1 : due ? Math.min((it.b || 0) + 1, INTERVALS.length - 1) : (it.b || 0);
    state.items[id] = {
      b, r: (it.r || 0) + (ok ? 1 : 0), w: (it.w || 0) + (ok ? 0 : 1),
      d: ok && !due ? it.d : numDay(dayNum(today()) + INTERVALS[b]), t: Date.now(),
    };
  }
  const t = today();
  if (!state.days.includes(t)) state.days.push(t);
  // 하루 기록: 푼 문제 q, 맞힌 문제 r, 처음 본 글자 n
  const log = state.log || (state.log = {});
  const g = log[t] || (log[t] = { q: 0, r: 0, n: 0 });
  g.q++; if (ok) g.r++; if (first) g.n++;
}

export const addDays = (s, n) => numDay(dayNum(s) + n);

export const isDue = (it) => it && it.d && it.d <= today();
export const level = (it) => !it ? 'new' : it.b >= MASTER_BOX ? 'master' : 'learning';

export function streak(days) {
  const set = new Set(days);
  let n = 0, d = dayNum(today());
  if (!set.has(numDay(d))) d -= 1; // 오늘 아직 안 했으면 어제부터 센다
  while (set.has(numDay(d))) { n++; d--; }
  return n;
}

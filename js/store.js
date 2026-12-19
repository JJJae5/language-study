// 진도 저장소.
// - 언제나 이 기기(localStorage)에 먼저 저장한다.
// - claude.ai에서 열면 계정의 비공개 저장공간(db: data/users/<id>/<key>)에도 저장해
//   폰과 PC에서 같은 진도를 이어서 본다.
// - 두 기기의 기록은 글자별 최신 시각(t) 기준으로 합친다.

const LS_PREFIX = 'langstudy:';

export function emptyState() {
  return { v: 1, items: {}, lessons: {}, days: [], log: {}, updated: 0 };
}

// 두 기록 합치기: 글자는 최신 것, 레슨·학습일은 합집합
export function merge(a, b) {
  const out = emptyState();
  const items = { ...(a.items || {}) };
  for (const [id, it] of Object.entries(b.items || {})) {
    if (!items[id] || (it.t || 0) > (items[id].t || 0)) items[id] = it;
  }
  out.items = items;
  out.lessons = { ...(a.lessons || {}), ...(b.lessons || {}) };
  out.days = [...new Set([...(a.days || []), ...(b.days || [])])].sort();
  // 하루 기록은 날짜·항목별로 큰 값
  const log = { ...(a.log || {}) };
  for (const [d, g] of Object.entries(b.log || {})) {
    const x = log[d] || {};
    log[d] = { q: Math.max(x.q || 0, g.q || 0), r: Math.max(x.r || 0, g.r || 0), n: Math.max(x.n || 0, g.n || 0) };
  }
  out.log = log;
  out.updated = Math.max(a.updated || 0, b.updated || 0);
  return out;
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function createStore(key, onChange) {
  let state = emptyState();
  let status = 'local'; // local | connecting | synced | saving | offline
  let doc = null, writing = false, again = false, timer = null;
  const statusFns = new Set();

  try {
    const raw = localStorage.getItem(LS_PREFIX + key);
    if (raw) state = merge(emptyState(), JSON.parse(raw));
  } catch { /* 저장소를 못 쓰는 브라우저: 메모리로만 */ }

  const setStatus = s => { status = s; statusFns.forEach(f => f(s)); };
  const saveLocal = () => { try { localStorage.setItem(LS_PREFIX + key, JSON.stringify(state)); } catch {} };

  async function flush() {
    if (!doc) return;
    if (writing) { again = true; return; }
    writing = true; setStatus('saving');
    try {
      const body = JSON.parse(JSON.stringify(state));
      await doc.set(body);
      setStatus('synced');
    } catch (e) {
      setStatus('offline');
    } finally {
      writing = false;
      if (again) { again = false; flush(); }
    }
  }
  const scheduleCloud = () => { clearTimeout(timer); timer = setTimeout(flush, 1200); };

  async function connect() {
    const use = window.claude && window.claude.use;
    if (!use) return;
    setStatus('connecting');
    const [db, user] = await Promise.all([use('db'), use('user')]).catch(() => [null, null]);
    const id = user ? await user.id().catch(() => null) : null;
    if (!db || !id) { setStatus('local'); return; }
    let ref;
    try { ref = db.doc(`data/users/${id}/${key}`); } catch { setStatus('local'); return; }
    const wait = setTimeout(() => { if (status === 'connecting') setStatus('offline'); }, 10000);
    ref.onSnapshot(snap => {
      if (snap.metadata.hasPendingWrites) return;
      const remote = snap.exists ? snap.data() : null;
      if (snap.metadata.fromCache && !remote) return; // 아직 확인 안 됨: 비어 있다고 단정하지 않기
      if (!snap.metadata.fromCache) clearTimeout(wait);
      const merged = remote ? merge(state, remote) : state;
      const changed = !same(merged, state);
      state = merged;
      if (changed) { saveLocal(); onChange && onChange(state); }
      if (!snap.metadata.fromCache) {
        doc = ref;
        // 이 기기에만 있던 기록이 있으면 올려 둔다 (합친 결과가 같아지면 멈춤)
        if (remote ? !same(merged, remote) : state.updated > 0) scheduleCloud();
        else if (status !== 'saving') setStatus('synced');
      }
    }, () => { clearTimeout(wait); setStatus('offline'); });
  }

  return {
    get: () => state,
    status: () => status,
    onStatus: f => { statusFns.add(f); f(status); },
    // 상태를 바꾸는 함수를 받아 저장
    update(fn) {
      fn(state);
      state.updated = Date.now();
      saveLocal();
      scheduleCloud();
    },
    reset() { state = emptyState(); state.updated = Date.now(); saveLocal(); scheduleCloud(); onChange && onChange(state); },
    connect,
  };
}

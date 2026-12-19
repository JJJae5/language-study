import { GROUPS, ITEMS, SCRIPTS, KIND_NAME, groupsOf } from './data/ja-kana.js';
import { LANGS, langById } from './data/languages.js';
import { createStore } from './store.js';
import { grade, isDue, level, streak, today, addDays, MASTER_BOX } from './srs.js';
import { speak } from './speech.js';

{
const $ = s => document.querySelector(s);
const main = $('#main'), sheet = $('#sheet'), crumb = $('#crumb');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const pad = n => String(n).padStart(2, '0');

let session = null; // 수업·퀴즈 진행 중에는 다른 기기 동기화로 화면을 다시 그리지 않음
const store = createStore('ja-kana', () => { if (!session) route(); });
const SYNC = { local: '이 기기에 저장', connecting: '연결 중', synced: '폰·PC 동기화됨', saving: '저장 중', offline: '이 기기에만 저장됨' };
store.onStatus(s => { const el = $('#sync'); el.textContent = SYNC[s] || s; el.dataset.s = s; });
store.connect();

// 고른 언어 기억 (이 기기)
let lang = 'ja';
try { const l = localStorage.getItem('langstudy:lang'); if (langById(l)?.ready) lang = l; } catch {}

// ---------- 진도 계산 ----------
const st = () => store.get();
const itemsOf = s => Object.values(ITEMS).filter(i => !s || i.script === s);
const learnedIds = s => itemsOf(s).filter(i => st().items[i.id] || st().lessons[i.group]).map(i => i.id);
const dueIds = () => Object.keys(st().items).filter(id => ITEMS[id] && isDue(st().items[id]));
const dueOn = day => Object.entries(st().items).filter(([id, it]) => ITEMS[id] && it.d && it.d <= day).length;
const nextGroup = () => GROUPS.find(g => !st().lessons[g.id]);
const lessonNo = g => GROUPS.indexOf(g) + 1;
const doneLessons = () => GROUPS.filter(g => st().lessons[g.id]).length;
const countLv = s => { const c = { master: 0, learning: 0, new: 0 }; for (const i of itemsOf(s)) c[level(st().items[i.id])]++; return c; };
function stageProgress(stage) {
  if (!stage.ready) return 0;
  return pct(doneLessons(), GROUPS.length);
}

// ---------- 라우터 ----------
const ROUTES = { home, ja: course, 'ja-chart': chart, 'ja-quiz': quiz };
function route() {
  const r = location.hash.slice(1);
  const name = ROUTES[r] ? r : 'home';
  session = null;
  closeSheet();
  ROUTES[name]();
  window.scrollTo(0, 0);
}
addEventListener('hashchange', route);
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]');
  if (a && a.getAttribute('href') === (location.hash || '#home')) { e.preventDefault(); route(); }
});
const setCrumb = parts => {
  crumb.innerHTML = parts.map(([t, h], i) => h && i < parts.length - 1 ? `<a href="${h}">${t}</a>` : `<span>${t}</span>`).join('<i>/</i>');
};

// ---------- 첫 화면: 언어 선택 + 대시보드 ----------
function home() {
  setCrumb([['홈']]);
  const d = new Date();
  const L = langById(lang);
  main.innerHTML = `
  <section class="intro">
    <p class="date">${d.getMonth() + 1}월 ${d.getDate()}일 ${DOW[d.getDay()]}요일</p>
    <h1>오늘도 조금씩.</h1>
  </section>
  <section>
    <h2 class="label">공부할 언어</h2>
    <div class="langs">${LANGS.map(l => {
      const on = l.id === lang;
      const p = l.ready ? pct(l.stages.reduce((a, s) => a + stageProgress(s), 0), l.stages.length * 100) : 0;
      return `<button class="lang ${on ? 'on' : ''}" data-l="${l.id}" ${l.ready ? '' : 'disabled'} aria-pressed="${on}">
        <span class="native">${esc(l.native)}</span>
        <span class="lname">${esc(l.name)}</span>
        <span class="lgoal">${l.ready ? `${esc(l.goal)} · 전체 과정 ${p}%` : '준비 중'}</span>
      </button>`;
    }).join('')}</div>
  </section>
  <section id="dash">${L.ready ? dashboard(L) : ''}</section>`;
  main.querySelectorAll('.lang').forEach(b => b.addEventListener('click', () => {
    lang = b.dataset.l;
    try { localStorage.setItem('langstudy:lang', lang); } catch {}
    home();
  }));
  $('#goReview')?.addEventListener('click', () => startReview());
}

function dashboard(L) {
  const t = today(), tm = addDays(t, 1);
  const log = (st().log || {})[t] || { q: 0, r: 0, n: 0 };
  const doneToday = GROUPS.filter(g => st().lessons[g.id] === t);
  const due = dueIds().length, ng = nextGroup();
  const dueTm = dueOn(tm);
  const minutes = Math.max(5, Math.round((ng ? 8 : 0) + dueTm * 0.15));
  const ch = countLv('h'), ck = countLv('k');
  const total = itemsOf().length, mastered = ch.master + ck.master;
  const week = [...Array(7)].map((_, i) => { const day = addDays(t, i - 6); return { day, q: ((st().log || {})[day] || {}).q || 0, on: st().days.includes(day) }; });
  const wmax = Math.max(10, ...week.map(w => w.q));
  const s1 = L.stages[0];
  return `
  <div class="dash-head">
    <div><h2>${esc(L.name)} 대시보드</h2><p class="muted">${esc(L.goal)}까지 · 지금 ${s1.no}단계 ${esc(s1.name)}</p></div>
    <a class="btn primary" href="#${L.id}">공부하러 가기<span aria-hidden="true">→</span></a>
  </div>
  <div class="dgrid">
    <article class="panel progress">
      <h3>진행률</h3>
      <div class="bignum">${stageProgress(s1)}<small>%</small></div>
      <p class="muted">${s1.no}단계 ${esc(s1.name)} · 끝낸 수업 ${doneLessons()} / ${GROUPS.length}</p>
      <ul class="stages">${L.stages.map(s => `<li class="${s.ready ? '' : 'soon'}">
        <span>${s.no}. ${esc(s.name)}</span>
        <span class="meter"><i style="width:${stageProgress(s)}%"></i></span>
        <span class="v">${s.ready ? stageProgress(s) + '%' : '준비 중'}</span></li>`).join('')}</ul>
      <p class="sub">외운 글자 <b>${mastered}</b> / ${total} <span class="muted">· 복습 날마다 ${MASTER_BOX}번 연달아 맞혀, 다음 복습이 일주일 뒤로 넘어간 글자</span></p>
    </article>
    <article class="panel">
      <h3>오늘 한 것</h3>
      ${log.q || doneToday.length ? `
      <dl class="facts">
        <div><dt>푼 문제</dt><dd>${log.q}<small>개</small></dd></div>
        <div><dt>정답률</dt><dd>${pct(log.r, log.q)}<small>%</small></dd></div>
        <div><dt>새로 본 글자</dt><dd>${log.n}<small>자</small></dd></div>
      </dl>
      ${doneToday.length ? `<p class="sub">끝낸 수업 · <span class="jp">${doneToday.map(g => esc(g.name)).join(', ')}</span></p>` : ''}`
      : `<p class="empty">아직 오늘 공부 기록이 없어요.</p>`}
      ${due ? `<button class="btn soft" id="goReview">오늘 복습 ${due}개 하기</button>` : log.q ? `<p class="okline">오늘 복습은 모두 끝났어요.</p>` : ''}
    </article>
    <article class="panel">
      <h3>내일 할 것</h3>
      <ul class="todo">
        <li><span>복습할 글자</span><b>${dueTm}개</b></li>
        <li><span>새 수업</span><b class="jp">${ng ? `${pad(lessonNo(ng))}. ${esc(ng.name)}` : '모두 완료'}</b></li>
        <li><span>예상 시간</span><b>${minutes}분 안팎</b></li>
      </ul>
    </article>
    <article class="panel wide">
      <h3>연속 학습 <b class="accent">${streak(st().days)}일</b></h3>
      <div class="week">${week.map(w => `<div class="${w.day === t ? 'today' : ''}">
        <span class="col"><i style="height:${Math.max(w.on ? 8 : 0, pct(w.q, wmax))}%"></i></span>
        <span class="dl">${DOW[new Date(w.day + 'T12:00').getDay()]}</span></div>`).join('')}</div>
      <p class="sub muted">최근 7일 푼 문제 수</p>
    </article>
  </div>`;
}

// ---------- 언어 화면: 커리큘럼 ----------
function courseNav(active) {
  const tabs = [['ja', '커리큘럼'], ['ja-chart', '문자표'], ['ja-quiz', '퀴즈']];
  return `<nav class="subnav">${tabs.map(([h, t]) => `<a href="#${h}" class="${h === active ? 'on' : ''}">${t}</a>`).join('')}</nav>`;
}

function course() {
  const L = langById('ja');
  setCrumb([['홈', '#home'], [L.name]]);
  const ng = nextGroup(), due = dueIds().length;
  main.innerHTML = `
  <section class="intro">
    <p class="date">${esc(L.native)} · ${esc(L.goal)} 과정</p>
    <h1>${esc(L.name)}</h1>
  </section>
  ${courseNav('ja')}
  <div class="continue">
    ${ng ? `<button class="next-card" id="goNext">
      <span class="muted">이어서 하기 · 수업 ${pad(lessonNo(ng))}</span>
      <span class="jp nm">${esc(ng.name)}</span>
      <span class="chars jp">${ng.items.slice(0, 5).map(id => ITEMS[id].char).join(' ')}</span>
      <span class="go">시작 →</span></button>` : `<div class="next-card"><span class="nm">1단계를 모두 마쳤어요</span><span class="muted">복습과 퀴즈로 다져요.</span></div>`}
    <button class="next-card side" id="goReview2" ${due ? '' : 'disabled'}>
      <span class="muted">오늘 복습</span><span class="nm">${due}개</span><span class="go">${due ? '복습 →' : '없어요'}</span></button>
  </div>
  <h2 class="label">커리큘럼</h2>
  <ol class="curri">${L.stages.map(s => `
    <li class="stage ${s.ready ? 'open' : 'soon'}">
      <div class="shead">
        <span class="no">${s.no}</span>
        <div><h3>${esc(s.name)}</h3><p class="muted">${esc(s.desc)}</p></div>
        <span class="tag ${s.ready ? '' : 'gray'}">${s.ready ? `${doneLessons()} / ${GROUPS.length} 수업` : '준비 중'}</span>
      </div>
      ${s.ready ? kanaLessons(ng) : `<ul class="plan">${s.plan.map(p => `<li>${esc(p)}</li>`).join('')}</ul>`}
    </li>`).join('')}</ol>`;
  $('#goNext')?.addEventListener('click', () => startLesson(ng));
  $('#goReview2')?.addEventListener('click', () => startReview());
  main.querySelectorAll('.lesson').forEach(b => b.addEventListener('click', () => startLesson(GROUPS.find(g => g.id === b.dataset.g))));
}

function kanaLessons(ng) {
  return ['h', 'k'].map(s => {
    const gs = groupsOf(s), done = gs.filter(g => st().lessons[g.id]).length;
    return `<div class="block">
      <h4>${SCRIPTS[s].name} <span class="muted">${done} / ${gs.length}</span></h4>
      ${['basic', 'daku', 'yoon'].map(k => `<p class="kind">${KIND_NAME[k]}</p>
      <ul class="lessons">${gs.filter(g => g.kind === k).map(g => {
        const done = st().lessons[g.id], next = ng && ng.id === g.id;
        return `<li><button class="lesson ${done ? 'done' : ''} ${next ? 'next' : ''}" data-g="${g.id}">
          <span class="n">${pad(lessonNo(g))}</span>
          <span class="t jp">${esc(g.name)}</span>
          <span class="c jp">${g.items.slice(0, k === 'yoon' ? 3 : 5).map(id => ITEMS[id].char).join(' ')}</span>
          <span class="s">${done ? '완료' : next ? '다음' : ''}</span></button></li>`;
      }).join('')}</ul>`).join('')}
    </div>`;
  }).join('');
}

// ---------- 문자표 ----------
let chartScript = 'h';
function chart() {
  setCrumb([['홈', '#home'], ['일본어', '#ja'], ['문자표']]);
  const groups = groupsOf(chartScript);
  const cell = id => {
    if (!id) return '<div class="cell gap"></div>';
    const it = ITEMS[id];
    return `<button class="cell ${level(st().items[id])}" data-id="${id}" aria-label="${it.char} ${it.ko}"><span class="jp">${it.char}</span><small>${it.ko}</small></button>`;
  };
  main.innerHTML = `
  <section class="intro"><p class="date">글자를 누르면 소리와 예시 단어가 나와요</p><h1>문자표</h1></section>
  ${courseNav('ja-chart')}
  <div class="toolbar">
    <div class="seg">${Object.values(SCRIPTS).map(s => `<button aria-pressed="${s.id === chartScript}" data-s="${s.id}">${s.name}</button>`).join('')}</div>
    <p class="legend"><span><i class="new"></i>아직</span><span><i class="learning"></i>익히는 중</span><span><i class="master"></i>외움</span></p>
  </div>
  ${['basic', 'daku', 'yoon'].map(k => `<h2 class="label">${KIND_NAME[k]}</h2><div class="grid ${k === 'yoon' ? 'y' : ''}">${
    groups.filter(g => g.kind === k).map(g => {
      let cells = g.cells;
      if (g.id.endsWith('-wa')) cells = [cells[0], null, null, null, cells[4], null, null, null, null, cells[5]];
      return cells.map(cell).join('');
    }).join('')}</div>`).join('')}`;
  main.querySelectorAll('.seg button').forEach(b => b.addEventListener('click', () => { chartScript = b.dataset.s; chart(); }));
  main.querySelectorAll('.cell[data-id]').forEach(b => b.addEventListener('click', () => openSheet(b.dataset.id)));
}

function detailHTML(it) {
  return `<div class="char jp">${it.char}</div>
    <div class="reading">${esc(it.ko)}<small>${esc(it.roma)}</small></div>
    ${it.note ? `<p class="note">${esc(it.note)}</p>` : ''}
    ${it.word ? `<div class="word"><div><span class="jp w">${esc(it.word[0])}</span> <span class="muted">${esc(it.word[1])}</span><br>${esc(it.word[2])}</div>
      <button class="btn ghost" data-say="${esc(it.word[0])}">단어 듣기</button></div>` : ''}`;
}
function bindSay(root) {
  root.querySelectorAll('[data-say]').forEach(b => b.addEventListener('click', async () => {
    if (!(await speak(b.dataset.say))) b.textContent = '소리 없음';
  }));
}
function openSheet(id) {
  const it = ITEMS[id], rec = st().items[id];
  sheet.innerHTML = `<div class="dialog" role="dialog" aria-modal="true" aria-label="${it.char}">
    ${detailHTML(it)}
    ${rec ? `<p class="muted small center">맞힘 ${rec.r} · 틀림 ${rec.w} · 다음 복습 ${rec.d <= today() ? '오늘' : rec.d.slice(5).replace('-', '/')}</p>` : ''}
    <div class="acts"><button class="btn primary" data-say="${it.char}">소리 듣기</button><button class="btn ghost" id="close">닫기</button></div></div>`;
  sheet.hidden = false;
  bindSay(sheet);
  $('#close').focus();
  $('#close').addEventListener('click', closeSheet);
  speak(it.char);
}
function closeSheet() { sheet.hidden = true; sheet.innerHTML = ''; }
sheet.addEventListener('click', e => { if (e.target === sheet) closeSheet(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && !sheet.hidden) closeSheet(); });

// ---------- 수업 ----------
function runnerTop(title, i, n, back) {
  return `<div class="rtop"><a class="btn ghost" href="${back}">닫기</a><span class="muted">${esc(title)}</span><span class="muted">${i} / ${n}</span></div>
    <div class="prog"><i style="width:${pct(i, n)}%"></i></div>`;
}
function startLesson(g) {
  setCrumb([['홈', '#home'], ['일본어', '#ja'], [`수업 ${pad(lessonNo(g))}`]]);
  const ids = g.items;
  let i = 0;
  session = { kind: 'lesson' };
  const show = () => {
    const it = ITEMS[ids[i]];
    main.innerHTML = `<div class="runner">
      ${runnerTop(g.name, i + 1, ids.length, '#ja')}
      <div class="card">${detailHTML(it)}<div class="acts"><button class="btn ghost" data-say="${it.char}">다시 듣기</button></div></div>
      <div class="rnav"><button class="btn ghost" id="prev" ${i ? '' : 'disabled'}>이전</button>
        <button class="btn primary" id="next">${i < ids.length - 1 ? '다음 글자' : '확인 퀴즈'}</button></div></div>`;
    bindSay(main);
    speak(it.char);
    $('#prev').addEventListener('click', () => { i--; show(); });
    $('#next').addEventListener('click', () => {
      if (i < ids.length - 1) { i++; show(); return; }
      const qs = shuffle([...ids.map(id => ({ id, mode: 'k2r' })), ...ids.map(id => ({ id, mode: 'r2k' }))]);
      startQuiz({ list: qs, title: `${g.name} 확인 퀴즈`, lesson: g.id });
    });
    $('#next').focus();
  };
  show();
}

// ---------- 퀴즈 ----------
const MODES = { k2r: '글자 보고 발음 고르기', r2k: '발음 보고 글자 고르기', listen: '듣고 글자 고르기', mix: '섞어서' };
let qPrefs = { script: 'h', pool: 'learned', mode: 'mix', n: '20' };
try { Object.assign(qPrefs, JSON.parse(localStorage.getItem('langstudy:qprefs') || '{}')); } catch {}

function startReview() {
  const ids = dueIds();
  if (ids.length) startQuiz({ ids, mode: 'mix', n: Math.min(30, ids.length), title: '오늘의 복습' });
}

function quiz() {
  setCrumb([['홈', '#home'], ['일본어', '#ja'], ['퀴즈']]);
  const chips = (name, opts) => `<div class="chips">${Object.entries(opts).map(([v, l]) =>
    `<label><input type="radio" name="${name}" id="q-${name}-${v}" value="${v}" ${qPrefs[name] === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>`;
  main.innerHTML = `
  <section class="intro"><p class="date">맞히고 틀린 기록이 복습 일정에 반영돼요</p><h1>퀴즈</h1></section>
  ${courseNav('ja-quiz')}
  <form class="form panel" id="qform">
    <fieldset><legend>문자</legend>${chips('script', { h: '히라가나', k: '가타카나', hk: '둘 다' })}</fieldset>
    <fieldset><legend>범위</legend>${chips('pool', { learned: '배운 글자', due: '복습할 글자', all: '전체' })}</fieldset>
    <fieldset><legend>방식</legend>${chips('mode', MODES)}</fieldset>
    <fieldset><legend>문제 수</legend>${chips('n', { 10: '10문제', 20: '20문제', 40: '40문제' })}</fieldset>
    <div class="formfoot"><p id="qinfo" class="muted"></p><button class="btn primary" id="qstart">시작</button></div>
  </form>`;
  const form = $('#qform');
  const pool = () => {
    qPrefs = Object.fromEntries(new FormData(form).entries());
    try { localStorage.setItem('langstudy:qprefs', JSON.stringify(qPrefs)); } catch {}
    const scripts = qPrefs.script === 'hk' ? ['h', 'k'] : [qPrefs.script];
    return scripts.flatMap(s => qPrefs.pool === 'all' ? itemsOf(s).map(i => i.id) : qPrefs.pool === 'due' ? dueIds().filter(id => ITEMS[id].script === s) : learnedIds(s));
  };
  const info = () => {
    const n = pool().length;
    $('#qinfo').textContent = n ? `대상 글자 ${n}개` : qPrefs.pool === 'due' ? '오늘 복습할 글자가 없어요.' : '아직 배운 글자가 없어요. 커리큘럼에서 수업을 먼저 하거나 범위를 "전체"로 바꿔 보세요.';
    $('#qstart').disabled = !n;
  };
  form.addEventListener('change', info);
  info();
  form.addEventListener('submit', e => {
    e.preventDefault();
    const ids = pool();
    if (ids.length) startQuiz({ ids, mode: qPrefs.mode, n: +qPrefs.n, title: '퀴즈' });
  });
}

// 보기: 같은 문자·같은 종류에서 발음이 다른 글자 3개
function options(item, mode) {
  const same = Object.values(ITEMS).filter(o => o.script === item.script && o.ko !== item.ko);
  const near = same.filter(o => o.kind === item.kind);
  const pick = [];
  for (const o of shuffle(near.length >= 3 ? near : same)) {
    if (pick.length === 3) break;
    const key = mode === 'k2r' ? o.ko : o.char;
    if (!pick.some(p => (mode === 'k2r' ? p.ko : p.char) === key)) pick.push(o);
  }
  return shuffle([item, ...pick]);
}

function startQuiz({ ids, list, mode = 'mix', n = 20, title, lesson }) {
  if (!list) {
    const s = st().items;
    const ranked = shuffle(ids).sort((a, b) => ((s[a]?.b ?? -1) - (s[b]?.b ?? -1)));
    const chosen = shuffle(ranked.slice(0, n));
    while (chosen.length < n) chosen.push(ids[chosen.length % ids.length]);
    const modes = ['k2r', 'r2k', 'listen'];
    list = chosen.map(id => ({ id, mode: mode === 'mix' ? modes[Math.floor(Math.random() * 3)] : mode }));
  }
  const back = lesson ? '#ja' : location.hash === '#ja-quiz' ? '#ja-quiz' : location.hash || '#home';
  session = { kind: 'quiz' };
  let q = 0, right = 0;
  const missed = [], retry = new Set();

  const ask = () => {
    const { id, mode } = list[q];
    const it = ITEMS[id];
    const opts = options(it, mode);
    const prompt = mode === 'k2r' ? `<div class="prompt jp">${it.char}</div>`
      : mode === 'r2k' ? `<div class="prompt ko">${esc(it.ko)}</div><div class="muted">${esc(it.roma)}</div>`
      : `<button class="btn primary listen" id="replay">소리 다시 듣기</button>`;
    main.innerHTML = `<div class="runner">
      ${runnerTop(title, q + 1, list.length, back)}
      <div class="card"><p class="muted small">${MODES[mode]}</p>${prompt}</div>
      <div class="opts">${opts.map((o, k) => `<button class="opt ${mode === 'k2r' ? '' : 'jp'}" data-id="${o.id}" aria-keyshortcuts="${k + 1}">
        ${mode === 'k2r' ? `${esc(o.ko)} <small>${esc(o.roma)}</small>` : o.char}</button>`).join('')}</div>
      <p class="feedback" id="fb" aria-live="polite"></p>
      <div class="rnav end"><button class="btn primary" id="next" hidden>다음</button></div></div>`;
    if (mode === 'listen') { speak(it.char); $('#replay').addEventListener('click', () => speak(it.char)); }
    let done = false;
    const answer = btn => {
      if (done) return; done = true;
      const ok = btn.dataset.id === id;
      main.querySelectorAll('.opt').forEach(b => { b.disabled = true; if (b.dataset.id === id) b.classList.add('right'); });
      const fb = $('#fb');
      if (ok) { right++; fb.className = 'feedback ok'; fb.textContent = `정답 · ${it.char} = ${it.ko} (${it.roma})`; }
      else {
        btn.classList.add('wrong'); fb.className = 'feedback no';
        fb.textContent = `${it.char} 는 "${it.ko}" (${it.roma})`;
        if (!missed.includes(id)) missed.push(id);
        if (lesson && !retry.has(id + mode)) { retry.add(id + mode); list.push({ id, mode }); }
      }
      // 수업 퀴즈에서 다시 나온 문제를 맞힌 것은 복습 일정에 반영하지 않음 (오늘 푼 문제 수에는 포함)
      store.update(s => grade(s, id, ok, !(lesson && ok && retry.has(id + mode))));
      if (mode !== 'listen') speak(it.char);
      const nx = $('#next'); nx.hidden = false; nx.focus();
      nx.addEventListener('click', () => { q++; q < list.length ? ask() : finish(); });
      if (ok) setTimeout(() => { if (document.contains(nx)) nx.click(); }, 900);
    };
    main.querySelectorAll('.opt').forEach(b => b.addEventListener('click', () => answer(b)));
    session.key = e => { if (/^[1-4]$/.test(e.key) && !done) main.querySelectorAll('.opt')[+e.key - 1]?.click(); };
  };

  const finish = () => {
    session = null;
    if (lesson) store.update(s => { s.lessons[lesson] = today(); });
    const total = list.length, p = pct(right, total);
    const ng = nextGroup();
    main.innerHTML = `<div class="runner">
      <div class="card result"><p class="muted">${esc(title)}</p><div class="bignum">${right}<small> / ${total}</small></div>
        <p>${p >= 90 ? '아주 잘했어요.' : p >= 70 ? '좋아요. 틀린 글자만 한 번 더 봐요.' : '괜찮아요. 내일 복습에서 다시 나와요.'}</p></div>
      ${missed.length ? `<div><p class="label">틀린 글자</p><div class="missed">${missed.map(id => `<button class="cell" data-id="${id}"><span class="jp">${ITEMS[id].char}</span><small>${esc(ITEMS[id].ko)}</small></button>`).join('')}</div></div>` : ''}
      <div class="rnav">${lesson ? `<a class="btn ghost" href="#ja">커리큘럼</a>${ng ? `<button class="btn primary" id="nextL">다음 수업 · <span class="jp">${esc(ng.name)}</span></button>` : ''}`
        : `<a class="btn ghost" href="#home">홈</a><button class="btn primary" id="again">한 번 더</button>`}</div></div>`;
    main.querySelectorAll('.missed .cell').forEach(b => b.addEventListener('click', () => openSheet(b.dataset.id)));
    $('#nextL')?.addEventListener('click', () => startLesson(ng));
    $('#again')?.addEventListener('click', () => startQuiz({ list: shuffle(list), title }));
  };
  ask();
}
addEventListener('keydown', e => { if (session?.key && sheet.hidden) session.key(e); });

route();
}

import { GROUPS, ITEMS, SCRIPTS, KIND_NAME, groupsOf } from './data/ja-kana.js';
import { createStore } from './store.js';
import { grade, isDue, level, streak, today, MASTER_BOX } from './srs.js';
import { speak } from './speech.js';

{
const $ = s => document.querySelector(s);
const main = $('#main'), sheet = $('#sheet');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

let session = null; // 진행 중인 수업/퀴즈 (진행 중이면 다른 기기 동기화로 화면을 다시 그리지 않음)
const store = createStore('ja-kana', () => { if (!session) route(); });

// 동기화 상태 표시
const SYNC = { local: '이 기기에 저장', connecting: '계정에 연결 중…', synced: '폰·PC 동기화됨', saving: '저장 중…', offline: '연결 안 됨 · 이 기기에 저장' };
store.onStatus(s => { const el = $('#sync'); el.textContent = SYNC[s] || s; el.dataset.s = s; });
store.connect();

const st = () => store.get();
const itemsOf = (s) => Object.values(ITEMS).filter(i => !s || i.script === s);
const learnedIds = (s) => itemsOf(s).filter(i => st().items[i.id] || st().lessons[i.group]).map(i => i.id);
const dueIds = () => Object.keys(st().items).filter(id => ITEMS[id] && isDue(st().items[id]));
const nextGroup = () => GROUPS.find(g => !st().lessons[g.id]);
const countLv = (s) => {
  const c = { master: 0, learning: 0, new: 0 };
  for (const i of itemsOf(s)) c[level(st().items[i.id])]++;
  return c;
};

// ---------- 라우터 ----------
const ROUTES = { home, chart, learn, quiz };
function route() {
  const r = location.hash.slice(1);
  const name = ROUTES[r] ? r : 'home';
  document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.dataset.r === name));
  session = null;
  ROUTES[name]();
}
addEventListener('hashchange', route);
// 이미 같은 주소에 있을 때 링크를 누르면 (예: 수업 중 "나가기") 화면을 다시 그린다
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]');
  if (a && a.getAttribute('href') === (location.hash || '#home')) { e.preventDefault(); route(); }
});

// ---------- 홈 ----------
function home() {
  const due = dueIds().length, ng = nextGroup();
  const ch = countLv('h'), ck = countLv('k');
  const wallRow = GROUPS.filter(g => g.script === 'h' && g.kind === 'basic');
  const wall = wallRow.flatMap(g => (g.id === 'h-wa' ? ['h-wa', null, 'h-wo', null, 'h-n'] : g.cells).map(id => {
    if (!id) return '<span class="e">・</span>';
    return `<span class="${level(st().items[id])[0]}">${ITEMS[id].char}</span>`;
  })).join('');
  const bar = (label, c, total) => `<div class="barrow"><span>${label}</span>
    <div class="track" title="외움 ${c.master}, 익히는 중 ${c.learning}"><i class="m" style="width:${c.master / total * 100}%"></i><i class="l" style="width:${c.learning / total * 100}%"></i></div>
    <span class="muted">${c.master} / ${total}</span></div>`;
  main.innerHTML = `
  <div class="hero">
    <div class="today">
      <div><h1>오늘의 공부</h1><p class="muted" style="margin:0">하루 15분, 새 글자 한 행과 복습이면 충분해요.</p></div>
      <div class="row"><div><div class="big">${due}</div><span class="muted">복습할 글자</span></div>
        <button class="ai" id="goReview" ${due ? '' : 'disabled'}>복습 시작</button></div>
      <div class="row"><div><div class="big jp" style="font-size:28px">${ng ? esc(ng.name) : '모두 완료'}</div><span class="muted">${ng ? `다음 수업 · ${SCRIPTS[ng.script].name} ${KIND_NAME[ng.kind]}` : '이제 퀴즈로 다지기만 하면 돼요'}</span></div>
        ${ng ? `<button class="main" id="goNext">배우기</button>` : `<a class="btn main" href="#quiz">퀴즈</a>`}</div>
      <div class="stats">
        <div class="stat"><b>${streak(st().days)}일</b><span>연속 학습</span></div>
        <div class="stat"><b>${ch.master + ck.master}</b><span>외운 글자</span></div>
        <div class="stat"><b>${Object.keys(st().lessons).length}/${GROUPS.length}</b><span>끝낸 수업</span></div>
      </div>
    </div>
    <div class="wall jp" aria-label="히라가나 기본 글자 진도">${wall}</div>
  </div>
  <h2>진도</h2>
  <div class="bars">${bar('히라가나', ch, itemsOf('h').length)}${bar('가타카나', ck, itemsOf('k').length)}</div>
  <p class="legend"><span><i style="background:var(--ai)"></i>외움 (복습 ${MASTER_BOX}번 이상 연속 정답)</span><span><i style="background:#f2b83a"></i>익히는 중</span></p>
  <h2>JLPT N5까지의 길</h2>
  <div class="road">
    <div class="step on"><small>1단계 · 지금</small><h3>문자</h3>히라가나 → 가타카나</div>
    <div class="step"><small>2단계 · 준비 중</small><h3>단어와 한자</h3>N5 단어 800개, 한자 100개</div>
    <div class="step"><small>3단계 · 준비 중</small><h3>문법</h3>조사부터 동사 활용까지</div>
    <div class="step"><small>4단계 · 준비 중</small><h3>실전</h3>읽기·듣기, 모의 문제</div>
  </div>
  <h2>이렇게 공부해요</h2>
  <ol class="muted" style="padding-left:20px;margin:0">
    <li><b style="color:var(--ink)">배우기</b>에서 한 행(5글자)씩 소리를 들으며 익혀요.</li>
    <li>수업 끝의 확인 퀴즈를 통과하면 그 글자가 복습 목록에 들어가요.</li>
    <li>다음 날부터 <b style="color:var(--ink)">복습</b>에 뜨는 글자만 풀면, 잊을 때쯤 다시 나와요.</li>
  </ol>`;
  $('#goReview')?.addEventListener('click', () => startQuiz({ ids: dueIds(), mode: 'mix', n: Math.min(30, due), title: '오늘의 복습' }));
  $('#goNext')?.addEventListener('click', () => { pendingLesson = ng; location.hash = 'learn'; });
}

// ---------- 문자표 ----------
let chartScript = 'h';
function chart() {
  const groups = groupsOf(chartScript);
  const kinds = ['basic', 'daku', 'yoon'];
  const cell = id => {
    if (!id) return '<div class="cell gap"></div>';
    const it = ITEMS[id];
    return `<button class="cell ${level(st().items[id])}" data-id="${id}" aria-label="${it.char} ${it.ko}"><span class="jp">${it.char}</span><small>${it.ko}</small></button>`;
  };
  main.innerHTML = `
  <h1>문자표</h1>
  <p class="muted">글자를 누르면 소리와 예시 단어가 나와요.</p>
  <div class="tabs">${Object.values(SCRIPTS).map(s => `<button aria-pressed="${s.id === chartScript}" data-s="${s.id}">${s.name}</button>`).join('')}</div>
  <p class="legend"><span><i style="background:var(--card);border:1px solid var(--line)"></i>아직</span><span><i style="background:var(--learn)"></i>익히는 중</span><span><i style="background:var(--master)"></i>외움</span></p>
  ${kinds.map(k => `<h2>${KIND_NAME[k]}</h2><div class="grid ${k === 'yoon' ? 'y' : ''}">${
    groups.filter(g => g.kind === k).map(g => {
      let cells = g.cells;
      if (k === 'basic' && g.id.endsWith('-wa')) cells = [cells[0], null, null, null, cells[4], null, null, null, null, cells[5]].slice(0, 10);
      return cells.map(cell).join('');
    }).join('')}</div>`).join('')}`;
  main.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => { chartScript = b.dataset.s; chart(); }));
  main.querySelectorAll('.cell[data-id]').forEach(b => b.addEventListener('click', () => openSheet(b.dataset.id)));
}

function detailHTML(it) {
  return `<div class="char jp">${it.char}</div>
    <div class="reading">${esc(it.ko)}<small>${esc(it.roma)}</small></div>
    ${it.note ? `<p class="note">${esc(it.note)}</p>` : ''}
    ${it.word ? `<div class="word"><div><span class="jp">${esc(it.word[0])}</span> <span class="muted">${esc(it.word[1])}</span><br>${esc(it.word[2])}</div>
      <button data-say="${esc(it.word[0])}" aria-label="단어 소리 듣기">단어 듣기</button></div>` : ''}`;
}
function bindSay(root) {
  root.querySelectorAll('[data-say]').forEach(b => b.addEventListener('click', async () => {
    const ok = await speak(b.dataset.say);
    if (!ok) b.textContent = '소리 없음';
  }));
}
function openSheet(id) {
  const it = ITEMS[id], rec = st().items[id];
  sheet.innerHTML = `<div class="panel" role="dialog" aria-modal="true" aria-label="${it.char}">
    ${detailHTML(it)}
    ${rec ? `<p class="muted" style="text-align:center;font-size:14px">맞힘 ${rec.r} · 틀림 ${rec.w} · 다음 복습 ${rec.d <= today() ? '오늘' : rec.d}</p>` : ''}
    <div class="acts"><button class="ai" data-say="${it.char}">소리 듣기</button><button id="close">닫기</button></div></div>`;
  sheet.hidden = false;
  bindSay(sheet);
  $('#close').focus();
  $('#close').addEventListener('click', closeSheet);
  speak(it.char);
}
function closeSheet() { sheet.hidden = true; sheet.innerHTML = ''; }
sheet.addEventListener('click', e => { if (e.target === sheet) closeSheet(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && !sheet.hidden) closeSheet(); });

// ---------- 배우기 ----------
let pendingLesson = null;
function learn() {
  if (pendingLesson) { const g = pendingLesson; pendingLesson = null; startLesson(g); return; }
  const ng = nextGroup();
  main.innerHTML = `<h1>배우기</h1>
  <p class="muted">순서대로 한 행씩. 히라가나를 먼저 끝내고 가타카나로 넘어가요. 끝낸 수업도 다시 볼 수 있어요.</p>
  ${['h', 'k'].map(s => `<h2>${SCRIPTS[s].name}</h2>
    ${['basic', 'daku', 'yoon'].map(k => `<h3 class="muted" style="margin:14px 0 8px;font-weight:500">${KIND_NAME[k]}</h3>
    <div class="lessons">${groupsOf(s).filter(g => g.kind === k).map(g => `
      <button class="lesson ${ng && ng.id === g.id ? 'next' : ''}" data-g="${g.id}">
        <span><span class="jp">${g.items.slice(0, k === 'yoon' ? 4 : 6).map(id => ITEMS[id].char).join(' ')}</span><br><small class="muted">${esc(g.name)} · ${g.items.length}글자</small></span>
        <span class="tag ${st().lessons[g.id] ? 'done' : ''}">${st().lessons[g.id] ? '완료' : ng && ng.id === g.id ? '다음' : '시작'}</span>
      </button>`).join('')}</div>`).join('')}`).join('')}`;
  main.querySelectorAll('.lesson').forEach(b => b.addEventListener('click', () => startLesson(GROUPS.find(g => g.id === b.dataset.g))));
}

function startLesson(g) {
  const ids = g.items;
  let i = 0;
  session = { kind: 'lesson' };
  const show = () => {
    const it = ITEMS[ids[i]];
    main.innerHTML = `<div class="stage">
      <div class="nav2"><a class="btn" href="#learn" id="quit">나가기</a><span class="muted" style="align-self:center">${esc(g.name)} · ${i + 1} / ${ids.length}</span></div>
      <div class="prog"><i style="width:${(i + 1) / ids.length * 100}%"></i></div>
      <div class="card">${detailHTML(it)}<div class="acts"><button class="ai" data-say="${it.char}">다시 듣기</button></div></div>
      <div class="nav2"><button id="prev" ${i ? '' : 'disabled'}>이전</button>
        <button class="main" id="next">${i < ids.length - 1 ? '다음 글자' : '확인 퀴즈 풀기'}</button></div></div>`;
    bindSay(main);
    speak(it.char);
    $('#prev').addEventListener('click', () => { i--; show(); });
    $('#next').addEventListener('click', () => {
      if (i < ids.length - 1) { i++; show(); return; }
      // 각 글자를 두 방향으로: 글자 보고 발음, 발음 보고 글자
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

function quiz() {
  const chips = (name, opts) => `<div class="chips">${Object.entries(opts).map(([v, l]) =>
    `<label><input type="radio" name="${name}" id="q-${name}-${v}" value="${v}" ${qPrefs[name] === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>`;
  main.innerHTML = `<h1>퀴즈</h1>
  <p class="muted">맞히고 틀린 기록이 복습 일정에 반영돼요.</p>
  <form class="form" id="qform">
    <fieldset><legend>문자</legend>${chips('script', { h: '히라가나', k: '가타카나', hk: '둘 다' })}</fieldset>
    <fieldset><legend>범위</legend>${chips('pool', { learned: '배운 글자', due: '복습할 글자', all: '전체' })}</fieldset>
    <fieldset><legend>방식</legend>${chips('mode', MODES)}</fieldset>
    <fieldset><legend>문제 수</legend>${chips('n', { 10: '10문제', 20: '20문제', 40: '40문제' })}</fieldset>
    <p id="qinfo" class="muted" style="margin:0"></p>
    <div><button class="main" id="qstart">시작</button></div>
  </form>`;
  const form = $('#qform');
  const pool = () => {
    const p = new FormData(form);
    qPrefs = Object.fromEntries(p.entries());
    try { localStorage.setItem('langstudy:qprefs', JSON.stringify(qPrefs)); } catch {}
    const scripts = qPrefs.script === 'hk' ? ['h', 'k'] : [qPrefs.script];
    let ids = scripts.flatMap(s => qPrefs.pool === 'all' ? itemsOf(s).map(i => i.id) : qPrefs.pool === 'due' ? dueIds().filter(id => ITEMS[id].script === s) : learnedIds(s));
    return ids;
  };
  const info = () => {
    const n = pool().length;
    $('#qinfo').textContent = n ? `대상 글자 ${n}개` : qPrefs.pool === 'due' ? '오늘 복습할 글자가 없어요.' : '아직 배운 글자가 없어요. "배우기"에서 먼저 한 행을 익히거나 범위를 "전체"로 바꿔 보세요.';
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

// 보기 만들기: 같은 문자, 같은 종류에서 발음이 다른 글자 3개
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
    // 오래 안 본 것, 많이 틀린 것 먼저 섞어 뽑기
    const s = st().items;
    const ranked = shuffle(ids).sort((a, b) => ((s[a]?.b ?? -1) - (s[b]?.b ?? -1)));
    const chosen = shuffle(ranked.slice(0, Math.max(n, 1)));
    while (chosen.length < n && ids.length) chosen.push(ids[chosen.length % ids.length]);
    const modes = ['k2r', 'r2k', 'listen'];
    list = chosen.slice(0, n).map(id => ({ id, mode: mode === 'mix' ? modes[Math.floor(Math.random() * 3)] : mode }));
  }
  session = { kind: 'quiz' };
  let q = 0, right = 0;
  const missed = [];
  const retry = new Set();

  const ask = () => {
    const { id, mode } = list[q];
    const it = ITEMS[id];
    const opts = options(it, mode);
    const prompt = mode === 'k2r' ? `<div class="prompt jp">${it.char}</div>`
      : mode === 'r2k' ? `<div class="prompt ko">${esc(it.ko)}</div><div class="muted">${esc(it.roma)}</div>`
      : `<button class="ai" id="replay" style="min-height:96px;min-width:160px;font-size:20px">소리 다시 듣기</button>`;
    main.innerHTML = `<div class="stage">
      <div class="nav2"><a class="btn" href="${lesson ? '#learn' : '#quiz'}" id="quit">그만하기</a><span class="muted" style="align-self:center">${esc(title)} · ${q + 1} / ${list.length}</span></div>
      <div class="prog"><i style="width:${q / list.length * 100}%"></i></div>
      <div class="card"><div class="muted" style="margin-bottom:6px">${MODES[mode]}</div>${prompt}</div>
      <div class="opts">${opts.map((o, k) => `<button class="opt ${mode === 'k2r' ? '' : 'jp'}" data-id="${o.id}" aria-keyshortcuts="${k + 1}">
        ${mode === 'k2r' ? `${esc(o.ko)} <small>${esc(o.roma)}</small>` : o.char}</button>`).join('')}</div>
      <div class="feedback" id="fb" aria-live="polite"></div>
      <div class="nav2" style="justify-content:flex-end"><button class="main" id="next" hidden>다음</button></div></div>`;
    if (mode === 'listen') { speak(it.char); $('#replay').addEventListener('click', () => speak(it.char)); }
    let done = false;
    const answer = (btn) => {
      if (done) return; done = true;
      const ok = btn.dataset.id === id;
      main.querySelectorAll('.opt').forEach(b => { b.disabled = true; if (b.dataset.id === id) b.classList.add('right'); });
      const fb = $('#fb');
      if (ok) { right++; fb.className = 'feedback ok'; fb.textContent = `정답! ${it.char} = ${it.ko} (${it.roma})`; }
      else {
        btn.classList.add('wrong'); fb.className = 'feedback no';
        fb.textContent = `${it.char} 는 "${it.ko}" (${it.roma})`;
        if (!missed.includes(id)) missed.push(id);
        if (lesson && !retry.has(id + mode)) { retry.add(id + mode); list.push({ id, mode }); }
      }
      // 수업 퀴즈의 재도전 문항은 기록하지 않음 (첫 답만 반영)
      if (!lesson || !retry.has(id + mode) || !ok) store.update(s => grade(s, id, ok));
      if (mode !== 'listen') speak(it.char);
      const nx = $('#next'); nx.hidden = false; nx.focus();
      nx.addEventListener('click', () => { q++; q < list.length ? ask() : finish(); });
      if (ok) setTimeout(() => { if ($('#next') === nx && document.contains(nx)) nx.click(); }, 900);
    };
    main.querySelectorAll('.opt').forEach(b => b.addEventListener('click', () => answer(b)));
    session.key = e => {
      if (/^[1-4]$/.test(e.key) && !done) main.querySelectorAll('.opt')[+e.key - 1]?.click();
    };
  };

  const finish = () => {
    session = null;
    if (lesson) store.update(s => { s.lessons[lesson] = today(); });
    const total = list.length, pct = Math.round(right / total * 100);
    const ng = nextGroup();
    main.innerHTML = `<div class="stage">
      <div class="card"><div class="muted">${esc(title)}</div><div class="big" style="font-size:64px;margin:8px 0">${right} / ${total}</div>
        <div>${pct >= 90 ? '아주 잘했어요!' : pct >= 70 ? '좋아요. 틀린 글자만 한 번 더 봐요.' : '괜찮아요. 내일 복습에서 다시 나와요.'}</div></div>
      ${missed.length ? `<div><h3>틀린 글자</h3><div class="missed">${missed.map(id => `<button data-id="${id}"><span class="jp">${ITEMS[id].char}</span><small>${esc(ITEMS[id].ko)}</small></button>`).join('')}</div></div>` : ''}
      <div class="nav2">${lesson ? `<a class="btn" href="#learn">수업 목록</a>${ng ? `<button class="main" id="nextL">다음 수업: ${esc(ng.name)}</button>` : ''}`
        : `<a class="btn" href="#home">홈으로</a><button class="main" id="again">한 번 더</button>`}</div></div>`;
    main.querySelectorAll('.missed button').forEach(b => b.addEventListener('click', () => openSheet(b.dataset.id)));
    $('#nextL')?.addEventListener('click', () => startLesson(ng));
    $('#again')?.addEventListener('click', () => startQuiz({ list: shuffle(list), title }));
  };
  ask();
}
addEventListener('keydown', e => { if (session?.key && sheet.hidden) session.key(e); });

route();
}

// 학생: 내 서평 목록, 새 서평, 편집기 틀(책 정보·쓰기·서평 완성하기·피드백)
import * as api from '../api.js';
import { BOOK_FIELDS, FREE_MIN, MIN_LEN, PUB_MIN, QUESTIONS, REVIEW_GUIDE, STAGES } from '../content.js';
import { genreChip, roomTitle, stageShort } from '../labels.js';
import { go, reload, render } from '../nav.js';
import { EDIT_STAGES, freeDoneCount, isLit, jHasContent, parseX, percent, reached, requiredSet, rv, slotDone, stageDone, trimS, visibleSlots } from '../progress.js';
import { S } from '../state.js';
import { $, ICON, autosizeAll, closeModal, confirmBox, esc, fail, keepHtml, loadingBox, openModal, setHtml, shortTime, toast } from '../ui.js';
import { pubBar, pubFbItem } from '../views/peers.js';
import { advPanel, advTabOk } from './advice.js';
import { bkRestore, flush, flushAll, saveStateHtml, setSave } from './autosave.js';
import { jFlush, journalPriorHtml, journalTab } from './journal.js';
import { charmapCard, litView, plotChoices } from './literature.js';
import { emotionBarHtml, exampleBox, exampleBtn, extraStagePanel, foldBtn, freeCountHtml, journalRefHtml, myqLines, refBoxHtml } from './questions.js';
import { giftsBlock } from './gifts.js';
import { peersHtml, tailsHtml, tailsSection } from './tails.js';
import { activeRooms, roomBanner } from '../views/student.js';

export function homeView() {
  const h = S.home;
  const head = '<div class="page-head"><div><h1>내 서평</h1><p>' + (h ? '지금까지 ' + h.reviews.length + '편을 썼어요.' : '') + '</p></div><button class="btn primary" data-act="newReview">+ 새 서평 쓰기</button></div>';
  if (!h) return head + loadingBox();
  const roomHint = roomBanner();
  const multi = activeRooms().length > 1;
  const roomOf = r => { const x = S.myRooms.find(m => m.id === r.roomId); return x ? x.name : ''; };
  const cards = h.reviews.map(r => {
    const stl = EDIT_STAGES;
    const st = stl[Math.min(r.stageReached, stl.length - 1)];
    const stageText = r.stageReached >= stl.length ? '모든 단계 완료' : stageShort(st) + ' 단계 쓰는 중';
    return '<div class="review-card" data-act="openReview" data-id="' + esc(r.id) + '">' +
      '<div class="btn-row">' + genreChip(r.genre) + (r.journalCount ? '<span class="chip">일지 ' + r.journalCount + '</span>' : '') + (r.feedback === 'unseen' ? '<span class="chip new">새 피드백</span>' : '') + (r.hasAdvice ? '<span class="chip gem">조언 있음</span>' : '') + (r.completedAt ? '<span class="chip done-chip">완성</span>' : '') + (multi && roomOf(r) ? '<span class="chip">' + esc(roomOf(r)) + '</span>' : '') + (r.shared ? '<span class="chip pub">친구 공개</span>' : '') + '</div>' +
      '<h3>' + esc(r.title || '제목 없는 서평') + '</h3>' +
      (r.author ? '<p class="muted small u-mt-n6">' + esc(r.author) + '</p>' : '') +
      '<div class="pbar"><i data-css="width:' + r.progress + '%"></i></div>' +
      '<div class="meta"><span>' + esc(stageText) + ' · ' + r.progress + '%</span><span>' + shortTime(r.updatedAt) + '</span></div>' +
      '<button class="btn ghost sm more" data-act="deleteReview" data-id="' + esc(r.id) + '" title="삭제">삭제</button></div>';
  }).join('');
  return head + roomHint + giftsBlock(h.gifts) + '<div class="review-grid"><button class="review-card new-card" data-act="newReview"><span class="u-fs-28">+</span>새 서평 쓰기</button>' + cards + '</div>';
}

export function newReviewModal() {
  const rooms = activeRooms();
  S.nr = S.nr || { genre: '', roomId: rooms.length ? rooms[rooms.length - 1].id : '' };
  const n = S.nr, fm = FREE_MIN;
  const pick = (key, val, title, desc, tip) => '<button type="button" class="pick-btn' + (n[key] === val ? ' on' : '') + '" data-act="nrPick" data-k="' + key + '" data-v="' + val + '"' + (tip ? ' title="' + esc(tip) + '"' : '') + '><strong>' + title + '</strong><span class="muted small">' + desc + '</span></button>';
  openModal('<div class="modal-head"><h3>새 서평 쓰기</h3><button class="btn ghost sm" data-act="closeModal">닫기</button></div>' +
    '<div class="modal-body"><p class="small u-mb-12">사실적 독해(필수)를 쓴 뒤, 나머지 독해 질문과 활동 가운데 ' + fm + '가지 이상을 골라 써요. 다 쓰면 서평을 완성해요.</p>' +
    '<p class="nr-step">1. 책의 갈래</p><div class="genre-pick">' +
    pick('genre', 'literary', '문학', '소설, 시, 희곡, 수필처럼 이야기와 인물이 있는 책') +
    pick('genre', 'nonfiction', '비문학', '과학, 사회, 역사, 진로처럼 정보와 주장을 담은 책') +
    '</div>' + (rooms.length > 1 ? '<p class="nr-step">2. 수업방</p><select id="nrRoom">' + rooms.map(r => '<option value="' + esc(r.id) + '"' + (n.roomId === r.id ? ' selected' : '') + '>' + esc(roomTitle(r)) + '</option>').join('') + '</select><p class="muted small">이 수업방 선생님이 정한 제미나이 프롬프트와 일지 회차를 써요.</p>' : '') +
    '<p class="muted small u-mt-12">갈래는 서평을 만든 뒤에 바꿀 수 없어요.</p><p class="parent-note">' + PARENT_NOTE + '</p></div>' +
    '<div class="modal-foot"><button class="btn" data-act="closeModal">취소</button><button class="btn primary" data-act="createReview"' + (n.genre ? '' : ' disabled') + '>만들기</button></div>');
}

export function rerenderPanel() {
  const y = window.scrollY;
  if ($('#stagePanel')) { redrawStage(); }
  window.scrollTo(0, y);
}
export function Q() { return QUESTIONS[S.review.genre]; }

export function openReview(id) {
  go('editor', { id });
}
export function startEditor(review) {
  const restored = bkRestore(review);
  parseX(review); S.plotTab = null; S.cmModal = false;
  S.review = review; S.dirty = {}; S.jDirty = {}; S.jEdit = null; S.saveFails = 0; S.saveState = 'saved'; S.tab = firstTab(review); S.drawer = false; S.guide = null; S.exGenre = review.genre;
  S.adviceEdit = { drawer: false, over: false };
  S.exOpen = {}; S.peerOpen = {}; S.tailEdit = null; S.cmView = 'all';
  S.stage = Math.max(1, Math.min(reached(), EDIT_STAGES.length - 1));
  S.advSel = null;
  render(); window.scrollTo(0, 0);
  if (restored) {
    S.dirty = restored.f;
    restored.j.forEach(jid => { S.jDirty[jid] = true; });
    toast('저장되지 못했던 내용을 이 기기에서 되살렸어요. 지금 다시 저장해요.');
    if (Object.keys(S.dirty).length) { setSave('dirty'); flush(); }
    if (restored.j.length) jFlush();
  }
}

const fbCount = r => r.pubFb.length + r.guardianFb.length + r.tails.length;
export function editorView() {
  const r = S.review;
  if (!r) return loadingBox('서평을 여는 중…');
  const fb = r.feedback;
  const hasFb = fb.overall || Object.keys(fb.stages || {}).length;
  const pct = percent();
  return '<div class="ed-head"><button class="btn ghost" data-act="nav" data-view="home">← 내 서평</button>' +
    '<div class="ed-title">' + genreChip(r.genre) + (r.roomName ? '<span class="chip" title="이 서평이 속한 수업방">' + esc(r.roomName) + '</span>' : '') + '<span id="doneChip">' + doneChip() + '</span>' + '<h2 id="edTitle">' + esc(r.book.title || '제목 없는 서평') + '</h2></div>' +
    '<div class="ed-meta">' + '<div class="pbar"><i id="edBar" data-css="width:' + pct + '%"></i></div><span id="edPct">' + pct + '%</span>' + saveStateHtml() + (r.giftOn ? '<button class="btn sm" data-act="giftOpen">짝에게 보내기</button>' : '') + '</div></div>' +
    '<div class="tabs">' +
    '<button data-act="edTab" data-tab="book" class="' + (S.tab === 'book' ? 'on' : '') + '">책 정보' + (trimS(r.book.title) ? ' <span class="chip ok-s">✓</span>' : '') + '</button>' +
    '<button data-act="edTab" data-tab="journal" class="' + (S.tab === 'journal' ? 'on' : '') + '">독서 일지' + ((r.journals || []).length ? ' <span class="chip">' + r.journals.filter(jHasContent).length + '</span>' : '') + '</button>' +
    '<button data-act="edTab" data-tab="write" class="' + (S.tab === 'write' ? 'on' : '') + '">쓰기</button>' +
    '<button data-act="edTab" data-tab="final" class="' + (S.tab === 'final' ? 'on' : '') + '">서평 완성하기</button>' +
    '<button data-act="edTab" data-tab="feedback" class="' + (S.tab === 'feedback' ? 'on' : '') + '">피드백' + (fbCount(r) ? ' <span class="chip">' + fbCount(r) + '</span>' : '') + (hasFb && !fb.seen ? ' <span class="dot"></span>' : '') + '</button>' +
    '<button data-act="nav" data-view="pubs">친구들 서평 보기</button></div>' +
    '<div id="edBody">' + (S.tab === 'book' ? bookTab() : S.tab === 'journal' ? journalTab() : S.tab === 'write' ? writeTab() : S.tab === 'final' ? finalTab() : feedbackTab()) + '</div>';
}

export function stepperHtml() {
  const open = reached();
  return EDIT_STAGES.map((st, i) => {
    if (i === 0) return '';
    const locked = i > open;
    const done = stageDone(i) && !locked;
    const cls = ['step', i === S.stage ? 'current' : '', done ? 'done' : '', locked ? 'locked' : ''].join(' ');
    return '<button class="' + cls + '" data-css="--c:' + st.color + '" data-act="goStage" data-i="' + i + '"' + (locked ? ' title="앞 단계의 필수 질문을 쓰면 열려요"' : '') + '>' +
      '<span class="n">' + (st.id === 'extra' ? '골라 쓰기' : i + '단계') + '</span><span class="t">' + esc(stageShort(st)) + '</span>' +
      '<span class="st">' + (locked ? ICON.lock : done ? ICON.check : '') + '</span></button>';
  }).join('');
}

export function writeTab() {
  if (!trimS(S.review.book.title)) return '<div class="empty"><h3>먼저 책 정보를 써요</h3><p>책 제목을 쓰면 서평 쓰기를 시작할 수 있어요.</p><button class="btn primary" data-act="edTab" data-tab="book">책 정보 쓰러 가기 →</button></div>';
  if (S.stage < 1) S.stage = 1;
  return '<div class="stepper" id="stepper">' + stepperHtml() + '</div><div class="stage-panel" id="stagePanel">' + stagePanel() + '</div>';
}
/** 책 정보 탭: 가장 먼저 쓰고, 다 쓰면 독서 일지로 */
export function bookTab() {
  const r = S.review;
  const fields = BOOK_FIELDS.map(f => {
    const v = esc(r.book[f.key]);
    const input = f.long
      ? '<textarea data-field="' + f.key + '" data-auto rows="3" placeholder="' + esc(f.placeholder || '') + '">' + v + '</textarea>'
      : '<input type="text" data-field="' + f.key + '" value="' + v + '" placeholder="' + esc(f.placeholder || '') + '">';
    return '<div class="field"><label>' + esc(f.label) + (f.required ? '<span class="req">*</span>' : '') + '</label>' + input + '</div>';
  }).join('');
  return '<div class="stage-panel"><div class="stage-top"><div class="stage-badge u-bg-64748b">' + ICON.book + '</div><div><h2>책 정보 <span class="muted u-fs-15 u-fw-600">· 가장 먼저 써요</span></h2><p>읽을 책의 정보를 적어요. 제목은 꼭 써요.</p></div></div>' +
    '<div class="stage-body">' + fields + '</div><div class="stage-foot" id="bookFoot">' + bookFoot() + '</div></div>';
}
export function bookFoot() {
  const ok = !!trimS(S.review.book.title);
  return '<span class="hint' + (ok ? ' u-co-muted' : '') + '">' + (ok ? '다 썼으면 독서 일지로 가요. 일지는 책을 읽는 동안 틈틈이 쌓아 가는 기록이에요.' : '책 제목을 쓰면 다음으로 갈 수 있어요.') + '</span>' +
    '<button class="btn primary" data-act="edTab" data-tab="journal"' + (ok ? '' : ' disabled') + '>다 썼어요 → 독서 일지 쓰기</button>';
}

export function stagePanel() {
  const i = S.stage, st = EDIT_STAGES[i], r = S.review;
  if (st.id === 'extra') return extraStagePanel();
  const tfb = (r.feedback.stages || {})[st.id];
  let body = '';
  if (tfb) body += '<div class="tfb"><strong>선생님 피드백</strong>' + esc(tfb).replace(/\n/g, '<br>') + '</div>';
  const req = requiredSet(st);
  if (st.chooseNote) body += '<div class="choose-note">' + esc(st.chooseNote) + '</div>';
  body += st.slots.filter(s => req[s]).map(s => qCard(s, true) + (s === 'f1' && isLit() ? plotChoices() : '')).join('');
  return '<div class="stage-top"><div class="stage-badge" data-css="background:' + st.color + '">' + i + '</div><div><h2>' + esc(st.name) + ' <span class="muted u-fs-15 u-fw-600">· ' + esc(st.tag) + '</span></h2><p>' + esc(st.desc) + '</p></div></div>' +
    '<div class="stage-body">' + body + '</div><div class="stage-foot" id="stageFoot">' + stageFoot() + '</div>';
}

export function qCard(slot, required, opts) {
  opts = opts || {};
  if (slot === 'f3' && isLit()) return charmapCard();
  const q = Q()[slot];
  const v = rv(slot);
  const ok = slotDone(slot);
  return '<div class="qcard' + (ok ? ' done' : '') + '" data-card="' + slot + '"><div class="qhead"><h3>' + esc(q.title) + '</h3>' +
    (required ? '<span class="chip req">필수</span>' : opts.picked ? '<span class="chip opt">고른 활동</span>' : '<span class="chip ext">추가</span>') +
    (q.tags || []).map(t => '<span class="chip tag">' + esc(t) + ' 질문</span>').join('') +
    '<span class="ok" data-ok="' + slot + '">' + (ok ? '✓ 완료' : '') + '</span>' + (opts.picked ? foldBtn(slot) : '') + '</div>' +
    '<p class="qprompt">' + esc(q.prompt) + '</p>' + (q.hint ? '<p class="qhint">' + esc(q.hint) + '</p>' : '') +
    refBoxHtml(q) + journalRefHtml(slot) + emotionBarHtml(slot, q) +
    '<textarea data-field="' + slot + '" data-auto rows="4" placeholder="여기에 써요">' + esc(v) + '</textarea>' +
    '<div class="qtools"><span class="btn-row">' + (q.frame ? '<button class="btn ghost sm" data-act="frame" data-slot="' + slot + '">문장 틀 넣기</button>' : '') + exampleBtn(slot) +
'</span><span data-count="' + slot + '">' + String(v).trim().length + '자</span></div>' +
    exampleBox(slot) + tailsHtml(slot) + peersHtml(slot) + '</div>';
}

export function stageFoot() {
  const i = S.stage, n = EDIT_STAGES.length;
  const done = stageDone(i);
  const next = EDIT_STAGES[i + 1];
  let hint = '';
  if (!done) hint = EDIT_STAGES[i].id === 'extra' ? '활동을 ' + FREE_MIN + '가지 이상 쓰면 완료돼요. (지금 ' + freeDoneCount() + '가지)' : '필수 질문을 ' + MIN_LEN + '자 이상 쓰면 다음 단계가 열려요.';
  return '<button class="btn" data-act="prevStage"' + (i <= 1 ? ' disabled' : '') + '>← 이전</button><span class="hint">' + hint + '</span>' +
    (i < n - 1
      ? '<button class="btn primary" data-act="nextStage"' + (done ? '' : ' disabled') + '>다음: ' + esc(stageShort(next)) + ' →</button>'
      : '<button class="btn primary" data-act="edTab" data-tab="final"' + (done ? '' : ' disabled') + '>서평 완성하기로 →</button>');
}

export function updateChrome() {
  if (!S.review) return;
  const pct = percent();
  if ($('#edBar')) $('#edBar').style.width = pct + '%';
  if ($('#edPct')) $('#edPct').textContent = pct + '%';
  if ($('#edTitle')) $('#edTitle').textContent = S.review.book.title || '제목 없는 서평';
  if ($('#stepper')) setHtml($('#stepper'), stepperHtml());
  if ($('#stageFoot')) setHtml($('#stageFoot'), stageFoot());
  if ($('#bookFoot')) setHtml($('#bookFoot'), bookFoot());
  if ($('#finalCount')) $('#finalCount').textContent = String(S.review.finalReview || '').trim().length + '자';
  refreshFinalBars();
  if ($('#freeCount')) setHtml($('#freeCount'), freeCountHtml());
  document.querySelectorAll('[data-card]').forEach(c => {
    const s = c.getAttribute('data-card');
    const ok = slotDone(s);
    c.classList.toggle('done', ok);
    const okEl = c.querySelector('[data-ok]'); if (okEl) okEl.textContent = ok ? '✓ 완료' : '';
    const cnt = c.querySelector('[data-count]'); if (cnt) cnt.textContent = String(rv(s)).trim().length + '자';
  });
}
/* ───── 서평 완성하기 탭 ───── */
/** 서평 완성하기 왼쪽 칸: ‘이전 활동’, 또는 그 위를 덮는 ‘제미나이 조언’ */
export function priorPaneInner() {
  if (S.drawer) return '<div class="pane-head adv-over-head"><h3>' + ICON.spark + ' 제미나이 조언</h3><button class="btn sm" data-act="toggleDrawer">✕ 이전 활동으로</button></div><div class="prior-body prior-over"><div id="adviceBox-over">' + advPanel('over') + '</div></div>';
  return '<div class="pane-head"><h3>이전 활동</h3><span class="muted small">지금까지 쓴 내용 · 읽기 전용</span><button class="btn gem sm u-ml-auto" data-act="toggleDrawer">' + ICON.spark + ' 제미나이 조언</button></div><div class="prior-body">' + priorHtml() + '</div>';
}
export function finalTab() {
  const r = S.review, G = REVIEW_GUIDE;
  const btns = [['intro', '서론 쓰는 법'], ['body', '본론 쓰는 법'], ['ending', '마무리 쓰는 법'], ['example', '좋은 서평 예시']];
  const bar = '<div class="guide-bar">' + btns.map(b => '<button class="btn sm ' + (S.guide === b[0] ? 'primary' : '') + '" data-act="guide" data-g="' + b[0] + '">' + b[1] + (S.guide === b[0] ? ' ▲' : '') + '</button>').join('') + '</div>';
  const len = String(r.finalReview || '').trim().length;
  return '<div class="final-head"><div><h2>서평 완성하기</h2><p class="muted">왼쪽 ‘이전 활동’을 참고해서, 내 문장으로 한 편의 서평을 완성해요.</p></div>' + bar + '</div>' +
    '<div id="finalBars">' + finalBars() + '</div>' +
    (S.guide ? '<div class="guide-panel" id="guidePanel">' + guideHtml(S.guide) + '</div>' : '') +
    '<div class="final-grid">' +
    '<section class="prior" id="priorPane">' + priorPaneInner() + '</section>' +
    '<section class="final-write"><div class="pane-head"><h3>서평 완성하기</h3><span class="muted small" id="finalCount">' + len + '자</span></div><div class="final-body">' +
    '<input type="text" data-field="finalTitle" placeholder="서평 제목 (내 중심 생각이 드러나게)" value="' + esc(r.finalTitle) + '">' +
    '<textarea data-field="finalReview" data-auto class="final-ta" placeholder="서론 → 본론 → 마무리 순서로 써 보세요.&#10;위쪽 버튼을 누르면 쓰는 법과 좋은 서평 예시를 볼 수 있어요.">' + esc(r.finalReview) + '</textarea>' +
    '<ul class="tips">' + G.tips.map(t => '<li>' + esc(t) + '</li>').join('') + '</ul>' +
    '<div class="docs-row"><button class="btn primary lg" data-act="toDocs">구글 문서에 붙여넣기</button><span class="muted small">책 정보와 활동 기록(표), 제미나이 조언, 내 서평이 한 문서로 복사되고 새 구글 문서가 열려요. 열린 문서에서 <b>Ctrl+V</b>를 누르세요.</span></div>' +
    '</div></section></div>';
}

export function guideHtml(key) {
  const G = REVIEW_GUIDE;
  if (key === 'example') {
    const g = S.exGenre || S.review.genre;
    const ex = G.examples[g];
    return '<div class="guide-top"><h3>좋은 서평 예시</h3><div class="btn-row"><button class="btn sm ' + (g === 'literary' ? 'primary' : '') + '" data-act="exGenre" data-g="literary">문학</button><button class="btn sm ' + (g === 'nonfiction' ? 'primary' : '') + '" data-act="exGenre" data-g="nonfiction">비문학</button><button class="btn sm ghost" data-act="guide" data-g="example">닫기 ✕</button></div></div>' +
      '<p class="muted small u-mb-10">' + esc(ex.book) + ' · 문단마다 어떤 역할을 하는지 살펴보세요. 그대로 따라 쓰지는 마세요.</p>' +
      '<div class="example"><h4>' + esc(ex.title) + '</h4>' + ex.parts.map(pt => '<div class="ex-part"><span class="chip">' + esc(pt[0]) + '</span><p>' + esc(pt[1]) + '</p></div>').join('') + '</div>';
  }
  const g = G[key];
  return '<div class="guide-top"><h3>' + esc(g.title) + '</h3><button class="btn sm ghost" data-act="guide" data-g="' + key + '">닫기 ✕</button></div>' +
    '<p class="u-mb-8">' + esc(g.lead) + '</p><ul class="guide-list">' + g.points.map(t => '<li>' + esc(t) + '</li>').join('') + '</ul>' +
    '<div class="guide-row"><b>이전 활동에서 가져올 것</b><div class="btn-row">' + g.use.map(u => '<span class="chip">' + esc(u) + '</span>').join('') + '</div></div>' +
    '<div class="guide-row"><b>이렇게 시작해 볼 수 있어요</b><div class="btn-row">' + g.starters.map(u => '<span class="chip tag">' + esc(u) + '</span>').join('') + '</div></div>';
}

export function chipsLine(r, s) { const c = (r.chips || {})[s] || []; return c.length ? '고른 감정·마음 카드: ' + c.join(', ') : ''; }
export function chipsHtml(r, s) { const c = (r.chips || {})[s] || []; return c.length ? '<div class="emo-mini">' + c.map(w => '<span class="emo-chip sm">' + esc(w) + '</span>').join('') + '</div>' : ''; }
export function priorHtml() {
  const r = S.review, q = Q();
  let h = '<div class="pr-stage u-c-64748b"><h4>책 정보</h4><dl class="book-info">' + BOOK_FIELDS.map(f => '<dt>' + esc(f.label) + '</dt><dd>' + (esc(r.book[f.key]) || '<span class="muted">—</span>') + '</dd>').join('') + '</dl></div>';
  STAGES.slice(1).forEach(st => {
    const items = visibleSlots(st, r);
    h += '<div class="pr-stage" data-css="--c:' + st.color + '"><h4>' + esc(st.name) + '</h4>' + items.map(s => {
      const a = String(r.answers[s] || '').trim();
      return '<div class="pr-q"><div class="qt">' + esc(q[s].title) + '</div>' + chipsHtml(r, s) + '<div class="a' + (a ? '' : ' empty-a') + '">' + (a ? esc(a) : '쓰지 않음') + '</div></div>';
    }).join('') + litView(r, st.id) + '</div>';
  });
  const mq = myqLines(r);
  if (mq.length) h += '<div class="pr-stage u-c-b45309"><h4>내가 만든 질문</h4>' + mq.map(q => '<div class="pr-q"><div class="qt">' + esc(q.final) + '</div><div class="a' + (trimS(q.answer) ? '' : ' empty-a') + '">' + (trimS(q.answer) ? esc(q.answer) : '쓰지 않음') + '</div></div>').join('') + '</div>';
  h += journalPriorHtml(r);
  return h;
}

export function feedbackTab() {
  const r = S.review, fb = r.feedback;
  const stages = STAGES.filter(st => (fb.stages || {})[st.id]);
  let t = '<div class="fb-sec"><h3>선생님 피드백</h3>';
  if (!fb.overall && !stages.length) t += '<p class="muted small">아직 선생님 피드백이 없어요. 선생님이 피드백을 쓰면 여기와 각 단계 위에 보여요.</p>';
  else {
    if (!fb.seen) { fb.seen = true; api.markFeedbackSeen(r.id).catch(() => { fb.seen = false; }); }
    t += '<p class="muted small u-mb-12">' + esc(fb.by) + ' · ' + esc(shortTime(fb.at)) + '</p>' +
      (fb.overall ? '<div class="fb-block u-c-accent"><h4>전체 피드백</h4><p>' + esc(fb.overall) + '</p></div>' : '') +
      stages.map(st => '<div class="fb-block" data-css="--c:' + st.color + '"><h4>' + esc(st.name) + '</h4><p>' + esc(fb.stages[st.id]) + '</p></div>').join('');
  }
  t += '</div><div class="fb-sec"><h3>친구 피드백' + (r.pubFb.length ? ' <span class="chip">' + r.pubFb.length + '</span>' : '') + '</h3>' + pubBar() +
    (r.pubFb.length ? r.pubFb.map(pubFbItem).join('') : '<p class="muted small">' + (r.shared ? '아직 친구 피드백이 없어요.' : '서평을 친구에게 공개하면 친구들이 읽고 피드백을 남길 수 있어요.') + '</p>') + '</div>' + tailsSection(r) + guardianSection(r);
  return t;
}

export const actions = {
  newReview: function () { newReviewModal(); },
  nrPick: function (el) { S.nr[el.dataset.k] = el.dataset.v; const rs = $('#nrRoom'); if (rs) S.nr.roomId = rs.value; newReviewModal(); },
  createReview: function (el) {
    const rs = $('#nrRoom'); if (rs) S.nr.roomId = rs.value;
    if (!S.nr || !S.nr.genre) return;
    el.disabled = true;
    return api.createReview(S.nr.genre, S.nr.roomId).then(id => { S.nr = null; closeModal(); openReview(id); toast('새 서평을 만들었어요. 책 정보부터 써 볼까요?'); }).catch(e => { el.disabled = false; fail(e); });
  },
  openReview: function (el) { openReview(el.dataset.id); },
  deleteReview: function (el) {
    confirmBox('이 서평을 삭제할까요? 삭제하면 내 목록에서 사라져요. 이 서평의 독서 일지도 함께 사라지고, 완성했다면 학부모 화면에서도 사라져요.', '삭제', true).then(ok => {
      if (!ok) return;
      api.deleteReview(el.dataset.id).then(() => { toast('삭제했어요.'); return reload(); }).catch(fail);
    });
  },
  edTab: function (el) {
    flush(); jFlush(); S.jEdit = null;
    S.tab = el.dataset.tab;
    if (!advTabOk()) S.drawer = false;
    render(); window.scrollTo(0, 0);
  },
  goStage: function (el) {
    const i = Number(el.dataset.i);
    if (i > reached()) { toast('앞 단계의 필수 질문을 먼저 써 주세요.'); return; }
    flush(); S.stage = i; redrawStage(); $('#stepper').scrollIntoView({ block: 'nearest' });
  },
  prevStage: function () { if (S.stage > 1) { flush(); S.stage--; redrawStage(); window.scrollTo(0, 0); } },
  nextStage: function () {
    if (!stageDone(S.stage)) return;
    flush(); S.stage++; redrawStage(); window.scrollTo(0, 0);
    toast(EDIT_STAGES[S.stage].name + ' 단계가 열렸어요!');
  },
  frame: function (el) {
    const slot = el.dataset.slot;
    const ta = document.querySelector('textarea[data-field="' + slot + '"]');
    const frame = Q()[slot].frame;
    ta.value = ta.value.trim() ? ta.value.replace(/\s+$/, '') + '\n' + frame : frame;
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    ta.focus();
  },
  guide: function (el) {
    flush();
    S.guide = S.guide === el.dataset.g ? null : el.dataset.g;
    render();
    const gp = $('#guidePanel'); if (gp) gp.scrollIntoView({ block: 'nearest' });
  },
  exGenre: function (el) { S.exGenre = el.dataset.g; const gp = $('#guidePanel'); if (gp) setHtml(gp, guideHtml('example')); },
};

/* ───── 완성과 공개 ───── */
export const PARENT_NOTE = '서평을 <b>완성</b>하면 연결된 학부모도 볼 수 있어요. 쓰는 중인 글과 독서 일지는 보이지 않아요.';
/** 완성한 뒤에 글을 고쳤나? */
function changedSinceDone(r) {
  const c = r.completed;
  return c.text !== r.finalReview || c.title !== r.finalTitle || c.bookTitle !== r.book.title || c.author !== r.book.author;
}
const doneChip = () => { const c = S.review.completed; return c ? `<span class="chip done-chip">완성${changedSinceDone(S.review) ? ' · 고치는 중' : ''}</span>` : ''; };
const barState = () => { const r = S.review; return [trimS(r.finalReview).length >= PUB_MIN, !!trimS(r.book.title), !!r.completed, r.completed && changedSinceDone(r), r.completed?.at, r.shared].join(); };
/** 서평 완성하기 위의 두 띠: 완성(학부모), 친구에게 공개 */
function finalBars() {
  const r = S.review, len = trimS(r.finalReview).length, ok = len >= PUB_MIN && trimS(r.book.title);
  S.barState = barState();
  const cancel = '<button class="btn sm" data-act="cancelReview">완성 취소</button>';
  let bar;
  if (!r.completed) bar = `<div class="pub-bar"><span>${ok ? PARENT_NOTE : `서평을 ${PUB_MIN}자 이상 쓰면 완성할 수 있어요. ${PARENT_NOTE}`}</span><button class="btn sm primary" data-act="completeReview"${ok ? '' : ' disabled'}>서평 완성</button></div>`;
  else if (changedSinceDone(r)) bar = `<div class="pub-bar on"><span><b>완성한 뒤에 글을 고쳤어요.</b> 학부모에게는 마지막 완성본(${esc(shortTime(r.completed.at))})이 보여요.</span><span class="btn-row"><button class="btn sm primary" data-act="completeReview"${ok ? '' : ' disabled'}>다시 완성하기</button>${cancel}</span></div>`;
  else bar = `<div class="pub-bar on"><span><b>완성했어요</b> (${esc(shortTime(r.completed.at))}) · 연결된 학부모도 이 서평을 볼 수 있어요.</span>${cancel}</div>`;
  return bar + pubBar();
}
/** 글자를 칠 때마다 다시 그리지 않고, 띠의 모양이 달라질 때만 그림 */
export function refreshFinalBars(force) {
  if (!force && S.barState === barState()) return;
  if ($('#finalBars')) setHtml($('#finalBars'), finalBars());
  if ($('#doneChip')) setHtml($('#doneChip'), doneChip());
}
function guardianSection(r) {
  if (!r.completed && !r.guardianFb.length) return '';
  return `<div class="fb-sec"><h3>학부모 피드백</h3>${r.guardianFb.length
    ? r.guardianFb.map((f) => `<div class="pfb"><div class="pfb-h"><b>학부모님</b><span class="muted small">${esc(shortTime(f.at))}</span></div><p class="pre">${esc(f.text)}</p></div>`).join('')
    : '<p class="muted small">아직 학부모 피드백이 없어요. 연결된 학부모가 완성한 서평을 읽고 피드백을 남기면 여기에 보여요.</p>'}</div>`;
}

/** 단계 칸을 다시 그림 */
export function redrawStage() {
  if (!$('#stagePanel')) return;
  keepHtml($('#stagePanel'), stagePanel());
  updateChrome();
  autosizeAll();
}

/** 처음 보이는 탭: 제목이 없으면 책 정보, 사실적 독해를 시작했으면 쓰기, 그 밖에는 독서 일지 */
function firstTab(r) {
  if (!trimS(r.book.title)) return 'book';
  const started = ['f1', 'f2'].some((k) => trimS(r.answers[k])) || ['plot5', 'plot6'].some((k) => r.x[k].length > 2);
  return started ? 'write' : 'journal';
}

Object.assign(actions, {
  completeReview: async () => {
    const again = !!S.review.completed;
    if (!(await confirmBox(`${again ? '고친 글로 다시 완성할까요?' : '이 서평을 완성할까요?'}<br><span class="small muted">${PARENT_NOTE} 완성한 뒤에도 고쳐 쓸 수 있고, 완성을 취소할 수도 있어요.</span>`, again ? '다시 완성하기' : '서평 완성'))) return;
    await flushAll();
    const r = S.review, at = await api.completeReview(r.id);
    r.completed = { at, title: r.finalTitle, text: r.finalReview, bookTitle: r.book.title, author: r.book.author };
    refreshFinalBars(true);
    toast('서평을 완성했어요!');
  },
  cancelReview: async () => {
    if (!(await confirmBox('완성을 취소할까요?<br><span class="small muted">학부모 화면에서 이 서평이 바로 사라져요. 쓴 글과 받은 피드백은 그대로 남아요.</span>', '완성 취소'))) return;
    await api.cancelReview(S.review.id);
    S.review.completed = null;
    refreshFinalBars(true);
    toast('완성을 취소했어요. 쓴 글은 그대로 남아 있어요.');
  },
});

// 골라 쓰기, 내가 만든 질문, 교사 예시, 감정·마음 카드, 일지에서 보기
import { EMOTION_CARDS, FREE_ITEMS, FREE_MIN, MYQ_CHECKS, QUESTIONS, QUESTION_TAGS, STAGES } from '../content.js';
import { impBadge } from '../labels.js';
import { EDIT_STAGES, EXTRA_STAGE, freeDoneCount, freeItemDone, isLit, myqAnswered, rv, trimS } from '../progress.js';
import { S } from '../state.js';
import { $, ICON, closeModal, confirmBox, copyLong, esc, openModal, redrawModal, setHtml, shortTime, toast } from '../ui.js';
import { adviceFormat, buildBundle } from './advice.js';
import { flush, markRaw } from './autosave.js';
import { Q, qCard, rerenderPanel, stageFoot } from './editor.js';
import { charmapCard, conflictCard, hasCF } from './literature.js';
import { jSumTools, journalCurrent } from './journal.js';

/* ───── 서평 쓰기: 골라 쓰기 단계 ───── */
export function extraGroups() {
  const groups = [];
  STAGES.slice(1).forEach(st => {
    const items = st.slots.filter(s => FREE_ITEMS.includes(s));
    if (st.id === 'infer' && isLit()) items.push('conflictMap');
    if (items.length) groups.push({ st, items });
  });
  return groups;
}
export function itemTitle(k, genre) {
  const lit = (genre || S.review.genre) === 'literary';
  if (k === 'conflictMap') return '갈등 정리';
  if (k === 'f3' && lit) return '인물 관계도';
  return QUESTIONS[genre || S.review.genre][k].title;
}
export function itemPrompt(k) {
  if (k === 'conflictMap') return '이야기를 움직이는 외적 갈등과 내적 갈등을 정리해요.';
  if (k === 'f3' && isLit()) return '인물을 더하고 관계를 이어 관계도를 만들고, 인물 프로필을 써요.';
  return Q()[k].prompt;
}
/** 골라 쓰기 카드 접기: 쓴 내용은 남기고 목록 줄로 접어요. 접은 활동은 picks에 '~키'로 기억합니다. */
export function isFolded(k) { return (S.review.picks || []).includes('~' + k); }
export function foldBtn(k) { return S.stage === EDIT_STAGES.length - 1 ? '<button type="button" class="btn sm fold-btn" data-act="fold" data-k="' + k + '" title="쓴 내용은 남기고 접어요. 다시 열 수 있어요.">✕ 접기</button>' : ''; }
export function itemWritten(k) {
  const r = S.review;
  if (k === 'conflictMap') { const c = r.xo.conflictMap; const n = Object.keys(c).filter(x => typeof c[x] === 'string' && trimS(c[x])).length; return n ? '칸 ' + n + '개 씀' : ''; }
  if (k === 'f3' && isLit()) { const n = r.xo.charmap.chars.length; const m = trimS(rv('f3')).length; return (n ? '인물 ' + n + '명' : '') + (n && m ? ' · ' : '') + (m ? '메모 ' + m + '자' : ''); }
  const n = trimS(rv(k)).length; return n ? n + '자' : '';
}
export function isPicked(k) {
  const r = S.review;
  if (isFolded(k)) return false;
  if ((r.picks || []).includes(k)) return true;
  if (k === 'conflictMap') return hasCF(r);
  if (k === 'f3') return !!trimS(rv('f3')) || r.xo.charmap.chars.length > 0;
  return !!trimS(rv(k));
}
export function extraStagePanel() {
  const min = FREE_MIN, st = EXTRA_STAGE, r = S.review;
  let body = '<div class="free-count" id="freeCount">' + freeCountHtml() + '</div>' +
    '<p class="muted small u-m-n4-0-14">‘이 활동 하기’를 누르면 쓰는 칸이 열리고, 오른쪽 위 ‘✕ 접기’로 다시 접을 수 있어요(쓴 내용은 남아요). 서로 다른 독해 단계에서 고르면 생각이 더 넓어져요.</p>';
  extraGroups().forEach(g => {
    body += '<div class="pick-group" data-css="--c:' + g.st.color + '"><h4>' + esc(g.st.name) + ' <span class="muted small">' + esc(g.st.tag) + '</span></h4>';
    g.items.forEach(k => {
      if (isPicked(k)) {
        if (k === 'conflictMap') body += conflictCard();
        else if (k === 'f3' && isLit()) body += charmapCard();
        else body += qCard(k, false, { picked: true });
      } else {
        const q = Q()[k] || {}, wr = itemWritten(k), dn = freeItemDone(r, k);
        body += '<div class="pick-row' + (wr ? ' has' : '') + '" data-act="pick" data-k="' + k + '"><div><b>' + esc(itemTitle(k)) + '</b>' + (q.tags || []).map(t => ' <span class="chip tag">' + esc(t) + '</span>').join('') +
          (wr ? ' <span class="chip opt">쓴 내용 있음 · ' + esc(wr) + '</span>' + (dn ? ' <span class="chip done-chip">✓ 완료</span>' : '') : '') +
          '<p class="muted small">' + esc(itemPrompt(k)) + '</p></div><button class="btn sm pick-open" data-act="pick" data-k="' + k + '">' + (wr ? '다시 열기' : '이 활동 하기') + '</button></div>';
      }
    });
    body += '</div>';
  });
  body += myqSection();
  return '<div class="stage-top"><div class="stage-badge" data-css="background:' + st.color + '">✚</div><div><h2>' + esc(st.name) + ' <span class="muted u-fs-15 u-fw-600">· ' + esc(st.tag) + '</span></h2><p>사실적 독해 밖의 활동 가운데 ' + min + '가지 이상을 골라 써요. 더 많이 골라도 좋아요.</p></div></div>' +
    '<div class="stage-body">' + body + '</div><div class="stage-foot" id="stageFoot">' + stageFoot() + '</div>';
}
export function freeCountHtml() {
  const n = freeDoneCount(), min = FREE_MIN;
  let dots = '';
  for (let i = 0; i < Math.max(min, n); i++) dots += '<i class="' + (i < n ? 'on' : '') + '"></i>';
  return '<span class="dots">' + dots + '</span><span>골라 쓴 활동 <b>' + n + '</b> / ' + min + (n >= min ? ' · <b class="u-co-accent">완료!</b>' : '') + '</span>';
}

/* ═══════════════════════ 내가 만든 질문 (골라 쓰기) ═══════════════════════ */
export function myqList() { const x = S.review.xo; if (!Array.isArray(x.myqs)) x.myqs = []; return x.myqs; }
export function myqById(id) { return myqList().filter(q => q.id === id)[0] || null; }
export function myqSave() { markRaw('myqs', JSON.stringify(myqList())); }
export function myqStep(q) { return trimS(q.final) ? 'answer' : (q.step === 'refine' ? 'refine' : 'make'); }
export function myqSection() {
  const list = myqList(), done = list.filter(myqAnswered).length;
  const ready = list.filter(q => myqStep(q) === 'make');
  const tags = QUESTION_TAGS;
  return '<div class="pick-group myq-group u-c-b45309" id="myqWrap"><h4>내가 만든 질문 <span class="muted small">주어진 질문 말고 내가 더 묻고 싶은 질문</span></h4>' +
    '<p class="small u-m-n2-0-8">질문을 만들고(1) 원하면 제미나이에게 다듬기 도움을 받은 뒤(2) 답을 써요(3). 질문은 몇 개든 만들 수 있고, 답까지 쓴 질문이 하나라도 있으면 <b>골라 쓰기 한 가지</b>로 세요.' + (done ? ' <span class="chip opt">답까지 쓴 질문 ' + done + '개</span>' : '') + '</p>' +
    '<details class="myq-tags"><summary class="small">질문 종류 살펴보기</summary><div class="myq-tag-list">' + tags.map(t => '<span><b>' + esc(t[0]) + '</b> ' + esc(t[1]) + '</span>').join('') + '</div></details>' +
    list.map(myqCard).join('') +
    '<div class="btn-row u-mt-8"><button class="btn sm primary" data-act="myqNew">+ 질문 만들기</button>' +
    (ready.length >= 2 ? '<button class="btn sm gem" data-act="myqCopyAll">' + ICON.spark + ' 만든 질문 한 번에 다듬기</button><span class="muted small">질문 만들기 단계의 질문을 모두 한 번에 복사해요</span>' : '') + '</div>' + '</div>';
}
export function myqCard(q, i) {
  const step = myqStep(q), steps = [['make', '1 질문 만들기'], ['refine', '2 다듬기'], ['answer', '3 답 쓰기']];
  const idx = steps.map(x => x[0]).indexOf(step);
  const head = '<div class="myq-h"><b>질문 ' + (i + 1) + '</b><span class="myq-steps">' + steps.map((x, k) => '<span class="' + (k === idx ? 'on' : k < idx ? 'done' : '') + '">' + x[1] + '</span>').join('') + '</span>' +
    (myqAnswered(q) ? '<span class="ok u-ml-auto u-co-accent u-fw-700 u-fs-13">✓ 완료</span>' : '') +
    '<button class="btn ghost sm' + (myqAnswered(q) ? '' : ' u-ml-auto') + '" data-act="myqDel" data-id="' + q.id + '" title="이 질문 지우기">지우기</button></div>';
  const tagChips = sel => '<div class="starter-row"><span class="muted small">질문 종류</span>' + QUESTION_TAGS.map(t => '<button type="button" class="chip tag' + (sel === t[0] ? ' on' : '') + '" data-act="myqTag" data-id="' + q.id + '" data-t="' + esc(t[0]) + '" title="' + esc(t[1]) + '">' + esc(t[0]) + '</button>').join('') + '</div>';
  let body = '';
  if (step === 'make') {
    const chk = q.checks || [];
    body = '<textarea data-mq="' + q.id + '|draft" data-auto rows="2" placeholder="예: 윤재가 곤이를 끝까지 믿을 수 있었던 까닭은 무엇일까?">' + esc(q.draft || '') + '</textarea>' + tagChips(q.tag) +
      '<div class="myq-checks"><span class="muted small u-fw-700">보내기 전에 스스로 확인</span>' + MYQ_CHECKS.map((c, k) => '<label class="check small"><input type="checkbox" data-act="myqChk" data-id="' + q.id + '" data-k="' + k + '"' + (chk[k] ? ' checked' : '') + '> ' + esc(c) + '</label>').join('') + '</div>' +
      '<div class="btn-row"><button class="btn sm gem" data-act="myqCopy" data-id="' + q.id + '"' + (trimS(q.draft).length >= 5 ? '' : ' disabled') + '>' + ICON.spark + ' 제미나이에게 다듬기 도움받기</button>' +
      '<button class="btn sm" data-act="myqDirect" data-id="' + q.id + '"' + (trimS(q.draft).length >= 5 ? '' : ' disabled') + '>다듬지 않고 확정</button></div>' +
      '<p class="muted small">‘도움받기’를 누르면 내 질문과 지금까지 쓴 기록이 프롬프트와 함께 복사돼요. 제미나이 채팅창에 붙여 넣기만 하면 돼요. 다듬기는 하지 않아도 괜찮아요.</p>';
  } else if (step === 'refine') {
    body = '<div class="myq-first"><span class="muted small">처음 질문' + (q.tag ? ' · ' + esc(q.tag) : '') + '</span><p>' + esc(q.draft) + '</p></div>' +
      '<div class="field"><label>제미나이 답 붙여넣기 <span class="muted small u-fw-500">' + (q.batchNo ? '여러 질문을 함께 보냈다면 답에서 <b>[질문 ' + q.batchNo + ']</b> 부분을 붙여 넣어요' : '받은 답을 붙여 넣어요 (선택)') + '</span></label><textarea data-mq="' + q.id + '|advice" data-auto rows="4" placeholder="제미나이의 답을 붙여 넣어요">' + esc(q.advice || '') + '</textarea></div>' +
      '<div class="field"><label>확정할 질문 <span class="muted small u-fw-500">조언을 참고해 내 손으로 고쳐요</span></label><textarea data-mq="' + q.id + '|edit" data-auto rows="2">' + esc(q.edit !== undefined ? q.edit : q.draft) + '</textarea></div>' + tagChips(q.tag) +
      '<div class="btn-row"><button class="btn sm primary" data-act="myqConfirm" data-id="' + q.id + '">질문 확정</button><button class="btn sm ghost" data-act="myqCopy" data-id="' + q.id + '">다시 복사</button><button class="btn sm ghost" data-act="myqBack" data-id="' + q.id + '">처음 질문 고치기</button></div>';
  } else {
    const changed = trimS(q.draft) && trimS(q.draft) !== trimS(q.final);
    body = '<p class="myq-final">' + esc(q.final) + (q.tag ? ' <span class="chip tag">' + esc(q.tag) + ' 질문</span>' : '') + '</p>' +
      (changed ? '<p class="muted small">처음 질문: ' + esc(q.draft) + '</p>' : '') +
      (trimS(q.advice) ? '<details class="small"><summary>제미나이 조언 보기</summary><div class="advice-text u-mt-6">' + adviceFormat(q.advice) + '</div></details>' : '') +
      '<textarea data-mq="' + q.id + '|answer" data-auto rows="4" placeholder="내 질문에 대한 내 생각을 근거(장면, 쪽수)와 함께 써요">' + esc(q.answer || '') + '</textarea>' +
      '<div class="qtools"><span class="btn-row"><button class="btn ghost sm" data-act="myqEdit" data-id="' + q.id + '">질문 고치기</button></span><span id="mqc-' + q.id + '">' + trimS(q.answer).length + '자</span></div>';
  }
  return '<div class="qcard myq-card' + (myqAnswered(q) ? ' done' : '') + '" data-myq="' + q.id + '">' + head + body + '</div>';
}
export function myqBundle(list) {
  const base = buildBundle({ sel: { fact: true, extra: true, final: true }, plain: true }), cut = base.indexOf('--- 아래는 학생의 독서 기록입니다 ---');
  const L = [S.review.myqPrompt || '', '', cut >= 0 ? base.slice(cut) : ''];
  const done = myqList().filter(q => trimS(q.final) && !list.includes(q));
  if (done.length) { L.push('', '[이미 확정한 내가 만든 질문]'); done.forEach(q => { L.push('- ' + q.final); }); }
  L.push('', '[다듬을 질문]');
  list.forEach((q, k) => { L.push('[질문 ' + (k + 1) + ']' + (q.tag ? ' (질문 종류: ' + q.tag + ')' : '') + ' ' + trimS(q.draft)); });
  return L.join('\n');
}
export function myqCopyList(list) {
  flush();
  list.forEach((q, k) => { q.step = 'refine'; q.batchNo = list.length > 1 ? k + 1 : 0; if (q.edit === undefined) q.edit = q.draft; });
  const text = myqBundle(list);
  myqSave(); rerenderPanel();
  return copyLong(text, '복사했어요! 제미나이 채팅창에 붙여 넣고, 받은 답을 질문 아래 칸에 붙여 넣으세요.');
}
export function myqLines(r) { return (((r.xo || {}).myqs) || []).filter(q => trimS(q.final)); }

/* ───── 참고 상자: 앞에서 쓴 답 ───── */
export function refBoxHtml(q) {
  if (!q.ref) return '';
  const v = trimS(rv(q.ref));
  return '<div class="ref-box"><div class="ref-t">' + esc(q.refLabel || '앞에서 쓴 내용') + '</div>' +
    (v ? '<div class="ref-v">' + esc(v) + '</div>' : '<div class="muted small">아직 쓰지 않았어요. ' + '‘' + esc(Q()[q.ref].title) + '’ 활동을 먼저 골라 써 보세요.' + '</div>') + '</div>';
}

/* ───── 교사 예시 ───── */
export function exampleText(key) { return String(S.review.examples[key] || ''); }
export const EX_OWN_HEAD = { jSummary: '오늘 읽은 내용 (좋은 예와 아쉬운 예)', journal: '독서 일지' };
export function exampleBtn(key) {
  if (!exampleText(key)) return '';
  if (EX_OWN_HEAD[key]) return '<button class="btn ghost sm ex-btn" data-act="exToggle" data-k="' + key + '">' + (S.exOpen[key] ? '교사 예시 닫기' : '교사 예시') + '</button>';
  return '<button class="btn ghost sm ex-btn" data-act="exToggle" data-k="' + key + '">' + (S.exOpen[key] ? '예시 닫기' : '예시 보기') + '</button>';
}
export function exampleBox(key) {
  if (!S.exOpen[key] || !exampleText(key)) return '';
  if (EX_OWN_HEAD[key]) return '<div class="ex-box"><div class="ex-head">교사 예시 · ' + EX_OWN_HEAD[key] + '</div><div class="ex-text">' + esc(exampleText(key)) + '</div>' +
    '<p class="muted small">쓰는 방법을 참고하는 예시예요. 그대로 따라 쓰지 말고, 내 책과 내 생각으로 써요.</p></div>';
  return '<div class="ex-box"><div class="ex-head">교사 예시 · ' + esc(S.review.examples.book || '') + '</div><div class="ex-text">' + esc(exampleText(key)) + '</div>' +
    '<p class="muted small">쓰는 방법을 참고하는 예시예요. 그대로 따라 쓰지 말고, 내가 읽은 책과 내 생각으로 써요.</p></div>';
}

/* ───── 감정·마음 카드 ───── */
export function chipsOf(slot) { const c = S.review.chips || {}; return c[slot] || []; }
export function emotionBarHtml(slot, q) {
  if (q.cards !== 'emotion') return '';
  const ch = chipsOf(slot);
  return '<div class="emo-bar"><button class="btn sm" data-act="emoOpen" data-slot="' + slot + '">참고하기 · 감정·마음 카드</button>' +
    (ch.length ? ch.map(w => '<span class="emo-chip">' + esc(w) + '<button type="button" data-act="emoDel" data-slot="' + slot + '" data-w="' + esc(w) + '" title="빼기">×</button></span>').join('') : '<span class="muted small">고른 카드가 여기에 떠요. 카드 낱말을 넣어 내 문장으로 써요.</span>') + '</div>';
}
export function emoModalHtml(slot) {
  const ch = chipsOf(slot);
  return '<div class="modal-head"><h3>감정·마음 카드 <span class="pill-n">' + ch.length + ' / 6</span></h3><button class="btn primary sm" data-act="emoDone">다 골랐어요</button></div>' +
    '<div class="modal-body"><p class="small u-mb-10">인물의 말과 행동을 떠올리며, 그 속에 숨은 <b>감정</b>과 <b>바라는 마음</b>을 골라 보세요. 6장까지 고를 수 있어요.</p>' +
    EMOTION_CARDS.map(g => '<div class="emo-grp' + (g.want ? ' want' : '') + '" data-css="--ec:' + g.color + '"><h4>' + esc(g.group) + (g.want ? ' <span class="muted small u-fw-500">인물이 진짜 바라는 것</span>' : '') + '</h4><div class="emo-words">' +
      g.words.map(w => '<button type="button" class="emo-w' + (ch.includes(w) ? ' on' : '') + '" data-act="emoToggle" data-w="' + esc(w) + '">' + esc(w) + '</button>').join('') + '</div></div>').join('') + '</div>';
}

/* ───── 독서 일지에서 보기 (서평 질문 옆) ───── */
export const JLINK = { f1: ['summary'], f2: ['quote'], i1: ['wonder'], i2: ['wonder', 'learn'], i3: ['wonder'], c1: ['feel', 'wonder'], c2: ['wonder'], e1: ['feel'], e2: ['feel'], e3: ['feel'], r1: ['learn'], r3: ['learn'], m1: ['feel', 'learn'] };
export const JLABEL = { summary: '오늘 읽은 내용', quote: '인상 깊은 문장', learn: '새로 알게 된 것·든 생각', feel: '느낀 점', wonder: '궁금한 점' };
export function journalRefHtml(slot) {
  const keys = JLINK[slot]; if (!keys || !S.review.journals) return '';
  const rows = [];
  S.review.journals.slice().reverse().forEach(j => {
    keys.forEach(k => {
      const v = trimS(j[k]); if (!v) return;
      rows.push('<li><span class="chip">' + esc(JLABEL[k]) + '</span> ' + (k === 'quote' ? '(' + esc(j.quotePage || '○') + '쪽) “' + esc(v) + '”' + (trimS(j.quoteWhy) ? ' — ' + esc(j.quoteWhy) : '') : esc(v)) +
        ' <span class="muted small">' + esc(shortTime(j.createdAt).slice(0, 5)) + (j.pages ? ' · ' + esc(j.pages) + '쪽' : '') + '</span></li>');
    });
  });
  if (!rows.length) return '';
  return '<details class="jref"><summary>내 독서 일지에서 보기 (' + rows.length + ')</summary><ul>' + rows.join('') + '</ul><p class="muted small">일지에 쓴 생각 가운데 하나를 골라, 더 자세히 키워서 써 보세요.</p></details>';
}
export function exampleBtnRow(key) { const b = exampleBtn(key); return b ? '<div class="btn-row u-mt-8">' + b + '</div>' + exampleBox(key) : ''; }
export function myqTeacherBlock(r) {
  const list = (((r.xo || {}).myqs) || []).filter(q => trimS(q.draft) || trimS(q.final));
  if (!list.length) return '';
  return '<div class="tr-stage u-c-b45309"><h4>내가 만든 질문 (' + list.length + ')' + impBadge(r, 'myqs') + '</h4>' + list.map(q => {
    const changed = trimS(q.final) && trimS(q.draft) && trimS(q.final) !== trimS(q.draft);
    return '<div class="tr-q"><div class="qt">' + (trimS(q.final) ? esc(q.final) : '(아직 확정 전) ' + esc(q.draft)) + (q.tag ? ' <span class="chip tag">' + esc(q.tag) + '</span>' : '') + '</div>' +
      (changed ? '<div class="muted small">처음 질문: ' + esc(q.draft) + '</div>' : '') +
      (trimS(q.advice) ? '<details class="small"><summary>제미나이 조언 보기</summary><div class="advice-text u-mt-6">' + adviceFormat(q.advice) + '</div></details>' : (trimS(q.final) ? '<div class="muted small">다듬지 않고 확정</div>' : '')) +
      '<div class="a' + (trimS(q.answer) ? '' : ' empty-a') + '">' + (trimS(q.answer) ? esc(q.answer) : '답을 쓰지 않음') + '</div></div>';
  }).join('') + '</div>';
}
export function rerenderJournalEx() { const b = $('#jEx'); if (b) setHtml(b, exampleBtnRow('journal')); const c = $('#jEx-sum'); if (c) { const j = journalCurrent(); setHtml(c, jSumTools(j ? trimS(j.summary).length : 0)); } }

export const actions = {
  pick: function (el) {
    const r = S.review; r.picks = (r.picks || []).filter(k => k !== el.dataset.k && k !== '~' + el.dataset.k).concat([el.dataset.k]);
    markRaw('picks', JSON.stringify(r.picks)); rerenderPanel();
    const card = document.querySelector('[data-card="' + el.dataset.k + '"]') || (el.dataset.k === 'f3' ? $('#cmWrap') : el.dataset.k === 'conflictMap' ? $('#cfWrap') : null);
    if (card) { card.scrollIntoView({ block: 'center' }); const ta = card.querySelector('textarea'); if (ta) ta.focus(); }
  },
  fold: function (el) {
    const r = S.review, k = el.dataset.k;
    r.picks = (r.picks || []).filter(x => x !== k && x !== '~' + k);
    if (itemWritten(k)) r.picks.push('~' + k);
    markRaw('picks', JSON.stringify(r.picks)); rerenderPanel();
    if (itemWritten(k)) toast('쓴 내용은 그대로 남아 있어요. ‘다시 열기’로 이어 쓸 수 있어요.');
  },
  unpick: function (el) { const r = S.review; r.picks = (r.picks || []).filter(k => k !== el.dataset.k); markRaw('picks', JSON.stringify(r.picks)); rerenderPanel(); },
  exToggle: function (el) {
    S.exOpen[el.dataset.k] = !S.exOpen[el.dataset.k];
    if (el.dataset.k === 'journal' || el.dataset.k === 'jSummary') { rerenderJournalEx(); return; }
    rerenderPanel();
  },
  emoOpen: function (el) { flush(); S.emoSlot = el.dataset.slot; openModal(emoModalHtml(S.emoSlot), { mid: true }); },
  emoToggle: function (el) {
    const r = S.review, slot = S.emoSlot; r.chips = r.chips || {};
    const arr = (r.chips[slot] = r.chips[slot] || []), w = el.dataset.w, i = arr.indexOf(w);
    if (i >= 0) arr.splice(i, 1); else if (arr.length >= 6) { toast('카드는 6장까지 고를 수 있어요.', true); return; } else arr.push(w);
    markRaw('chips', JSON.stringify(r.chips));
    redrawModal(emoModalHtml(slot), { mid: true });
  },
  emoDone: function () { closeModal(); rerenderPanel(); },
  emoDel: function (el) { const r = S.review, arr = (r.chips || {})[el.dataset.slot] || []; const i = arr.indexOf(el.dataset.w); if (i >= 0) arr.splice(i, 1); markRaw('chips', JSON.stringify(r.chips)); rerenderPanel(); },
  myqNew: function () {
    const q = { id: 'q' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36), draft: '', tag: '', step: 'make', checks: [], createdAt: new Date().toISOString().slice(0, 16) };
    myqList().push(q); myqSave(); rerenderPanel();
    const t = document.querySelector('[data-myq="' + q.id + '"] textarea'); if (t) { t.scrollIntoView({ block: 'center' }); t.focus(); }
  },
  myqDel: function (el) {
    confirmBox('이 질문을 지울까요? 쓴 답도 함께 지워져요.', '지우기', true).then(ok => {
      if (!ok) return;
      S.review.xo.myqs = myqList().filter(q => q.id !== el.dataset.id); myqSave(); rerenderPanel();
    });
  },
  myqTag: function (el) { const q = myqById(el.dataset.id); if (!q) return; q.tag = q.tag === el.dataset.t ? '' : el.dataset.t; myqSave(); rerenderPanel(); },
  myqChk: function (el) { const q = myqById(el.dataset.id); if (!q) return; q.checks = q.checks || []; q.checks[+el.dataset.k] = el.checked; myqSave(); },
  myqCopy: function (el) { const q = myqById(el.dataset.id); if (q) return myqCopyList([q]); },
  myqCopyAll: function () {
    const list = myqList().filter(q => myqStep(q) === 'make' && trimS(q.draft).length >= 5);
    if (!list.length) { toast('먼저 질문을 써 주세요.', true); return; }
    return myqCopyList(list);
  },
  myqDirect: function (el) { const q = myqById(el.dataset.id); if (!q) return; q.final = trimS(q.draft); q.step = 'answer'; myqSave(); rerenderPanel(); toast('질문을 확정했어요. 이제 답을 써 보세요.'); },
  myqConfirm: function (el) {
    const q = myqById(el.dataset.id); if (!q) return;
    const v = trimS(q.edit !== undefined ? q.edit : q.draft);
    if (v.length < 5) { toast('확정할 질문을 써 주세요.', true); return; }
    q.final = v; q.step = 'answer'; myqSave(); rerenderPanel(); toast('질문을 확정했어요. 이제 답을 써 보세요.');
  },
  myqBack: function (el) { const q = myqById(el.dataset.id); if (!q) return; q.step = 'make'; q.batchNo = 0; myqSave(); rerenderPanel(); },
  myqEdit: function (el) { const q = myqById(el.dataset.id); if (!q) return; q.edit = q.final; q.final = ''; q.step = 'refine'; myqSave(); rerenderPanel(); },
};

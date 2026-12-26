// 교사: 현황판, 학생별 모아 보기, 서평 보기와 피드백
import * as api from '../api.js';
import { BOOK_FIELDS, QUESTIONS, STAGES } from '../content.js';
import { genreChip, impBadge, impSummary, roomTitle, stageShort, studentLabel } from '../labels.js';
import { go, reload, render } from '../nav.js';
import { EDIT_STAGES, jHasContent, parseX, requiredSet, visibleSlots } from '../progress.js';
import { adviceView } from '../review/advice.js';
import { chipsHtml } from '../review/editor.js';
import { journalBody, journalComments } from '../review/journal.js';
import { litView } from '../review/literature.js';
import { myqTeacherBlock } from '../review/questions.js';
import { tailsTeacherBlock } from '../review/tails.js';
import { S } from '../state.js';
import { $, closeModal, confirmBox, esc, fail, loadingBox, openModal, redrawModal, shortTime, toast } from '../ui.js';
import { pubFbItem } from './peers.js';

/* ═══════════════════════ 교사: 현황판 ═══════════════════════ */

export function dashView() {
  const head = '<div class="page-head"><div><h1>현황판</h1><p>학생 한 명이 한 줄이에요. 학생을 누르면 서평과 독서 일지를 한 화면에서 모두 볼 수 있어요.</p></div><button class="btn" data-act="refreshDash">새로 고침</button></div>';
  const filters = '<div class="filters"><select id="dashFilter">' + roomOptions(S.dashFilter, true) + '</select>' +
    '<select id="dashSort">' + [['class', '기수·반·번호 순'], ['wait', '피드백 기다리는 순'], ['recent', '최근 활동 순'], ['low', '활동 적은 순']].map(o => '<option value="' + o[0] + '"' + (S.dashSort === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select>' +
    '<input type="search" id="dashSearch" placeholder="이름 검색" value="' + esc(S.search) + '">' +
    '<label class="check"><input type="checkbox" id="dashWait"' + (S.dashWait ? ' checked' : '') + '>피드백 기다리는 학생만</label></div>';
  if (!S.dash) return head + filters + loadingBox();
  const waitOf = s => s.reviews.filter(r => r.progress >= 50 && r.feedback === 'none').length;
  const total = s => s.reviews.length + (s.journals || 0);
  let students = S.dash.slice();
  if (S.search) students = students.filter(s => String(s.name).includes(S.search));
  if (S.dashWait) students = students.filter(s => waitOf(s) > 0);
  if (S.dashSort === 'wait') students.sort((a, b) => waitOf(b) - waitOf(a));
  if (S.dashSort === 'recent') students.sort((a, b) => (a.last || '') < (b.last || '') ? 1 : -1);
  if (S.dashSort === 'low') students.sort((a, b) => total(a) - total(b));
  const real = students.filter(s => !s.demo), demo = students.filter(s => s.demo);
  const sum = f => real.reduce((a, s) => a + f(s), 0);
  const stats = '<div class="stats"><div class="stat"><div class="v">' + real.length + '</div><div class="l">학생</div></div>' +
    '<div class="stat"><div class="v">' + sum(s => s.reviews.length) + '</div><div class="l">서평</div></div>' +
    '<div class="stat"><div class="v">' + sum(s => s.journals || 0) + '</div><div class="l">독서 일지</div></div>' +
    '<div class="stat"><div class="v">' + sum(waitOf) + '</div><div class="l">피드백을 기다리는 서평</div></div></div>';
  const cell = (n, extra) => n ? '<td class="num">' + n + (extra || '') + '</td>' : '<td class="num dim">0</td>';
  const row = s => {
    const done = s.reviews.filter(r => r.completedAt).length, w = waitOf(s);
    return '<tr class="click" data-act="openStudent" data-id="' + esc(s.id) + '"><td><strong>' + esc(s.name) + '</strong>' + (s.demo ? ' <span class="chip demo">교사 시범</span>' : '') +
      '<div class="small muted">' + (s.demo ? '' : '(' + esc(s.cohort) + ')기 ' + esc(s.class_no) + '반 ' + esc(s.number) + '번') + (s.rooms.length ? (s.demo ? '' : ' · ') + esc(s.rooms.map(roomName).filter(Boolean).join(', ')) : '') + '</div></td>' +
      cell(s.reviews.length, done ? ' <span class="small muted">(완성 ' + done + ')</span>' : '') + cell(s.journals) +
      '<td class="small">' + (s.last ? esc(shortTime(s.last)) : '<span class="dim">—</span>') + '</td>' +
      '<td class="num">' + (w ? '<span class="chip wait">' + w + '</span>' : '<span class="dim">—</span>') + '</td></tr>';
  };
  const table = '<div class="table-wrap"><table class="table"><tr><th>학생</th><th class="u-ta-center">서평</th><th class="u-ta-center">독서 일지</th><th>최근 활동</th><th class="u-ta-center">피드백 대기</th></tr>' +
    (real.length ? real.map(row).join('') : '<tr><td colspan="5"><div class="empty u-m-8-0">해당하는 학생이 없어요.</div></td></tr>') +
    (demo.length ? '<tr><td colspan="5" class="small muted u-bg-surface-2">교사 시범 (통계에서 빠져요)</td></tr>' + demo.map(row).join('') : '') + '</table></div>';
  return head + filters + stats + table + '<p class="small muted u-mt-8">피드백 대기 = 진행률 50% 이상인데 피드백이 없는 서평</p>';
}

/* ───── 교사: 학생별 모아 보기 ───── */
export function studentOverviewView() {
  const o = S.ov;
  let out = '<div class="btn-row u-mb-10"><button class="btn sm ghost" data-act="nav" data-view="dash">← 현황판</button></div>';
  if (!o) return out + loadingBox('학생 활동을 모으는 중…');
  const p = o.profile;
  out += '<div class="ov-head"><h1>' + esc(p.name) + '</h1>' + (o.demo ? '<span class="chip demo">교사 시범</span>' : '<span class="muted">(' + esc(p.cohort) + ')기 ' + esc(p.class_no) + '반 ' + esc(p.number) + '번</span>') +
    '<span class="small muted">' + o.rooms.map(r => esc(roomTitle(r))).join(' · ') + '</span></div>';
  const tabs = [['reviews', '서평', o.reviews.length], ['journals', '독서 일지', o.journals.length], ...(S.me.stage3 ? [['discuss', '모둠 토의', o.discuss.length]] : [])];
  out += '<div class="tabs">' + tabs.map(t => '<button data-act="ovTab" data-k="' + t[0] + '" class="' + (S.ovTab === t[0] ? 'on' : '') + '">' + t[1] + ' <span class="pill-n">' + t[2] + '</span></button>').join('') + '</div>';
  const empty = m => '<div class="empty">' + m + '</div>';
  if (S.ovTab === 'reviews') out += o.reviews.length ? '<p class="small muted u-mb-8">서평을 누르면 내용을 보고 피드백을 쓸 수 있어요.</p><div class="rchips">' + o.reviews.map(rchip).join('') + '</div>' : empty('아직 쓴 서평이 없어요.');
  if (S.ovTab === 'journals') out += o.journals.length ? '<div class="ov-grid">' + o.journals.map(j => {
    const f = (l, v) => v ? '<div class="lab">' + l + '</div><div class="txt">' + esc(v) + '</div>' : '';
    return '<div class="ov-card"><h3>『' + esc(j.title || '제목 없음') + '』</h3><div class="small muted">' + esc(shortTime(j.createdAt)) + (j.pages ? ' · ' + esc(j.pages) + '쪽' : '') + (j.commentCount ? ' · 댓글 ' + j.commentCount : '') + '</div>' +
      f('오늘 읽은 내용', j.summary) + f('인상 깊은 문장' + (j.quotePage ? ' (' + esc(j.quotePage) + '쪽)' : ''), j.quote) + f('새롭게 알게 된 것·새로 든 생각', j.learn) + f('느낀 점', j.feel) + f('궁금한 점', j.wonder) + '</div>';
  }).join('') + '</div>' : empty('아직 쓴 독서 일지가 없어요.');
  if (S.ovTab === 'discuss') out += o.discuss.length ? `<div class="ov-grid">${o.discuss.map(discussCard).join('')}</div>` : empty('참여한 모둠 토의가 없어요.');
  return out;
}

function discussCard(d) {
  const f = (l, v) => (v ? `<div class="lab">${l}</div><div class="txt">${esc(v)}</div>` : '');
  return `<div class="ov-card"><h3>${esc(d.title)}</h3><div class="small muted">${esc(d.room)} · ${esc(d.group)} · ${esc(d.members.join(', '))}</div>${f('이 학생이 낸 논제', d.topic)}${d.lines.length ? f(`이 학생의 말 ${d.lines.length}개`, d.lines.map((l) => `• ${l}`).join('\n')) : '<div class="lab">이 학생의 말 없음</div>'}${f('모둠 정리', d.summary)}<div class="u-mt-8"><button class="btn sm" data-act="ovSession" data-id="${esc(d.id)}">토의 전체 보기</button></div></div>`;
}
export function rchip(r) {
  const stages = EDIT_STAGES;
  const st = stages[Math.min(r.stageReached, stages.length - 1)];
  const stageText = r.stageReached >= stages.length ? '완료' : stageShort(st);
  const color = r.stageReached >= stages.length ? 'var(--accent)' : st.color;
  const fb = r.feedback === 'seen' ? 'on-f' : r.feedback === 'unseen' ? 'on-fu' : '';
  return '<button class="rchip" data-act="openTR" data-id="' + esc(r.id) + '" title="' + esc(r.title || '제목 없음') + '">' +
    '<span class="t">' + (r.genre === 'nonfiction' ? '<span class="chip non u-p-0-5 u-mr-4">비</span>' : '<span class="chip lit u-p-0-5 u-mr-4">문</span>') + esc(r.title || '제목 없음') + '</span>' +
    '<span class="row"><span class="pbar"><i data-css="width:' + r.progress + '%;background:' + color + '"></i></span>' + r.progress + '%</span>' +
    '<span class="row"><span>' + esc(stageText) + (r.extraCount ? ' · 추가 ' + r.extraCount : '') + '</span><span class="icons u-ml-auto">' +
    '<i class="ico ' + (r.journalCount ? 'on-j' : '') + '" title="독서 일지 ' + (r.journalCount || 0) + '편">일' + (r.journalCount || '') + '</i><i class="ico ' + (r.hasAdvice ? 'on-g' : '') + '" title="제미나이 조언">G</i><i class="ico ' + (r.finalLen ? 'on-r' : '') + '" title="서평 ' + (r.finalLen || 0) + '자">서</i><i class="ico ' + (r.completedAt ? 'on-r' : '') + '" title="' + (r.completedAt ? '완성함' : '완성 전') + '">완</i><i class="ico ' + fb + '">피</i></span></span></button>';
}

/* ───── 교사: 서평 보기·피드백 ───── */
export function openTR(id) {
  const wait = { loading: true };
  S.trTab = 'fb'; S.tr = wait;
  openModal(loadingBox('서평을 여는 중…'), { wide: true });
  api.teacherReview(S.me, id).then(r => { if (S.tr !== wait || !$('#modal-root .loading')) return; parseX(r); S.tr = r; renderTR(); }).catch(e => { closeModal(); fail(e); });
}

export function renderTR() {
  const r = S.tr; if (!r || r.loading) return;
  const q = QUESTIONS[r.genre];
  const bookRows = BOOK_FIELDS.map(f => '<dt>' + esc(f.label) + '</dt><dd>' + (esc(r.book[f.key]) || '<span class="muted">—</span>') + impBadge(r, f.key) + '</dd>').join('');
  const stagesHtml = STAGES.slice(1).map((st, j) => {
    const i = j + 1;
    const req = requiredSet(st);
    if (i > 1 && !visibleSlots(st, r).length && !litView(r, st.id)) return '';
    return '<div class="tr-stage" data-css="--c:' + st.color + '"><h4>' + esc(st.name) + '</h4>' +
      st.slots.map(s => {
        const a = String(r.answers[s] || '').trim();
        if (!visibleSlots(st, r).includes(s)) return '';
        return '<div class="tr-q"><div class="qt">' + esc(q[s].title) + (req[s] ? ' <span class="chip req">필수</span>' : ' <span class="chip opt">고른 활동</span>') + impBadge(r, s) + '</div>' + chipsHtml(r, s) + '<div class="a' + (a ? '' : ' empty-a') + '">' + (a ? esc(a) : '쓰지 않음') + '</div></div>';
      }).join('') + litView(r, st.id) + '</div>';
  }).join('');
  let side = '';
  if (S.trTab === 'fb') {
    side = '<div class="field"><label>전체 피드백</label><textarea id="tfOverall" rows="5" data-auto placeholder="서평 전체에 대한 피드백을 써 주세요.">' + esc(r.feedback.overall) + '</textarea></div>' +
      '<p class="small u-fw-700 u-mb-6">단계별 피드백 <span class="muted u-fw-500">(학생 화면의 해당 단계 위에 보여요)</span></p>' +
      STAGES.slice(1).map(st => {
        const v = (r.feedback.stages || {})[st.id] || '';
        return '<details class="stage-fb"' + (v ? ' open' : '') + '><summary data-css="color:' + st.color + '">' + esc(st.name) + '</summary><textarea data-tfs="' + st.id + '" rows="3">' + esc(v) + '</textarea></details>';
      }).join('') +
      '<div class="btn-row u-mt-12"><button class="btn primary" data-act="saveFeedback">피드백 저장</button>' +
      (r.feedback.at ? '<span class="muted small">' + esc(r.feedback.by) + ' · ' + esc(shortTime(r.feedback.at)) + ' · ' + (r.feedback.seen ? '학생 확인함' : '학생 확인 전') + '</span>' : '') + '</div>';
  } else if (S.trTab === 'pub') {
    side = '<p class="muted small u-mb-10">' + (r.shared ? '학생이 이 서평을 친구에게 공개했어요 (' + esc(shortTime(r.sharedAt)) + '). ' : '지금은 친구에게 공개하지 않은 서평이에요. ') + '알맞지 않은 피드백은 지울 수 있어요.</p>' +
      (r.pubFb.length ? r.pubFb.map(pubFbItem).join('') : '<div class="empty u-p-24">아직 친구 피드백이 없어요.</div>');
  } else if (S.trTab === 'adv') {
    side = (r.advice ? impBadge(r, 'advice') + adviceView(r.advice) + '<p class="muted small u-m-8-0-16">학생이 저장한 시각: ' + esc(shortTime(r.adviceAt)) + '</p>' : '<div class="empty u-p-24">지금 저장된 제미나이 조언이 없어요.</div>');
  } else {
    side = guardianTab(r);
  }
  const jl = (r.journals || []).filter(jHasContent);
  const journalBlock = jl.length ? '<div class="tr-stage u-c-0f766e"><h4>독서 일지 (' + jl.length + ')</h4>' + jl.map(j => '<div class="tr-q"><div class="qt">' + esc(j.qText ? '회차 일지' : '일지') + (j.pages ? ' · ' + esc(j.pages) + '쪽' : '') + ' · ' + esc(shortTime(j.createdAt)) + impBadge(r, 'j:' + j.entryId) + '</div><div class="a">' + journalBody(j) + journalComments(j, false) + '</div></div>').join('') + '</div>' : '';
  const html = '<div class="modal-head"><div class="u-fx-1 u-mw-0"><div class="btn-row">' + genreChip(r.genre) + (r.roomName ? '<span class="chip">' + esc(r.roomName) + '</span>' : '') + '<span class="chip">' + r.progress + '%</span>' + '<span class="chip">골라 쓴 활동 ' + r.extraCount + '가지</span>' + impSummary(r) + '</div>' +
    '<h3 class="u-mt-4">' + esc(r.book.title || '제목 없는 서평') + ' <span class="muted u-fs-14 u-fw-600">— ' + studentLabel(r.student) + '</span></h3></div><button class="btn ghost" data-act="closeModal">닫기 ✕</button></div>' +
    '<div class="tr-grid"><div class="tr-answers"><dl class="book-info">' + bookRows + '</dl>' + stagesHtml +
    '<div class="tr-stage u-c-accent"><h4>서평 글' + (r.completed ? ' <span class="chip done-chip">완성 ' + esc(shortTime(r.completed.at)) + '</span>' : ' <span class="chip">완성 전</span>') + '</h4>' +
    (String(r.finalReview || '').trim() ? '<div class="tr-q">' + (r.finalTitle ? '<div class="qt u-fs-15 u-co-ink">' + esc(r.finalTitle) + '</div>' : '') + '<div class="a">' + esc(r.finalReview) + '</div><div class="muted small u-mt-6">' + String(r.finalReview).trim().length + '자</div></div>' : '<div class="tr-q"><div class="a empty-a">아직 쓰지 않음</div></div>') + lastFinalHtml(r) + '</div>' +
    myqTeacherBlock(r) + tailsTeacherBlock(r) + journalBlock +
    '<p class="muted small">마지막 저장: ' + esc(shortTime(r.updatedAt)) + '</p></div>' +
    '<div class="tr-side"><div class="tabs"><button data-act="trTab" data-tab="fb" class="' + (S.trTab === 'fb' ? 'on' : '') + '">피드백 쓰기</button><button data-act="trTab" data-tab="adv" class="' + (S.trTab === 'adv' ? 'on' : '') + '">제미나이 조언</button><button data-act="trTab" data-tab="pub" class="' + (S.trTab === 'pub' ? 'on' : '') + '">친구 (' + r.pubFb.length + ')</button>' + '<button data-act="trTab" data-tab="home" class="' + (S.trTab === 'home' ? 'on' : '') + '">학부모 (' + r.guardianFb.length + ')</button>' + '</div><div class="tr-side-body">' + side + '</div></div></div>';
  redrawModal(html, { wide: true }, ['.tr-answers', '.tr-side', '.tr-grid']);
}
export function saveTRDraft() {
  if (!S.tr || S.tr.loading) return;
  const o = $('#tfOverall'); if (o) S.tr.feedback.overall = o.value;
  const st = Object.assign({}, S.tr.feedback.stages || {});
  let touched = false;
  document.querySelectorAll('[data-tfs]').forEach(t => { st[t.dataset.tfs] = t.value; touched = true; });
  if (touched) S.tr.feedback.stages = st;
}


export const actions = {
  refreshDash: function () { return reload(); },
  openStudent: function (el) { go('student', { id: el.dataset.id }); },
  ovTab: function (el) { S.ovTab = el.dataset.k; render(); },
  openTR: function (el) { openTR(el.dataset.id); },
  trTab: function (el) { saveTRDraft(); S.trTab = el.dataset.tab; renderTR(); },
  saveFeedback: function (el) {
    saveTRDraft();
    el.disabled = true;
    const tr = S.tr;
    return api.saveFeedback(S.me, tr.id, S.tr.feedback.overall, S.tr.feedback.stages).then(fb => {
      tr.feedback = fb; if (S.tr === tr && $('#modal-root .tr-side')) renderTR(); toast('피드백을 저장했어요. 학생 화면에 바로 보여요.');
      if (S.view === 'student') return reload();
    }).catch(e => { el.disabled = false; fail(e); });
  },
};

/** 교사 화면: 고치는 중이면 학부모에게 보이는 마지막 완성본도 보여 줌 */
function lastFinalHtml(r) {
  if (!r.completed || (r.completed.text === r.finalReview && r.completed.title === r.finalTitle)) return '';
  return `<details class="small"><summary>학부모에게 보이는 마지막 완성본 (학생이 그 뒤로 글을 고쳤어요)</summary>${r.completed.title ? `<b>${esc(r.completed.title)}</b>` : ''}<p class="pre">${esc(r.completed.text)}</p></details>`;
}
function guardianTab(r) {
  const row = (f) => `<div class="pfb${f.hidden ? ' off' : ''}"><div class="pfb-h"><b>학부모</b><span class="muted small">${esc(shortTime(f.at))}</span>${f.hidden ? '<span class="chip">학생에게 숨김</span>' : ''}<button class="btn ghost sm" data-act="hideGfb" data-id="${f.id}" data-v="${f.hidden ? 0 : 1}">${f.hidden ? '다시 보이기' : '숨기기'}</button></div><p class="pre">${esc(f.text)}</p></div>`;
  return `<p class="muted small mb">학부모는 학생이 완성한 서평만 보고, 이 피드백은 그 학생과 교사만 봐요. 알맞지 않은 피드백은 학생에게 숨길 수 있어요.</p>${r.guardianFb.length ? r.guardianFb.map(row).join('') : '<div class="empty">아직 학부모 피드백이 없어요.</div>'}`;
}
/** 수업방 고르는 목록 */
export function roomOptions(selected, special) {
  const rooms = S.rooms ?? [], years = [...new Set(rooms.map((r) => r.school_year))];
  const opt = (v, text) => `<option value="${esc(v)}"${selected === v ? ' selected' : ''}>${esc(text)}</option>`;
  return (special ? opt('all', '전체 학생') + opt('none', '수업방에 없는 학생') : '') + years.map((y) => `<optgroup label="${y}학년도">${rooms.filter((r) => r.school_year === y).map((r) => opt(r.id, `${r.name} (${r.teacher})${r.archived ? ' · 보관' : ''}`)).join('')}</optgroup>`).join('');
}
const roomName = (id) => { const r = S.rooms?.find((x) => x.id === id); return r ? r.name : ''; };

Object.assign(actions, {
  ovSession: (el) => go('session', { id: el.dataset.id, from: S.ovId }),
  dashRoom: (el) => go('dash', { filter: el.dataset.id }),
  hideGfb: async (el) => {
    const hide = el.dataset.v === '1';
    await api.hideGuardianFeedback(el.dataset.id, hide);
    S.tr.guardianFb.find((f) => f.id === el.dataset.id).hidden = hide;
    renderTR();
    toast(hide ? '학생에게 보이지 않게 숨겼어요.' : '학생에게 다시 보여요.');
  },
});
Object.assign(actions, {
  trTailDel: async (el) => {
    const r = S.tr, id = el.dataset.id;
    // 확인창은 이 창을 덮어쓰므로, 묻고 나서 다시 그림
    saveTRDraft();
    const yes = await confirmBox('이 꼬리 질문을 지울까요? 학생이 쓴 답도 함께 사라져요.', '지우기', true);
    try {
      if (yes) { await api.deleteTail(id); r.tails = r.tails.filter((t) => t.id !== id); }
    } finally { if (S.tr === r) renderTR(); }
    if (yes) toast('꼬리 질문을 지웠어요.');
  },
});

// 독서 일지: 쓰기, 저장, 보기
import * as api from '../api.js';
import { JOURNAL_QUESTIONS, JOURNAL_SUMMARY } from '../content.js';
import { assignById, assignLabel } from '../labels.js';
import { render } from '../nav.js';
import { jHasContent, trimS } from '../progress.js';
import { S } from '../state.js';
import { $, confirmBox, esc, fail, shortTime, toast } from '../ui.js';
import { bkDone, bkDrop, bkGone, bkLater, bkPut, retryDelay } from './autosave.js';
import { exampleBox, exampleBtn, exampleBtnRow } from './questions.js';

export function jq(kind) { return JOURNAL_QUESTIONS.filter(q => q.kind === kind)[0] || null; }

export function journalTab() {
  const r = S.review, list = r.journals || [];
  const mineAssign = {}; list.forEach(j => { if (j.assignId) mineAssign[j.assignId] = true; });
  const todo = (r.assigns || []).filter(a => !mineAssign[a.assignId]);
  return '<div class="j-head"><div><h2>독서 일지</h2><p class="muted">책을 다 읽기 전, 읽는 동안 틈틈이 생각을 기록해요. 일지에 쓴 생각은 서평 질문 옆 <b>‘내 독서 일지에서 보기’</b>에 다시 보여서, 서평을 쓸 때 골라 키워 쓸 수 있어요.</p></div>' +
    '<div class="btn-row"><button class="btn primary" data-act="jNew">+ 일지 쓰기</button>' + (r.roomId ? '<button class="btn" data-act="openFeed" data-id="' + esc(r.roomId) + '">우리 반 일지 보기 →</button>' : '') + '<button class="btn" data-act="edTab" data-tab="write">서평 쓰기(1단계 사실적)로 가기 →</button></div></div>' +
    '<p class="muted small u-m-n4-0-12">일지는 꼭 써야 하는 활동은 아니에요. 일지를 쓰지 않아도 서평 쓰기를 할 수 있어요.</p>' +
    (todo.length ? '<div class="j-todo"><b>아직 쓰지 않은 회차</b> ' + todo.map(a => '<button class="chip" data-act="jNew" data-a="' + a.assignId + '">' + esc(assignLabel(a)) + '</button>').join('') + '</div>' : '') +
    (list.length ? list.map(journalCard).join('') : '<div class="empty"><h3>아직 쓴 일지가 없어요</h3><p>오늘 읽은 부분에서 인상 깊은 문장 하나와 배·느·궁을 적어 보세요.</p></div>');
}
export function journalCard(j) {
  const a = assignById(S.review.assigns, j.assignId);
  if (S.jEdit === j.entryId) return journalForm(j, a);
  return '<div class="j-card"><div class="j-card-h"><span class="chip">' + esc(assignLabel(a)) + '</span>' + (j.pages ? '<span class="muted small">' + esc(j.pages) + '쪽</span>' : '') + '<span class="muted small">' + esc(shortTime(j.createdAt)) + '</span>' +
    '<span class="btn-row u-ml-auto"><button class="btn ghost sm" data-act="jEdit" data-id="' + j.entryId + '">고치기</button><button class="btn ghost sm" data-act="jDel" data-id="' + j.entryId + '">지우기</button></span></div>' +
    journalBody(j) + journalComments(j, false) + '</div>';
}
export function journalBody(j) {
  let h = '';
  if (trimS(j.summary)) h += '<div class="j-sum"><span class="muted small u-fw-700">오늘 읽은 내용</span><p>' + esc(j.summary) + '</p></div>';
  if (trimS(j.quote)) h += '<div class="j-q">“' + esc(j.quote) + '”' + (j.quotePage ? ' <span class="muted small">(' + esc(j.quotePage) + '쪽)</span>' : '') + (trimS(j.quoteWhy) ? '<p class="small">고른 이유: ' + esc(j.quoteWhy) + '</p>' : '') + '</div>';
  const bng = [['learn', '배'], ['feel', '느'], ['wonder', '궁']].filter(x => trimS(j[x[0]]));
  if (bng.length) h += '<dl class="j-bng">' + bng.map(x => '<dt>' + x[1] + '</dt><dd>' + esc(j[x[0]]) + '</dd>').join('') + '</dl>';
  const qv = journalQaText(j);
  if (qv) h += '<div class="j-qa"><div class="muted small">' + esc(j.qText || '오늘의 질문') + '</div>' + esc(qv).replace(/\n/g, '<br>') + '</div>';
  return h || '<p class="muted small">아직 내용이 없어요.</p>';
}
export function journalQaText(j) {
  const qa = j.qAnswer || {}, k = j.qKind;
  if (k === 'discuss') { const q = jq('discuss'); return ['p0', 'p1'].map((x, i) => trimS(qa[x]) ? (i + 1) + ') ' + q.parts[i] + ': ' + trimS(qa[x]) : '').filter(String).join('\n'); }
  if (k === 'keywords') { const tags = ['k0', 'k1', 'k2'].map(x => trimS(qa[x])).filter(String).map(t => '#' + t.replace(/^#/, '')).join(' '); return [tags, trimS(qa.question) ? '질문: ' + trimS(qa.question) : ''].filter(String).join('\n'); }
  return trimS(qa.text);
}
export function journalForm(j, a) {
  const qa = j.qAnswer || {}, assigns = S.review.assigns || [];
  const ta = (k, ph, rows) => '<textarea data-j="' + k + '" data-auto rows="' + (rows || 2) + '" placeholder="' + esc(ph) + '">' + esc(j[k] || '') + '</textarea>';
  const qaIn = (k, ph, rows) => rows ? '<textarea data-jq="' + k + '" data-auto rows="' + rows + '" placeholder="' + esc(ph) + '">' + esc(qa[k] || '') + '</textarea>' : '<input type="text" data-jq="' + k + '" value="' + esc(qa[k] || '') + '" placeholder="' + esc(ph) + '">';
  let q3 = '';
  if (j.qKind) {
    q3 = '<div class="j-sec"><div class="j-sec-t">④ 오늘의 질문</div><p class="qprompt">' + esc(j.qText) + '</p>';
    if (j.qKind === 'discuss') { const q = jq('discuss'); q3 += '<div class="field"><label>1) ' + esc(q.parts[0]) + '</label>' + qaIn('p0', '친구들과 이야기할 질문') + '</div><div class="field"><label>2) ' + esc(q.parts[1]) + '</label>' + qaIn('p1', '친구들과 이야기할 질문') + '</div>'; }
    else if (j.qKind === 'keywords') q3 += '<div class="kw-row"><span>#</span>' + qaIn('k0', '키워드 1') + '<span>#</span>' + qaIn('k1', '키워드 2') + '<span>#</span>' + qaIn('k2', '키워드 3') + '</div><div class="field"><label>키워드를 넣어 만든 질문</label>' + qaIn('question', '예: #용기 는 언제 생기는 걸까?', 2) + '</div>';
    else q3 += qaIn('text', '내 생각을 써요', 3);
    q3 += '</div>';
  }
  return '<div class="j-card editing"><div class="j-card-h"><b>' + (jHasContent(j) ? '일지 고치기' : '새 일지') + '</b><span class="muted small" id="jSave">' + (S.jDirty && S.jDirty[j.entryId] ? '쓰는 중…' : '저장됨') + '</span></div>' +
    '<div id="jEx">' + exampleBtnRow('journal') + '</div>' +
    '<div class="inline-fields"><div class="field u-fx-2 u-mw-200"><label>회차</label><select data-jassign="1"><option value="">회차 없이 쓰기</option>' + assigns.map(x => '<option value="' + x.assignId + '"' + (x.assignId === j.assignId ? ' selected' : '') + '>' + esc(assignLabel(x)) + '</option>').join('') + '</select></div>' +
    '<div class="field u-fx-1 u-mw-140"><label>오늘 읽은 쪽</label><input type="text" data-j="pages" value="' + esc(j.pages || '') + '" placeholder="' + esc(a && a.range ? a.range : '예: 54~64') + '"></div></div>' +
    journalSummarySec(j) +
    '<div class="j-sec"><div class="j-sec-t">② 인상 깊은 문장 <span class="chip req">꼭</span></div><div class="inline-fields"><div class="field u-fx-4 u-mw-220"><label>문장 (책에 있는 그대로)</label>' + ta('quote', '가장 인상적인 문장을 옮겨 써요', 2) + '</div><div class="field u-fx-1 u-mw-80"><label>쪽</label><input type="text" data-j="quotePage" value="' + esc(j.quotePage || '') + '" placeholder="쪽수"></div></div>' +
    '<div class="field"><label>그 문장이 멋지다고 생각한 이유</label>' + ta('quoteWhy', '왜 이 문장을 골랐나요?', 2) + '</div></div>' +
    '<div class="j-sec"><div class="j-sec-t">③ 배 · 느 · 궁 <span class="chip req">꼭</span></div><div class="field"><label>배 · 새롭게 알게 된 것이나 새로 든 생각 <span class="muted small u-fw-500">읽은 내용 정리는 ①에서 했으니, 여기에는 새로 안 것과 생각을 써요</span></label>' + ta('learn', '', 2) + '</div><div class="field"><label>느낀 점</label>' + ta('feel', '', 2) + '</div><div class="field"><label>궁금한 점</label>' + ta('wonder', '', 2) + '</div></div>' +
    q3 + '<div class="btn-row u-jc-flex-end"><button class="btn primary" data-act="jDone">다 썼어요</button></div></div>';
}
/** ① 오늘 읽은 내용: 갈래마다 다른 질문, 지난번 정리, 글자 수 */
export function journalSummarySec(j) {
  const C = JOURNAL_SUMMARY, g = C[S.review.genre] || C.literary;
  const prev = (S.review.journals || []).filter(x => x !== j && trimS(x.summary) && (!j.createdAt || !x.createdAt || x.createdAt < j.createdAt))
    .sort((a, b) => (a.createdAt || '') < (b.createdAt || '') ? 1 : -1)[0];
  const n = trimS(j.summary).length;
  return '<div class="j-sec"><div class="j-sec-t">① 오늘 읽은 내용 <span class="chip req">꼭</span></div>' +
    (prev ? '<div class="j-prev"><span class="muted small u-fw-700">지난번까지 읽은 내용' + (prev.pages ? ' (' + esc(prev.pages) + '쪽)' : '') + '</span><p>' + esc(prev.summary) + '</p></div>' : '') +
    '<p class="qprompt">' + esc(g.prompt) + '</p><p class="qhint">' + esc(C.hint) + ' <br>문장 틀: ' + esc(g.frame) + '</p>' +
    '<textarea data-j="summary" data-auto rows="3" placeholder="' + esc(g.frame) + '">' + esc(j.summary || '') + '</textarea>' +
    '<div id="jEx-sum">' + jSumTools(n) + '</div></div>';
}
export function jSumTools(n) {
  return '<div class="qtools"><span>' + exampleBtn('jSummary') + '</span><span id="jSumCount"' + (n > 220 ? ' class="u-co-warn"' : '') + '>' + n + '자' + (n > 220 ? ' · 조금 더 줄여 볼까요?' : '') + '</span></div>' + exampleBox('jSummary');
}
export function journalComments(j, canAdd) {
  const cs = j.comments || [];
  if (!cs.length && !canAdd) return '';
  return '<div class="j-comments">' + (cs.length ? '<div class="muted small u-fw-700">댓글 ' + cs.length + '</div>' : '') + cs.map(c => '<div class="j-cm"><b>' + esc(c.author) + '</b> ' + esc(c.text) + ' <span class="muted small">' + esc(shortTime(c.at)) + '</span>' + (c.mine || S.me.role !== 'student' ? ' <button class="btn ghost sm" data-act="cmtDel" data-id="' + c.commentId + '">지우기</button>' : '') + '</div>').join('') +
    (canAdd ? '<div class="inline-fields"><input type="text" id="cmt-' + j.entryId + '" placeholder="친구의 생각에 공감하거나 질문하는 댓글을 남겨요" class="u-fx-1"><button class="btn sm primary" data-act="cmtAdd" data-id="' + j.entryId + '">댓글 달기</button></div>' : '') + '</div>';
}
export function journalCurrent() { return (S.review.journals || []).filter(j => j.entryId === S.jEdit)[0] || null; }
export function jMark(id) {
  S.jDirty = S.jDirty || {}; S.jDirty[id] = true;
  const el = $('#jSave'); if (el) el.textContent = '쓰는 중…';
  clearTimeout(S.jTimer); S.jTimer = setTimeout(jFlush, 2000);
}
/** 일지는 앞의 저장이 끝난 뒤 차례로 보냄 (늦게 도착한 옛 글이 새 글을 덮지 않게) */
export function jFlush() {
  const ids = Object.keys(S.jDirty || {});
  if (!ids.length || !S.review) return S.jChain || Promise.resolve();
  S.jDirty = {}; clearTimeout(S.jRetry); clearTimeout(S.jTimer);
  const review = S.review, rid = review.id, session = S.session;
  const payloads = {};
  ids.forEach(id => {
    const j = (S.review.journals || []).filter(x => x.entryId === id)[0];
    if (!j) return;
    const payload = { entryId: j.entryId, assignId: j.assignId || '', qKind: j.qKind || '', qAnswer: j.qAnswer || {} };
    J_KEYS.forEach(k => { payload[k] = j[k] || ''; });
    payloads[id] = payload;
  });
  bkPut(rid, null, payloads);
  let failed = false;
  S.jChain = (S.jChain || Promise.resolve()).then(() => Promise.all(Object.keys(payloads).map(id => {
    const j = review.journals.find(x => x.entryId === id);
    const one = {}; one[id] = payloads[id];
    if (!j) return undefined; // 그사이 지운 일지
    return api.saveJournal(rid, payloads[id]).then(out => {
      if (session !== S.session) return;
      bkDone(rid, null, one);
      j.createdAt = out.createdAt;
      if (j.assignId === payloads[id].assignId) { j.assignId = out.assignId; j.qKind = out.qKind; j.qText = out.qText; }
    }, e => {
      if (session !== S.session) return;
      if (bkGone(e)) { bkDone(rid, null, one); fail(e); return; }
      failed = true;
      if (S.review && S.review.id === rid) S.jDirty[id] = true;
    });
  }))).then(() => {
    if (session !== S.session) return;
    const el = $('#jSave');
    if (failed) {
      S.jFails = (S.jFails || 0) + 1;
      if (el) el.textContent = '저장 실패 · 다시 시도 중';
      if (S.jFails === 1 || S.jFails % 4 === 0) toast('일지 저장이 늦어지고 있어요. 쓴 내용은 이 기기에 보관해 두었고, 잠시 뒤 다시 저장해요.', true);
      if (S.review && S.review.id === rid) S.jRetry = setTimeout(jFlush, retryDelay(S.jFails - 1)); else bkLater();
    } else { S.jFails = 0; if (el && !Object.keys(S.jDirty).length) el.textContent = '저장됨'; }
  });
  return S.jChain;
}
export const J_KEYS = ['pages', 'summary', 'quote', 'quotePage', 'quoteWhy', 'learn', 'feel', 'wonder'];
export function journalPriorHtml(r) {
  const list = (r.journals || []).filter(jHasContent);
  if (!list.length) return '';
  return '<div class="pr-stage u-c-0f766e"><h4>독서 일지 (' + list.length + ')</h4>' + list.slice().reverse().map(j => '<div class="pr-q"><div class="qt">' + esc(assignLabel(assignById(r.assigns, j.assignId))) + (j.pages ? ' · ' + esc(j.pages) + '쪽' : '') + '</div><div class="a">' + journalBody(j) + '</div></div>').join('') + '</div>';
}

export const actions = {
  jNew: function (el) {
    jFlush();
    const r = S.review, aid = el.dataset.a || '';
    let a = aid ? assignById(r.assigns, aid) : null;
    if (!aid) { const mine = {}; (r.journals || []).forEach(j => { mine[j.assignId] = 1; }); a = (r.assigns || []).filter(x => !mine[x.assignId])[0] || null; }
    const j = { entryId: crypto.randomUUID(), assignId: a ? a.assignId : '', qKind: a ? a.qKind : '', qText: a ? a.qText : '', qAnswer: {}, pages: '', summary: '', quote: '', quotePage: '', quoteWhy: '', learn: '', feel: '', wonder: '', comments: [], createdAt: '' };
    r.journals = [j].concat(r.journals || []);
    S.jEdit = j.entryId; render();
    const t = document.querySelector('.j-card.editing textarea'); if (t) t.focus();
  },
  jEdit: function (el) { jFlush(); S.jEdit = el.dataset.id; render(); },
  jDone: function () {
    const j = journalCurrent();
    if (j && trimS(j.summary).length < 10 && (jHasContent(j) || trimS(j.pages))) { toast('① 오늘 읽은 내용을 2~3문장으로 정리해 주세요. (꼭 쓰는 칸이에요)', true); const t = document.querySelector('textarea[data-j="summary"]'); if (t) t.focus(); jFlush(); return; }
    jFlush().then(() => {
      if (j && !jHasContent(j) && !trimS(j.pages)) { S.review.journals = S.review.journals.filter(x => x !== j); }
      if (S.jDirty[j?.entryId]) return; // 저장하지 못했으면 알림을 보고 이어 쓰게 둠
      S.jEdit = null; render(); toast('일지를 저장했어요.');
    });
  },
  jDel: async function (el) {
    const id = el.dataset.id, r = S.review;
    if (!(await confirmBox('이 일지를 지울까요?', '지우기', true))) return;
    await jFlush();
    if (r.journals.find(x => x.entryId === id)?.createdAt) await api.deleteJournal(id);
    bkDrop(r.id, id);
    r.journals = r.journals.filter(x => x.entryId !== id);
    delete S.jDirty[id];
    if (S.review === r) render();
  },
};

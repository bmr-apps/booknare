// 우리 반 일지와 댓글, 교사의 일지 회차 관리
import * as api from '../api.js';
import { COMMENT_GOAL, JOURNAL_QUESTIONS } from '../content.js';
import { assignById, assignLabel, roomTitle } from '../labels.js';
import { go, reload } from '../nav.js';
import { jHasContent } from '../progress.js';
import { journalBody, journalComments, jq } from '../review/journal.js';
import { S } from '../state.js';
import { $, esc, fail, loadingBox, openModal, shortTime, toast } from '../ui.js';

export function feedView() {
  const F = S.feed;
  const isT = S.me.role !== 'student';
  let roomSel = '';
  if (!isT && S.myRooms?.length > 1) roomSel = '<select id="feedRoom">' + S.myRooms.map(r => '<option value="' + esc(r.id) + '"' + (S.feedRoom === r.id ? ' selected' : '') + '>' + esc(roomTitle(r)) + '</option>').join('') + '</select>';
  const head = '<div class="page-head"><div>' + (isT ? '<button class="btn ghost sm" data-act="nav" data-view="rooms">← 수업방 관리</button>' : '') + '<h1' + (isT ? ' class="u-mt-6"' : '') + '>우리 반 일지' + (F ? ' <span class="muted u-fs-16">' + esc(roomTitle(F.room)) + '</span>' : '') + '</h1><p>같은 수업방 친구들의 독서 일지를 읽고 댓글을 남겨요. 회차마다 친구 일지에 댓글을 ' + COMMENT_GOAL + '개 이상 달아 보세요.</p></div><div class="btn-row">' + roomSel + '<button class="btn" data-act="feedRefresh">새로 고침</button></div></div>';
  if (!S.feedRoom && !isT) return head + '<div class="empty"><h3>들어간 수업방이 없어요</h3><p>수업방에 들어가면 친구들의 일지를 볼 수 있어요.</p></div>';
  if (!F) return head + loadingBox();
  const fa = S.feedAssign || 'all';
  const sel = '<div class="filters"><select id="feedAssign"><option value="all">모든 회차</option>' + F.assigns.map(a => '<option value="' + a.assignId + '"' + (fa === a.assignId ? ' selected' : '') + '>' + esc(assignLabel(a)) + '</option>').join('') + '<option value="none"' + (fa === 'none' ? ' selected' : '') + '>회차 없이 쓴 일지</option></select>' +
    (!isT && fa !== 'all' ? '<span class="goal">이 회차에 내가 단 댓글 <b>' + (F.myCommentCount[fa === 'none' ? '' : fa] || 0) + '</b> / ' + COMMENT_GOAL + '</span>' : '') + '</div>';
  const full = F.full ? '<p class="muted small u-mb-10">최근 일지 ' + F.entries.length + '편까지만 보여요.</p>' : '';
  const list = F.entries.filter(e => jHasContent(e) && (fa === 'all' || (fa === 'none' ? !e.assignId : e.assignId === fa)));
  return head + sel + full + (list.length ? '<div class="feed">' + list.map(e => '<div class="j-card"><div class="j-card-h"><b>' + esc(e.author) + '</b>' + (e.mine ? '<span class="chip opt">내 일지</span>' : '') + '<span class="muted small">『' + esc(e.bookTitle || '제목 없음') + '』</span><span class="chip">' + esc(assignLabel(assignById(F.assigns, e.assignId))) + '</span>' + (e.pages ? '<span class="muted small">' + esc(e.pages) + '쪽</span>' : '') + '<span class="muted small u-ml-auto">' + esc(shortTime(e.updatedAt)) + '</span></div>' +
    journalBody(e) + journalComments(e, !e.mine || isT) + '</div>').join('') + '</div>' : '<div class="empty"><h3>아직 일지가 없어요</h3><p>친구들이 일지를 쓰면 여기에 모여요.</p></div>');
}
/* ───── 교사: 일지 회차 ───── */
export function assignModal(roomId) {
  S.amRoom = roomId;
  const list = S.amList || [];
  const room = S.rooms.find(r => r.id === roomId);
  const e = S.amEdit || { qKind: 'expect', qText: jq('expect').text };
  const opts = JOURNAL_QUESTIONS.map(q => '<option value="' + q.kind + '"' + (e.qKind === q.kind ? ' selected' : '') + '>' + esc(q.label) + '</option>').join('');
  openModal('<div class="modal-head"><h3>일지 회차 · ' + esc(room.name) + '</h3><button class="btn ghost sm" data-act="closeModal">닫기</button></div><div class="modal-body">' +
    '<p class="muted small u-mb-10">회차마다 <b>① 인상 깊은 문장</b>과 <b>② 배·느·궁</b>은 늘 쓰고, <b>③ 오늘의 질문</b>은 회차마다 골라요. 학생은 회차를 골라 일지를 쓰고, 친구 일지에 댓글을 ' + COMMENT_GOAL + '개 이상 남겨요.</p>' +
    (list.length ? '<table class="table"><thead><tr><th>회차</th><th>날짜</th><th>읽을 범위</th><th>오늘의 질문</th><th></th></tr></thead><tbody>' + list.map(a => '<tr><td><b>' + a.no + '</b></td><td>' + esc(a.date) + '</td><td>' + esc(a.range) + '</td><td class="small">' + esc(a.qText) + '</td><td><div class="btn-row"><button class="btn ghost sm" data-act="amEdit" data-id="' + a.assignId + '">고치기</button><button class="btn ghost sm" data-act="amDel" data-id="' + a.assignId + '">지우기</button></div></td></tr>').join('') + '</tbody></table>' : '<p class="muted">아직 회차가 없어요.</p>') +
    '<div class="card u-mt-14 u-bs-none"><h4 class="u-m-0-0-10">' + (e.assignId ? e.no + '회차 고치기' : '새 회차 더하기') + '</h4>' +
    '<div class="inline-fields"><div class="field u-w-90"><label>회차</label><input type="text" id="amNo" data-digits value="' + esc(e.no || '') + '" placeholder="자동"></div><div class="field u-fx-1 u-mw-140"><label>날짜</label><input type="date" id="amDate" value="' + esc(e.date || '') + '"></div><div class="field u-fx-2 u-mw-180"><label>읽을 범위 (같은 책일 때)</label><input type="text" id="amRange" value="' + esc(e.range || '') + '" placeholder="예: 1부 · 12~54쪽"></div></div>' +
    '<div class="field"><label>오늘의 질문</label><select id="amKind">' + opts + '</select></div>' +
    '<div class="field"><label>질문 문구 <span class="muted small">고쳐 써도 돼요</span></label><textarea id="amText" rows="2">' + esc(e.qText || '') + '</textarea></div>' +
    '<div class="btn-row u-jc-flex-end">' + (e.assignId ? '<button class="btn" data-act="amCancel">취소</button>' : '') + '<button class="btn primary" data-act="amSave">' + (e.assignId ? '저장' : '회차 더하기') + '</button></div></div></div>', { mid: true });
}

export const actions = {
  openFeed: function (el) { go('feed', { roomId: el.dataset.id }); },
  feedRefresh: function () { return reload(); },
  cmtAdd: function (el) {
    const t = document.getElementById('cmt-' + el.dataset.id), text = t ? t.value.trim() : '';
    if (!text) { toast('댓글을 써 주세요.', true); return; }
    el.disabled = true;
    return api.addComment(el.dataset.id, text).then(() => { toast('댓글을 남겼어요.'); reload(); }).catch(e => { el.disabled = false; fail(e); });
  },
  cmtDel: async function (el) { await api.deleteComment(el.dataset.id); await reload(); },
  amOpen: function (el) { S.amEdit = null; return api.listRounds(el.dataset.id).then(list => { S.amList = list; assignModal(el.dataset.id); }).catch(fail); },
  amEdit: function (el) { S.amEdit = Object.assign({}, assignById(S.amList, el.dataset.id)); assignModal(S.amRoom); },
  amCancel: function () { S.amEdit = null; assignModal(S.amRoom); },
  amDel: function (el) { return api.deleteRound(S.amRoom, el.dataset.id).then(list => { S.amList = list; S.amEdit = null; assignModal(S.amRoom); }).catch(fail); },
  amSave: function (el) {
    const a = { assignId: S.amEdit && S.amEdit.assignId || '', no: $('#amNo').value, date: $('#amDate').value, range: $('#amRange').value, qKind: $('#amKind').value, qText: $('#amText').value };
    el.disabled = true;
    return api.saveRound(S.amRoom, a).then(list => { S.amList = list; S.amEdit = null; assignModal(S.amRoom); toast('일지 회차를 저장했어요.'); }).catch(e => { el.disabled = false; fail(e); });
  },
};

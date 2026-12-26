// 친구들 서평: 같은 수업방 친구에게 공개하기, 읽기, 피드백
import * as api from '../api.js';
import { BOOK_FIELDS, PUB_MIN, QUESTIONS, STAGES } from '../content.js';
import { genreChip } from '../labels.js';
import { reload, render } from '../nav.js';
import { jHasContent, parseX, trimS, visibleSlots } from '../progress.js';
import { flushAll } from '../review/autosave.js';
import { chipsHtml, refreshFinalBars } from '../review/editor.js';
import { journalBody } from '../review/journal.js';
import { litView } from '../review/literature.js';
import { myqTeacherBlock } from '../review/questions.js';
import { S } from '../state.js';
import { $, autosize, closeModal, confirmBox, esc, fail, loadingBox, openModal, shortTime, toast } from '../ui.js';
import { renderTR } from './dashboard.js';

/** 친구에게 공개하기 / 공개 취소 */
export function pubBar() {
  const r = S.review, len = trimS(r.finalReview).length, min = PUB_MIN;
  if (r.shared) return '<div class="pub-bar on"><span><b>친구에게 공개 중</b> · 같은 수업방 친구들이 이 서평을 읽고 피드백을 남길 수 있어요.</span><button class="btn sm" data-act="pubSet" data-v="0">공개 취소</button></div>';
  return '<div class="pub-bar"><span>' + (len >= min ? '서평을 다 썼으면 같은 수업방 친구들에게 공개해 보세요. 친구들은 쓰기 활동과 독서 일지까지 볼 수 있어요. 제미나이 조언과 선생님 피드백은 보이지 않아요.' : '서평 완성하기를 ' + min + '자 이상 쓰면 친구에게 공개할 수 있어요. (지금 ' + len + '자)') + '</span>' +
    '<button class="btn sm primary" data-act="pubSet" data-v="1"' + (len >= min ? '' : ' disabled') + '>친구에게 공개하기</button></div>';
}
export function pubFbItem(f) {
  return '<div class="pfb"><div class="pfb-h"><b>' + esc(f.author) + '</b><span class="muted small">' + esc(shortTime(f.at)) + '</span>' + (f.mine || S.me.role !== 'student' ? '<button class="btn ghost sm danger-text" data-act="pubFbDel" data-id="' + esc(f.fbId) + '">지우기</button>' : '') + '</div><p>' + esc(f.text).replace(/\n/g, '<br>') + '</p></div>';
}

/* ───── 친구들 서평 (같은 수업방 친구가 공개한 서평) ───── */
export function pubsView() {
  const P = S.pubs;
  const head = '<div class="page-head"><div><h1>친구들 서평</h1><p>같은 수업방 친구들이 공개한 서평이에요. 읽고 좋은 점과 궁금한 점을 피드백으로 남겨 주세요.</p></div><button class="btn" data-act="pubsRefresh">새로 고침</button></div>';
  if (!P) return head + loadingBox();
  if (!P.rooms) return head + '<div class="empty"><h3>들어간 수업방이 없어요</h3><p>수업방에 들어가면 친구들의 서평을 볼 수 있어요.</p></div>';
  if (!P.list.length) return head + '<div class="empty"><h3>아직 공개된 서평이 없어요</h3><p>서평을 쓴 뒤 ‘피드백’ 탭이나 ‘서평 완성하기’에서 [친구에게 공개하기]를 누르면 여기에 보여요.</p></div>';
  return head + '<div class="review-grid">' + P.list.map(x => '<div class="review-card" data-act="openPub" data-id="' + esc(x.id) + '"><div class="btn-row">' + genreChip(x.genre) + (x.mine ? '<span class="chip opt">내 서평</span>' : '') + (x.fbCount ? '<span class="chip">피드백 ' + x.fbCount + '</span>' : '') + '</div>' +
    '<h3>' + esc(x.finalTitle || x.title || '제목 없는 서평') + '</h3><p class="muted small u-mt-n6">『' + esc(x.title || '제목 없음') + '』' + (x.author ? ' · ' + esc(x.author) : '') + '</p>' +
    '<div class="meta"><span>' + esc(x.owner) + '</span><span>' + esc(shortTime(x.sharedAt)) + '</span></div></div>').join('') + '</div>';
}
export function openPub(id) {
  openModal(loadingBox('서평을 여는 중…'), { wide: true });
  const session = S.session;
  api.pubReview(S.me, id).then(r => { if (session !== S.session || !$('#modal-root .loading')) return; parseX(r); S.pub = r; renderPub(); }).catch(e => { closeModal(); fail(e); });
}
export function renderPub() {
  const r = S.pub; if (!r) return;
  const q = QUESTIONS[r.genre];
  const bookRows = BOOK_FIELDS.map(f => '<dt>' + esc(f.label) + '</dt><dd>' + (esc(r.book[f.key]) || '<span class="muted">—</span>') + '</dd>').join('');
  const stagesHtml = STAGES.slice(1).map((st, j) => {
    const i = j + 1;
    if (i > 1 && !visibleSlots(st, r).length && !litView(r, st.id)) return '';
    return '<div class="tr-stage" data-css="--c:' + st.color + '"><h4>' + esc(st.name) + '</h4>' + visibleSlots(st, r).map(s => {
      const a = trimS(r.answers[s]);
      return '<div class="tr-q"><div class="qt">' + esc(q[s].title) + '</div>' + chipsHtml(r, s) + '<div class="a' + (a ? '' : ' empty-a') + '">' + (a ? esc(a) : '쓰지 않음') + '</div></div>';
    }).join('') + litView(r, st.id) + '</div>';
  }).join('');
  const jl = (r.journals || []).filter(jHasContent);
  const journalBlock = jl.length ? '<div class="tr-stage u-c-0f766e"><h4>독서 일지 (' + jl.length + ')</h4>' + jl.map(j => '<div class="tr-q"><div class="qt">' + (j.qText ? '회차 일지' : '일지') + (j.pages ? ' · ' + esc(j.pages) + '쪽' : '') + ' · ' + esc(shortTime(j.createdAt)) + '</div><div class="a">' + journalBody(j) + '</div></div>').join('') + '</div>' : '';
  const finalBlock = '<div class="tr-stage u-c-accent"><h4>서평</h4><div class="tr-q">' + (r.finalTitle ? '<div class="qt u-fs-15 u-co-ink">' + esc(r.finalTitle) + '</div>' : '') + '<div class="a">' + esc(r.finalReview) + '</div></div></div>';
  const fbs = (r.pubFb || []).map(pubFbItem).join('') || '<p class="muted small">아직 피드백이 없어요.' + (r.mine ? '' : ' 첫 피드백을 남겨 주세요.') + '</p>';
  const form = r.mine ? '<p class="muted small u-mt-10">내 서평이에요. 친구들이 남긴 피드백은 서평의 ‘피드백’ 탭에서도 볼 수 있어요.</p>'
    : '<div class="field u-mt-12"><label>피드백 남기기</label><textarea id="pubFbText" rows="4" data-auto placeholder="좋았던 점 한 가지, 더 궁금하거나 함께 생각해 보고 싶은 점 한 가지를 써요."></textarea>' +
      '<div class="starter-row u-mt-6">' + ['이 부분이 좋았어요: ', '이 장면을 이렇게 읽은 까닭이 궁금해요: ', '나는 조금 다르게 생각했어요: '].map(t => '<button type="button" class="chip tag" data-act="pubStarter" data-t="' + esc(t) + '">' + esc(t.replace(/: $/, '')) + '</button>').join('') + '</div>' +
      '<div class="btn-row u-mt-8"><button class="btn primary" data-act="pubFbAdd">피드백 남기기</button><span class="muted small">이름이 함께 보여요. 친구 글을 존중하며 써요.</span></div></div>';
  openModal('<div class="modal-head"><div class="u-fx-1 u-mw-0"><div class="btn-row">' + genreChip(r.genre) + '<span class="chip">' + esc(r.roomName) + '</span></div><h3 class="u-mt-4">' + esc(r.book.title || '제목 없는 서평') + ' <span class="muted u-fs-14 u-fw-600">— ' + esc(r.owner) + '</span></h3></div><button class="btn ghost" data-act="closeModal">닫기 ✕</button></div>' +
    '<div class="tr-grid"><div class="tr-answers"><dl class="book-info">' + bookRows + '</dl>' + finalBlock + stagesHtml + myqTeacherBlock(r) + journalBlock + '</div>' +
    '<div class="tr-side"><div class="tabs"><button class="on">친구 피드백 (' + (r.pubFb || []).length + ')</button></div><div class="tr-side-body" id="pubFbList">' + fbs + form + '</div></div></div>', { wide: true });
}

export const actions = {
  pubsRefresh: function () { return reload(); },
  openPub: function (el) { openPub(el.dataset.id); },
  pubStarter: function (el) { const t = $('#pubFbText'); if (t) { t.value = (t.value ? t.value + '\n' : '') + el.dataset.t; t.focus(); autosize(t); } },
  pubFbAdd: function (el) {
    const t = $('#pubFbText'), text = t ? t.value.trim() : '';
    if (text.length < 2) { toast('피드백을 써 주세요.', true); return; }
    el.disabled = true;
    return api.addPubFb(S.me, S.pub.id, text).then(list => { S.pub.pubFb = list; renderPub(); toast('피드백을 남겼어요.'); }).catch(e => { el.disabled = false; fail(e); });
  },
  pubFbDel: function (el) {
    // 확인창이 모달을 닫기 전에, 어느 화면에서 지우는지 기억해 둬요
    const tr = S.tr && !S.tr.loading && !$('#pubFbList') && $('#modal-root .tr-side') ? S.tr : null;
    const pub = !tr && $('#pubFbList') ? S.pub : null;
    confirmBox('이 피드백을 지울까요?', '지우기', true).then(ok => {
      if (!ok) { if (tr) { S.tr = tr; renderTR(); } else if (pub) renderPub(); return; }
      api.deletePubFb(S.me, (tr || pub || S.review).id, el.dataset.id).then(list => {
        if (tr) { S.tr = tr; tr.pubFb = list; renderTR(); }
        else if (pub) { pub.pubFb = list; renderPub(); }
        else if (S.review) { S.review.pubFb = list; render(); }
        toast('피드백을 지웠어요.');
      }).catch(fail);
    });
  },
  pubSet: async function (el) {
    const on = el.dataset.v === '1', r = S.review;
    if (on && !(await confirmBox('이 서평을 같은 수업방 친구들에게 공개할까요?<br><span class="small muted">책 정보, 쓰기 활동, 독서 일지, 서평 글이 보여요. 제미나이 조언과 선생님·학부모 피드백은 보이지 않아요. 언제든 공개를 취소할 수 있어요.</span>', '공개하기'))) return;
    if (on) await flushAll();
    r.sharedAt = await api.setShared(r.id, on);
    r.shared = !!r.sharedAt;
    if (S.review !== r) return;
    if (S.tab === 'feedback') render(); else refreshFinalBars(true);
    toast(on ? '친구에게 공개했어요. ‘친구들 서평’에서 친구들이 읽을 수 있어요.' : '공개를 취소했어요. 친구들 목록에서 사라졌어요.');
  },
};

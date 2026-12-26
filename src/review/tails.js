// 꼬리 질문: 친구가 토의에 공유한 답 읽고 질문 달기, 내 답에 달린 질문에 답하기
import * as api from '../api.js';
import { QUESTIONS } from '../content.js';
import { S } from '../state.js';
import { $, confirmBox, esc, keepHtml, shortTime, toast } from '../ui.js';
import { refreshSession } from '../views/session.js';
import { feedbackTab, rerenderPanel } from './editor.js';

const STARTERS = ['왜 그렇게 생각했어?', '그렇게 생각한 장면이 또 있어?', '네가 그 인물이라면 어떻게 했을 것 같아?', '처음과 끝에 무엇이 달라졌다고 생각해?', '한 문장으로 줄이면 뭐라고 할 수 있어?'];
export const slotTitle = (genre, slot) => (slot === 'f3' && genre === 'literary' ? '관계도 메모' : QUESTIONS[genre][slot]?.title ?? slot);
const replyHtml = (t, who) => (t.reply ? `<div class="tail-a"><span class="chip">${who}</span> ${esc(t.reply)}</div>` : '');

/** 친구 답 하나: 답, 달린 꼬리 질문, 새 질문 쓰기. slotTails: 이 칸에 달린 질문 */
export function peerAnswer(share, slot, canAsk) {
  const key = `${share.refId}-${slot}`, tails = (share.tails ?? []).filter((t) => t.slot === slot);
  return `<div class="peer-a">${esc(share.answers[slot])}</div>${tails.map((t) => `<div class="peer-tail"><span class="chip opt">${t.mine ? '내 꼬리 질문' : `${esc(t.author)}의 꼬리 질문`}</span> ${esc(t.text)}${t.mine ? ` <button class="btn ghost sm" data-act="tailDel" data-id="${esc(t.id)}">지우기</button>` : ''}${replyHtml(t, '친구 답')}</div>`).join('')}
  ${canAsk ? `<details class="tail-new" data-keep="tn-${key}"><summary class="small">꼬리 질문 달기</summary><div class="starter-row">${STARTERS.map((x) => `<button type="button" class="chip tag" data-act="tailStarter" data-k="${key}" data-t="${esc(x)}">${esc(x)}</button>`).join('')}</div>
  <div class="inline-fields"><input type="text" id="ta-${key}" data-keep="ta-${key}" maxlength="1000" aria-label="꼬리 질문" placeholder="친구의 답에 이어지는 꼬리 질문을 써요" class="u-fx-1"><button class="btn sm primary" data-act="tailAdd" data-rid="${esc(share.refId)}" data-slot="${slot}">달기</button></div></details>` : ''}`;
}

/** 편집기: 이 칸을 쓴 토의방 친구들의 답 */
export function peersHtml(slot) {
  const list = (S.review.peers ?? []).filter((p) => p.answers[slot]);
  if (!list.length) return '';
  const open = !!S.peerOpen[slot];
  return `<div class="peers"><button type="button" class="peers-toggle" data-act="peerToggle" data-slot="${slot}">${open ? '▾' : '▸'} 토의방 친구들은 이렇게 썼어요 (${list.length}명) <span class="muted small">— 읽고 꼬리 질문을 달아 주세요</span></button>${open
    ? `${list.map((p) => `<div class="peer"><div class="peer-h"><b>${esc(p.label)}</b> <span class="muted small">『${esc(p.title || '제목 없음')}』 · ${esc(slotTitle(p.genre, slot))}</span></div>${peerAnswer(p, slot, true)}</div>`).join('')}<button class="btn ghost sm" data-act="peerRefresh">친구 답 새로 불러오기</button>` : ''}</div>`;
}

/** 내 답에 달린 질문 하나 */
function tailItem(t, title) {
  const editing = !t.reply || S.tailEdit === t.id;
  return `<div class="tail"><div><b>${esc(t.author)}</b> <span class="muted small">${title ? `${esc(title)} · ` : ''}${esc(shortTime(t.at))}</span></div><p class="tail-q">${esc(t.text)}</p>${editing
    ? `<div class="inline-fields"><input type="text" id="tr-${esc(t.id)}" data-keep="tr-${esc(t.id)}" maxlength="2000" value="${esc(t.reply)}" aria-label="꼬리 질문에 답하기" placeholder="꼬리 질문에 짧게 답하거나, 위 내 답을 고쳐 써 보세요" class="u-fx-1"><button class="btn sm" data-act="tailReply" data-id="${esc(t.id)}">답 남기기</button></div>`
    : `<p class="tail-a"><span class="chip">내 답</span> ${esc(t.reply)} <button class="btn ghost sm" data-act="tailEdit" data-id="${esc(t.id)}">고치기</button></p>`}</div>`;
}
export function tailsHtml(slot) {
  const list = (S.review.tails ?? []).filter((t) => t.slot === slot);
  return list.length ? `<div class="tails"><div class="tails-t">친구가 단 꼬리 질문 ${list.length}개</div>${list.map((t) => tailItem(t)).join('')}</div>` : '';
}
/** 피드백 탭: 접어 둔 활동에 달린 질문도 놓치지 않게 모두 모아 보여 줌 */
export function tailsSection(r) {
  if (!r.tails?.length) return '';
  return `<div class="fb-sec"><h3>친구의 꼬리 질문 <span class="chip">${r.tails.length}</span></h3><p class="muted small u-mb-10">모둠 토의에 공유한 내 답에 친구가 단 질문이에요.</p>${r.tails.map((t) => tailItem(t, slotTitle(r.genre, t.slot))).join('')}</div>`;
}
/** 교사 화면 */
export function tailsTeacherBlock(r) {
  if (!r.tails?.length) return '';
  return `<div class="tr-stage u-c-0f766e"><h4>모둠 친구의 꼬리 질문 (${r.tails.length})</h4>${r.tails.map((t) => `<div class="tr-q"><div class="qt">${esc(slotTitle(r.genre, t.slot))} · ${esc(t.author)}</div><div class="a">${esc(t.text)}${t.reply ? `<br><span class="muted">↳ 학생 답: ${esc(t.reply)}</span>` : ''}</div>${r.canEdit ? `<button class="btn ghost sm" data-act="trTailDel" data-id="${esc(t.id)}">지우기</button>` : ''}</div>`).join('')}</div>`;
}

const redraw = () => (S.tab === 'feedback' ? keepHtml($('#edBody'), feedbackTab()) : rerenderPanel());
/** 질문을 달거나 지운 뒤 새로 받기: 토의 화면이면 토의를, 편집기면 친구 답을 */
async function refresh() {
  if (S.view === 'session') { await refreshSession(); return; }
  const r = S.review;
  if (!r) return;
  r.peers = await api.myPeers();
  if (S.review === r) redraw();
}
export const actions = {
  peerToggle: (el) => { S.peerOpen[el.dataset.slot] = !S.peerOpen[el.dataset.slot]; rerenderPanel(); },
  peerRefresh: async () => { await refresh(); toast('친구 답을 새로 불러왔어요.'); },
  tailStarter: (el) => { const t = document.getElementById(`ta-${el.dataset.k}`); t.value = el.dataset.t; t.focus(); },
  tailAdd: async (el) => {
    const { rid, slot } = el.dataset, t = document.getElementById(`ta-${rid}-${slot}`);
    if (!t.value.trim()) { toast('꼬리 질문을 써 주세요.', true); t.focus(); return; }
    await api.addTail(rid, slot, t.value);
    t.value = '';
    await refresh();
    toast('꼬리 질문을 달았어요. 친구 화면의 같은 질문 아래에 보여요.');
  },
  tailDel: async (el) => {
    if (!(await confirmBox('이 꼬리 질문을 지울까요? 친구가 쓴 답도 함께 사라져요.', '지우기', true))) return;
    await api.deleteTail(el.dataset.id);
    await refresh();
  },
  tailEdit: (el) => { S.tailEdit = el.dataset.id; redraw(); $(`#tr-${CSS.escape(el.dataset.id)}`)?.focus(); },
  tailReply: async (el) => {
    const t = document.getElementById(`tr-${el.dataset.id}`), r = S.review;
    if (!t.value.trim()) { toast('답을 써 주세요.', true); t.focus(); return; }
    await api.replyTail(el.dataset.id, t.value);
    r.tails = await api.reviewTails(r.id);
    S.tailEdit = null;
    if (S.review === r) redraw();
    toast('답을 남겼어요.');
  },
};

// 짝에게 보내기: 보낼 친구 고르기, 받은 서평에서 항목을 골라 빈칸에만 가져오기
import * as api from '../api.js';
import { BOOK_FIELDS, FREE_ITEMS, QUESTIONS, STAGES } from '../content.js';
import { genreChip } from '../labels.js';
import { go, reload } from '../nav.js';
import { jHasContent, parseX, progressOf, trimS } from '../progress.js';
import { S } from '../state.js';
import { $, closeModal, confirmBox, esc, loadingBox, openModal, shortTime, toast } from '../ui.js';
import { flushAll } from './autosave.js';

/** 내 서평 화면: 친구가 보낸 서평 (기능이 꺼져 있으면 목록이 비어 있음) */
export function giftsBlock(gifts) {
  if (!gifts?.length) return '';
  const row = (x) => `<div class="gift-row"><div>${genreChip(x.genre)} <b>${esc(x.from)}</b>이(가) 보낸 『${esc(x.title || '제목 없는 서평')}』 <span class="muted small">${esc(shortTime(x.sentAt))}${x.usedAt ? ' · 가져온 적 있음' : ''}</span></div>
  <div class="btn-row"><button class="btn sm primary" data-act="giftView" data-id="${esc(x.id)}">골라서 가져오기</button><button class="btn sm ghost" data-act="giftHide" data-id="${esc(x.id)}">숨기기</button></div></div>`;
  return `<div class="gift-box"><div class="gift-h"><b>친구가 보낸 서평</b><span class="muted small">같이 활동한 친구의 기록을 골라서 내 서평으로 가져올 수 있어요.</span></div>${gifts.map(row).join('')}</div>`;
}

function sendModal(list) {
  const row = (x) => `<label class="check gift-pick"><input type="checkbox" class="gift-to" value="${esc(x.id)}"> ${esc(x.label)}${x.sentAt ? ` <span class="muted small">(${esc(shortTime(x.sentAt))}에 보냄)</span>` : ''}</label>`;
  openModal(`<div class="modal-head"><h3>짝에게 서평 보내기</h3><button class="btn ghost" data-act="closeModal">닫기 ✕</button></div><div class="modal-body">
  <p class="muted small">같이 의논해서 쓴 서평 기록을 친구에게 보내요. 친구는 필요한 항목만 골라 자기 서평으로 가져가고, 그 뒤에는 각자 고쳐 써요. 책 정보, 활동 답, 제미나이 조언, 독서 일지가 <b>지금 쓴 그대로</b> 가고, 보낸 뒤에 고친 글은 다시 보내야 바뀌어요. <b>서평 완성하기</b>에 쓴 글과 선생님 피드백은 보내지 않아요.</p>
  <p class="small u-fw-700 u-mt-10 u-mb-6">${esc(S.review.roomName)} 친구 <span class="muted u-fw-500">한 번에 6명까지</span></p>${list.length ? `<input type="text" id="giftFind" class="u-mb-8" placeholder="이름으로 찾기" aria-label="이름으로 찾기"><div class="gift-list">${list.map(row).join('')}</div>` : '<p class="muted">이 수업방에 다른 친구가 없어요.</p>'}</div>
  <div class="modal-foot"><button class="btn" data-act="closeModal">취소</button><button class="btn primary" data-act="giftSend"${list.length ? '' : ' disabled'}>보내기</button></div>`, { mid: true });
}

const parse = (s, d) => { try { return JSON.parse(s) ?? d; } catch { return d; } };
const short = (t) => { const s = trimS(t); return s.length > 70 ? `${s.slice(0, 70)}…` : s; };
const strings = (o) => Object.values(o ?? {}).filter((v) => typeof v === 'string' && trimS(v)).join(' / ');
const EXTRA = {
  plot5: ['[선택] 5단 구성', (v) => strings(parse(v, {}))], plot6: ['[선택] 6줄 이야기', (v) => strings(parse(v, []))],
  charmap: ['[선택] 인물 관계도', (v) => { const c = parse(v, {}).chars ?? []; return `인물 ${c.length}명: ${c.map((x) => x.name).join(', ')}`; }],
  conflictMap: ['[선택] 갈등 정리', (v) => strings(parse(v, {}))], myqs: ['내가 만든 질문', (v) => parse(v, []).map((q) => q.final || q.draft).filter(Boolean).join(' / ')],
};
/** 받은 서평의 항목: [묶음 이름, [[칸, 이름, 글]]] */
function giftItems(G) {
  const f = G.fields, q = QUESTIONS[G.genre];
  const extra = (...keys) => keys.filter((k) => f[k]).map((k) => [k, EXTRA[k][0], EXTRA[k][1](f[k])]);
  const books = [...BOOK_FIELDS, { key: 'publisher', label: '출판사' }];
  return [
    ['책 정보', books.filter((b) => trimS(f[b.key])).map((b) => [b.key, b.label, f[b.key]])],
    ...STAGES.slice(1).map((st) => [st.name, [...st.slots.filter((s) => trimS(f[s])).map((s) => [s, s === 'f3' && G.genre === 'literary' ? '관계도 메모' : q[s].title, f[s]]), ...(st.id === 'fact' ? extra('plot5', 'plot6', 'charmap') : st.id === 'infer' ? extra('conflictMap') : [])]]),
    ['골라 쓰기', extra('myqs')], ['제미나이 조언', trimS(f.advice) ? [['advice', '제미나이 조언', f.advice]] : []],
  ].filter(([, items]) => items.length);
}
function viewModal(G) {
  const item = (cls, key, label, text) => `<label class="check gift-item"><input type="checkbox" class="${cls}" value="${esc(key)}"><span><b>${esc(label)}</b><br><span class="muted small">${esc(short(text))}</span></span></label>`;
  const box = (title, items) => `<div class="gift-group"><div class="gift-gt">${esc(title)}</div>${items}</div>`;
  const groups = giftItems(G), js = G.journals.filter((j) => jHasContent({ ...j, qAnswer: j.q_answer })), mine = S.home.reviews.filter((r) => r.genre === G.genre);
  openModal(`<div class="modal-head"><h3>받은 서평에서 가져오기</h3><button class="btn ghost" data-act="closeModal">닫기 ✕</button></div><div class="modal-body">
  <p class="muted small"><b>${esc(G.from)}</b>이(가) ${esc(shortTime(G.sentAt))}에 보낸 서평이에요. 가져올 항목을 고르세요.</p>
  <div class="gift-rule"><b>빈칸만 채워요.</b> 내 서평에 이미 쓴 칸은 그대로 두고 건너뛰어요. 가져온 칸은 선생님 화면에 ‘${esc(G.from)}에게서 가져옴’으로 보여요. 가져온 뒤에는 내 생각을 더해 고쳐 써 보세요.<br><b>서평 완성하기</b>는 각자 쓰기 때문에 가져오지 않아요.</div>
  <div class="field u-mt-12"><label for="giftTarget">가져올 곳</label><select id="giftTarget"><option value="">새 서평으로 가져오기</option>${mine.map((r) => `<option value="${esc(r.id)}">내 서평: ${esc(r.title || '제목 없는 서평')}</option>`).join('')}</select></div>
  <label class="check u-mb-8"><input type="checkbox" id="giftAll"> <b>전체 고르기</b></label>
  ${groups.map(([t, items]) => box(t, items.map(([k, label, text]) => item('gift-k', k, label, text)).join(''))).join('')}
  ${js.length ? box('독서 일지', js.map((j) => item('gift-j', j.id, `${shortTime(j.created_at).slice(0, 5)} 일지${trimS(j.pages) ? ` · ${j.pages}쪽` : ''}`, j.summary || j.quote || j.learn || j.feel || j.wonder)).join('')) : ''}
  ${groups.length || js.length ? '' : '<div class="empty u-p-24">아직 가져올 내용이 없어요.</div>'}</div>
  <div class="modal-foot"><span class="muted small u-mr-auto" id="giftCount">0개 고름</span><button class="btn" data-act="closeModal">취소</button><button class="btn primary" data-act="giftImport" data-id="${esc(G.id)}">고른 항목 가져오기</button></div>`, { wide: true });
}
const checked = (sel) => [...document.querySelectorAll(`${sel}:checked`)].map((c) => c.value);
export function giftCount() { $('#giftCount').textContent = `${document.querySelectorAll('.gift-k:checked, .gift-j:checked').length}개 고름`; }
export function giftAll(on) { document.querySelectorAll('.gift-k, .gift-j').forEach((c) => { c.checked = on; }); giftCount(); }
/** 이름으로 찾기: 보내기 창의 친구 목록 거르기 */
export const giftFind = (key) => document.querySelectorAll('.gift-pick').forEach((l) => { l.hidden = !!key && !l.textContent.includes(key); });

/** 가져온 칸에 맞춰 감정 카드·고른 활동을 이어 주고 진행률을 다시 셈함 */
async function settle(G, { reviewId, filled }) {
  const r = parseX(await api.bareReview(reviewId)), sent = G.chips ?? {};
  for (const k of filled) {
    if (sent[k]?.length && !r.chips[k]?.length) r.chips[k] = sent[k];
    const pick = k === 'charmap' ? 'f3' : k;
    if (FREE_ITEMS.includes(pick) && !r.picks.includes(pick)) r.picks.push(pick);
  }
  await api.saveFields(reviewId, { chips: JSON.stringify(r.chips), picks: JSON.stringify(r.picks) }, progressOf(r));
}

export const actions = {
  giftOpen: async () => {
    openModal(loadingBox('친구 목록을 불러오는 중…'));
    try { await flushAll(); sendModal(await api.giftTargets(S.review.id)); } catch (e) { closeModal(); throw e; }
  },
  giftSend: async () => {
    const to = checked('.gift-to');
    if (!to.length) { toast('보낼 친구를 골라 주세요.', true); return; }
    const n = await api.sendReview(S.review.id, to);
    closeModal();
    toast(`친구 ${n}명에게 서평을 보냈어요.`);
  },
  giftView: async (el) => {
    openModal(loadingBox('받은 서평을 여는 중…'));
    try { S.gift = await api.giftPreview(el.dataset.id); viewModal(S.gift); } catch (e) { closeModal(); throw e; }
  },
  giftImport: async (el) => {
    const keys = checked('.gift-k'), journals = checked('.gift-j');
    if (!keys.length && !journals.length) { toast('가져올 항목을 골라 주세요.', true); return; }
    const res = await api.importGift(el.dataset.id, $('#giftTarget').value, keys, journals);
    closeModal();
    if (res.filled.length) await settle(S.gift, res);
    const msg = [res.filled.length && `${res.filled.length}칸을 채웠어요`, res.journals && `일지 ${res.journals}편을 가져왔어요`, res.skipped && `${res.skipped}칸은 이미 써서 그대로 두었어요`].filter(Boolean);
    toast(`${msg.join(', ') || '새로 채울 빈칸이 없었어요'}.`);
    go('editor', { id: res.reviewId });
  },
  giftHide: async (el) => {
    if (!(await confirmBox('이 서평을 목록에서 숨길까요? 이미 가져온 내용은 그대로 남아요.', '숨기기'))) return;
    await api.hideGift(el.dataset.id);
    await reload();
  },
};

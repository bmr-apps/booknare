// 화면 도우미: 글자 안전 처리, 알림, 모달, 확인창
export const $ = (sel) => document.querySelector(sel);

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** 사용자가 쓴 글을 HTML 에 넣을 때는 반드시 이 함수를 거칩니다 */
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ENTITIES[c]);

export const LOGO = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5V5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2.5z"/><path d="M8 7h7"/></svg>';

export const loadingBox = (msg = '불러오는 중…') => `<div class="loading"><div class="spinner"></div><p>${esc(msg)}</p></div>`;

/** '12/25 09:30' (보는 사람 시간대) */
export function shortTime(v) {
  if (!v) return '';
  const d = new Date(v), p = (n) => String(n).padStart(2, '0');
  return `${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function toast(msg, isErr = false) {
  const el = document.createElement('div');
  el.className = 'toast' + (isErr ? ' err' : '');
  el.textContent = msg;
  $('#toast-root').replaceChildren(el); // 새 알림이 옛 알림을 대신함
  setTimeout(() => el.remove(), isErr ? 4500 : 2600);
}

/** 우리가 쓴 한국어 안내는 그대로, 그 밖의 영어 오류는 알아보기 쉬운 말로 */
export function errMsg(e) {
  const m = String(e?.message ?? e);
  if (/[가-힣]/.test(m)) return m;
  console.error(e);
  if (/fetch|network|load failed/i.test(m)) return '인터넷 연결을 확인한 뒤 다시 시도해 주세요.';
  if (/jwt|permission denied|row-level security/i.test(m)) return '이 기능을 쓸 권한이 없습니다. 다시 로그인해 보세요.';
  return '문제가 생겼어요. 잠시 뒤 다시 시도해 주세요.';
}
export const fail = (e) => toast(errMsg(e), true);

export function openModal(html, { mid = false } = {}) {
  $('#toast-root').replaceChildren(); // 옛 알림이 모달 단추를 가리지 않게
  $('#modal-root').innerHTML = `<div class="overlay" data-act="overlayClose"><div class="modal${mid ? ' mid' : ''}" role="dialog" aria-modal="true">${html}</div></div>`;
  $('#modal-root').querySelector('input, .modal-foot .btn')?.focus();
}
let onClose = null;
export function closeModal() {
  $('#modal-root').innerHTML = '';
  const fn = onClose; onClose = null; fn?.();
}

/** 확인창. msgHtml 안의 사용자 글은 부르는 쪽에서 esc() 를 거쳐야 합니다 */
export function confirmBox(msgHtml, okLabel = '확인', danger = false) {
  return new Promise((resolve) => {
    openModal(`<div class="modal-body"><p class="confirm-text">${msgHtml}</p></div><div class="modal-foot"><button class="btn" id="cfNo">취소</button><button class="btn ${danger ? 'danger solid' : 'primary'}" id="cfYes">${esc(okLabel)}</button></div>`);
    onClose = () => resolve(false);
    $('#cfNo').onclick = closeModal;
    $('#cfYes').onclick = () => { onClose = null; closeModal(); resolve(true); };
  });
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

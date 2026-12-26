// 화면 도우미: 글자 안전 처리, 알림, 모달, 확인창
export const $ = (sel) => document.querySelector(sel);

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** 사용자가 쓴 글을 HTML 에 넣을 때는 반드시 이 함수를 거칩니다 */
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ENTITIES[c]);

/** el 안을 새로 그림. CSP 때문에 HTML 의 style="…" 은 막히므로, 계산한 값은 data-css 로 적고 여기서 적용합니다 */
export function setHtml(el, html) {
  el.innerHTML = html;
  paint(el);
}
function paint(el) { el.querySelectorAll('[data-css]').forEach((x) => { x.style.cssText = x.dataset.css; }); }
/** el 안을 새로 그리되, data-keep 을 붙인 칸에 쓰던 글과 펼쳐 둔 상자(details)는 그대로 둠 */
export function keepHtml(el, html) {
  const kept = [...el.querySelectorAll('[data-keep]')].map((x) => [x.dataset.keep, x.value, x.value !== x.defaultValue, x.open]);
  setHtml(el, html);
  el.querySelectorAll('[data-keep]').forEach((x) => {
    const [, value, dirty, open] = kept.find(([k]) => k === x.dataset.keep) ?? [];
    if (dirty && value !== undefined) x.value = value;
    if (open !== undefined) x.open = open;
  });
  autosizeAll(el);
}
/** el 을 새 HTML 로 바꿔 끼움 */
export function swapHtml(el, html) {
  const box = document.createElement('div');
  setHtml(box, html);
  el.replaceWith(...box.childNodes);
}
/** 글 길이에 맞춰 입력 칸 높이를 늘림 */
export function autosize(t) { t.style.height = 'auto'; t.style.height = Math.max(t.scrollHeight + 2, 96) + 'px'; }
export const autosizeAll = (root = document) => root.querySelectorAll('textarea[data-auto]').forEach(autosize);

export const LOGO = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5V5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2.5z"/><path d="M8 7h7"/></svg>';

export const ICON = {
  book: LOGO,
  spark: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l1.9 6.1L20 10l-6.1 1.9L12 18l-1.9-6.1L4 10l6.1-1.9z"/></svg>',
  lock: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-label="잠김"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
  check: '✓',
};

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

/** 크기: mid(조금 넓게), wide(화면 가득) */
export function openModal(html, { mid = false, wide = false } = {}) {
  $('#toast-root').replaceChildren(); // 옛 알림이 모달 단추를 가리지 않게
  setHtml($('#modal-root'), `<div class="overlay" data-act="overlayClose"><div class="modal${mid ? ' mid' : ''}${wide ? ' wide' : ''}" role="dialog" aria-modal="true" tabindex="-1">${html}</div></div>`);
  const box = $('#modal-root .modal');
  (mid || wide ? box : box.querySelector('input:not([type=radio], [type=checkbox]), .modal-foot .btn') ?? box).focus();
  autosizeAll(box);
}
/** 모달 안을 다시 그리되 스크롤 자리는 그대로 */
export function redrawModal(html, opts, sels = ['.modal']) {
  const at = sels.map((s) => $(`#modal-root ${s}`)?.scrollTop ?? 0);
  openModal(html, opts);
  sels.forEach((s, i) => { const el = $(`#modal-root ${s}`); if (el) el.scrollTop = at[i]; });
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
/** 긴 글을 복사. 안 되면 직접 복사할 수 있게 글을 보여 줌 */
export async function copyLong(text, doneMsg) {
  if (await copyText(text)) { toast(doneMsg); return; }
  openModal(`<div class="modal-head"><h3>직접 복사해 주세요</h3><button class="btn ghost sm" data-act="closeModal">닫기</button></div><div class="modal-body"><p class="muted small mb">아래 글이 모두 선택되어 있어요. Ctrl+C(맥은 ⌘+C)를 눌러 복사하세요.</p><textarea id="manualCopy" rows="12" readonly aria-label="복사할 글">${esc(text)}</textarea></div>`);
  $('#manualCopy').focus();
  $('#manualCopy').select();
}

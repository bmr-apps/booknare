// 화면 전환: 그리기(render) → 자료 불러오기(reload) → 다시 그리기
import { S } from './state.js';
import { $, fail, setHtml } from './ui.js';

const app = {};
/** main.js 가 화면 목록을 넘겨줌. views·loaders: 이름 → 함수, frame: 화면을 감싸는 틀, leave: 떠나기 전 할 일, drawn: 그린 뒤 할 일 */
export const setup = (parts) => Object.assign(app, parts);

export function render() {
  setHtml($('#app'), app.frame(app.views[S.view]()));
  app.drawn();
}

/** 화면을 바꾸고 자료를 새로 불러옴 */
export async function go(view, opts = {}) {
  const session = S.session;
  await app.leave();
  if (session !== S.session) return;
  S.view = view;
  app.enter[view]?.(opts);
  render();
  window.scrollTo(0, 0);
  reload(true).catch(fail);
}

let loadNo = 0;
/** first: 화면을 막 열었을 때. 불러오는 사이에 입력 칸에 쓴 글과 커서를 잃지 않음 */
export async function reload(first = false) {
  const no = ++loadNo, session = S.session, load = app.loaders[S.view];
  if (!load) return;
  const data = await load();
  if (no !== loadNo || session !== S.session) return; // 그사이 화면이나 사람이 바뀌었으면 늦게 온 응답은 버림
  if (typeof data === 'function') { data(); return; } // 스스로 그리는 화면(편집기)이나 다른 화면으로 보내는 경우
  Object.assign(S, data);
  const typed = first ? [...document.querySelectorAll('#app form input[id]')].filter((x) => x.value !== x.defaultValue || x === document.activeElement).map((x) => [x.id, x.value, x === document.activeElement]) : [];
  render();
  typed.forEach(([id, value, focus]) => { const x = document.getElementById(id); if (x) { x.value = value; if (focus) x.focus(); } });
}

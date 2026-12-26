// 학부모 화면: 코드로 자녀와 연결, 완성한 서평 읽기, 피드백 / 교사: 학부모 연결 관리
import * as api from '../api.js';
import { genreChip } from '../labels.js';
import { go, reload, render } from '../nav.js';
import { S } from '../state.js';
import { $, closeModal, confirmBox, copyText, esc, loadingBox, openModal, shortTime, toast } from '../ui.js';

/* ───────── 학부모 ───────── */
export function codeView() {
  const linked = S.children?.length;
  return `<div class="page-head"><div><h1>${linked ? '자녀 더 연결하기' : '학부모 연결하기'}</h1><p>선생님께 받은 학부모 코드를 넣으면 자녀가 완성한 서평을 읽고 피드백을 남길 수 있어요.</p></div></div>
  <div class="card narrow"><form id="guardianForm"><div class="field"><label for="gdCode">학부모 코드</label><input type="text" id="gdCode" name="code" class="code-input" maxlength="12" autocomplete="off" placeholder="예: ABCD2345"><span class="muted small">코드는 한 번만 쓸 수 있고, 만든 날부터 7일 동안 쓸 수 있어요.</span></div>
  <div class="btn-row"><button class="btn primary" type="submit">확인하기</button>${linked ? '<button class="btn" type="button" data-act="nav" data-view="gfinals">취소</button>' : ''}</div></form>
  <p class="muted small mt">연결하면 로그인한 메일 주소(${esc(S.me.email)})가 저장되고, 담당 선생님이 누구의 계정이 연결되었는지 확인하는 데 써요.</p></div>
  ${linked ? '' : '<p class="muted small mt">학생이나 선생님이라면 로그아웃한 뒤 학교 구글 계정(@bmrschool.org)으로 다시 로그인해 주세요.</p>'}`;
}
function codeConfirmModal(name, code) {
  openModal(`<div class="modal-head"><h3>이 학생이 맞나요?</h3></div><div class="modal-body"><p><b>${esc(name)}</b> 학생의 보호자로 연결할까요?</p><p class="muted small mt">이름의 일부만 보여요. 자녀의 이름이 아니면 연결하지 말고 선생님께 알려 주세요.</p></div>
  <div class="modal-foot"><button class="btn" data-act="closeModal">아니요</button><button class="btn primary" data-act="guardianLink" data-code="${esc(code)}">네, 연결할게요</button></div>`);
}
const child = () => S.children.find((c) => c.person_id === S.childId);

export function finalsView() {
  const kids = S.children;
  if (!kids || !S.finals) return loadingBox();
  const tabs = kids.length > 1 ? `<div class="tabs">${kids.map((c) => `<button data-act="pickChild" data-id="${esc(c.person_id)}" class="${c.person_id === S.childId ? 'on' : ''}">${esc(c.name)}</button>`).join('')}</div>` : '';
  const card = (r) => {
    const n = S.gfb.filter((f) => f.review_id === r.review_id).length;
    return `<button class="review-card" data-act="openFinal" data-id="${esc(r.review_id)}"><span class="btn-row">${genreChip(r.genre)}${n ? `<span class="chip">내 피드백 ${n}</span>` : ''}</span>
    <strong class="card-title">${esc(r.final_title || r.title)}</strong><span class="muted small">『${esc(r.title)}』${r.author ? ` · ${esc(r.author)}` : ''}</span><span class="meta"><span>완성한 날</span><span>${esc(shortTime(r.completed_at))}</span></span></button>`;
  };
  return `<div class="page-head"><div><h1>${esc(child().name)} 학생의 서평</h1><p>학생이 <b>완성한 서평</b>만 보여요. 쓰는 중인 글과 독서 일지는 보이지 않아요.</p></div><button class="btn" data-act="refresh">새로 고침</button></div>${tabs}${S.finals.length
    ? `<div class="review-grid">${S.finals.map(card).join('')}</div>`
    : '<div class="empty"><h3>아직 완성한 서평이 없어요</h3><p>학생이 서평을 완성하면 여기에 보여요.</p></div>'}`;
}
function renderFinal(id) {
  const r = S.finals.find((f) => f.review_id === id), mine = S.gfb.filter((f) => f.review_id === id);
  openModal(`<div class="modal-head"><div class="u-fx-1 u-mw-0"><div class="btn-row">${genreChip(r.genre)}<span class="chip done-chip">완성 ${esc(shortTime(r.completed_at))}</span></div><h3 class="u-mt-4">『${esc(r.title)}』${r.author ? ` <span class="muted u-fs-14 u-fw-600">${esc(r.author)}</span>` : ''}</h3></div><button class="btn ghost" data-act="closeModal">닫기 ✕</button></div>
  <div class="tr-grid"><div class="tr-answers"><article class="final-read">${r.final_title ? `<h2>${esc(r.final_title)}</h2>` : ''}<p class="pre">${esc(r.final_text)}</p></article></div>
  <div class="tr-side"><div class="tr-side-body"><h4 class="u-mb-8">내가 남긴 피드백</h4>${mine.length
    ? mine.map((f) => `<div class="pfb"><div class="pfb-h"><span class="muted small">${esc(shortTime(f.at))}</span><button class="btn ghost sm danger-text" data-act="delGfb" data-id="${esc(f.id)}" data-review="${esc(id)}">지우기</button></div><p class="pre">${esc(f.text)}</p></div>`).join('')
    : '<p class="muted small">아직 남긴 피드백이 없어요.</p>'}
  <div class="field u-mt-12"><label for="gfbText">피드백 쓰기</label><textarea id="gfbText" rows="5" maxlength="3000" data-auto placeholder="좋았던 점이나 더 듣고 싶은 이야기를 써 주세요."></textarea></div>
  <div class="btn-row u-mt-8"><button class="btn primary" data-act="addGfb" data-id="${esc(id)}">피드백 남기기</button><span class="muted small">${esc(child().name)} 학생과 선생님만 볼 수 있어요.</span></div></div></div></div>`, { wide: true });
}

/** 학부모 화면 자료: 연결된 자녀가 없으면 코드 입력으로 */
export async function loadFinals() {
  const children = await api.myChildren();
  if (!children.length) return () => { S.children = children; go('gcode'); };
  const childId = children.some((c) => c.person_id === S.childId) ? S.childId : children[0].person_id;
  const [finals, gfb] = await Promise.all([api.childFinals(childId), api.myGuardianFeedback(childId)]);
  return { children, childId, finals, gfb };
}

export const forms = {
  guardianForm: async ({ code }) => codeConfirmModal((await api.useGuardianCode(code, false)).name, code),
};

/* ───────── 교사: 명단에서 학부모 연결 관리 ───────── */
const expiry = (v) => shortTime(v).split(' ')[0];
async function guardianModal(personId) {
  const s = S.roster.find((x) => x.person_id === personId), { links, codes } = await api.guardiansOf(personId);
  if (S.view !== 'roster') return;
  const link = (g) => `<li><span><b>${esc(g.email)}</b> <span class="muted small">${esc(shortTime(g.at))} 연결</span></span><button class="btn sm danger" data-act="unlinkGuardian" data-id="${esc(g.id)}" data-person="${esc(personId)}" data-email="${esc(g.email)}">연결 끊기</button></li>`;
  const code = (c) => `<li><span><b class="code-text">${esc(c.code)}</b> <span class="muted small">${esc(expiry(c.expires_at))}까지</span></span><span class="btn-row"><button class="btn sm" data-act="copyGcode" data-code="${esc(c.code)}">안내 글 복사</button><button class="btn sm ghost" data-act="delGcode" data-code="${esc(c.code)}" data-person="${esc(personId)}">지우기</button></span></li>`;
  openModal(`<div class="modal-head"><h3>${esc(s.name)} 학생의 학부모 연결</h3><button class="btn ghost sm" data-act="closeModal">닫기</button></div><div class="modal-body">
  <p class="muted small mb">학부모는 이 학생이 <b>완성한 서평만</b> 읽고 피드백을 쓸 수 있어요. 학생 한 명에 두 명까지 연결돼요.</p>
  <h4>연결된 학부모 ${links.length}명</h4>${links.length ? `<ul class="line-list">${links.map(link).join('')}</ul>` : '<p class="muted small mb">아직 연결된 학부모가 없어요.</p>'}
  <h4>아직 쓰지 않은 코드 ${codes.length}개</h4>${codes.length ? `<ul class="line-list">${codes.map(code).join('')}</ul>` : ''}
  <p class="muted small mb">코드는 한 번만, 7일 동안 쓸 수 있어요. 학생을 거치지 말고 학부모에게 직접 보내 주세요.</p>
  <button class="btn primary" data-act="newGcode" data-person="${esc(personId)}"${links.length + codes.length < 2 ? '' : ' disabled'}>학부모 코드 만들기</button></div>`, { mid: true });
}

export const actions = {
  refresh: () => reload(),
  pickChild: (el) => { S.childId = el.dataset.id; S.finals = null; render(); return reload(); },
  guardianLink: async (el) => {
    await api.useGuardianCode(el.dataset.code, true);
    closeModal();
    toast('연결했어요!');
    return go('gfinals');
  },
  openFinal: (el) => renderFinal(el.dataset.id),
  addGfb: async (el) => {
    const text = $('#gfbText').value.trim();
    if (text.length < 2) { toast('피드백을 써 주세요.', true); return; }
    await api.addGuardianFeedback(el.dataset.id, text);
    await reload();
    if (S.finals.some((f) => f.review_id === el.dataset.id)) renderFinal(el.dataset.id); else closeModal();
    toast('피드백을 남겼어요.');
  },
  delGfb: async (el) => {
    const id = el.dataset.review;
    if (await confirmBox('이 피드백을 지울까요?', '지우기', true)) {
      await api.deleteGuardianFeedback(el.dataset.id);
      await reload();
    }
    if (S.finals.some((f) => f.review_id === id)) renderFinal(id);
  },

  openGuardians: (el) => guardianModal(el.dataset.id),
  newGcode: async (el) => { await api.createGuardianCode(el.dataset.person); await guardianModal(el.dataset.person); },
  copyGcode: async (el) => {
    const url = new URL(import.meta.env.BASE_URL, location.origin).href, code = el.dataset.code;
    const text = `[책나래] 자녀가 완성한 서평을 읽고 피드백을 남기실 수 있습니다.\n1. ${url} 에 접속합니다.\n2. 학부모님의 구글 계정으로 로그인합니다. (학교 계정이 아닌 계정)\n3. 학부모 코드 ${code} 를 입력합니다.\n코드는 한 번만, 7일 동안 쓸 수 있습니다.`;
    toast((await copyText(text)) ? '학부모에게 보낼 안내 글을 복사했어요.' : `코드: ${code}`);
  },
  delGcode: async (el) => { await api.deleteGuardianCode(el.dataset.code); await guardianModal(el.dataset.person); },
  unlinkGuardian: async (el) => {
    const { id, person, email } = el.dataset;
    if (await confirmBox(`<b>${esc(email)}</b> 계정의 연결을 끊을까요?<br><span class="small muted">이 계정에서는 학생의 서평이 바로 보이지 않게 돼요. 남긴 피드백은 학생과 교사에게 남아요.</span>`, '연결 끊기', true)) await api.unlinkGuardian(id, person);
    await guardianModal(person);
  },
};

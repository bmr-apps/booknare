// 모둠 토의: 토의방 목록 (학생 화면, 교사 화면)
import * as api from '../api.js';
import { GROUP_MAX } from '../content.js';
import { roomTitle, studentLabel } from '../labels.js';
import { go, reload } from '../nav.js';
import { S } from '../state.js';
import { $, closeModal, confirmBox, esc, loadingBox, openModal, shortTime, toast } from '../ui.js';
import { activeRooms } from './student.js';

const isStudent = () => S.me.role === 'student';
function kindChip(g) {
  if (g.kind === 'team') return '<span class="chip">선생님이 짠 모둠</span>';
  if (g.creatorId === S.me.id) return '<span class="chip opt">내가 연 토의방</span>';
  if (!isStudent() && !g.byTeacher) return '<span class="chip opt">학생이 연 토의방</span>';
  return `<span class="chip">${g.byTeacher ? '선생님이' : '친구가'} 연 토의방</span>`;
}
const roomName = (id) => { const r = (isStudent() ? S.myRooms : S.rooms)?.find((x) => x.id === id); return r ? r.name : ''; };
const codeLine = (g) => (g.kind === 'open' ? `<div class="dg-code">입장 코드 <b>${esc(g.code)}</b> <button class="btn ghost sm" data-act="copyCode" data-code="${esc(g.code)}">복사</button> <span class="muted small">${g.members.length} / ${GROUP_MAX}명 · 연 사람: ${esc(g.createdBy)}</span></div>` : '');
/** 토의 목록 한 줄: 열기 + (지울 수 있으면) 지우기 */
const sessItem = (x, canDel) => `<div class="sess-row"><button class="sess-item" data-act="openSess" data-id="${esc(x.id)}"><b>${esc(x.title)}</b><span class="muted small">${esc(shortTime(x.createdAt))}${x.hasAdvice ? ' · 제미나이 답 있음' : ''}${x.hasSummary ? ' · 정리 있음' : ''}</span></button>${canDel ? `<button class="btn ghost sm danger-text" data-act="sessDel" data-id="${esc(x.id)}">지우기</button>` : ''}</div>`;
/** 이름·닫기·지우기 (연 학생과 담당 교사) */
const manage = (g) => {
  const id = `data-id="${esc(g.id)}"`;
  return `${g.kind === 'open' ? `<button class="btn sm" data-act="dRename" ${id}>이름 바꾸기</button><button class="btn sm" data-act="dClose" ${id}>${g.closed ? '다시 열기' : '닫기'}</button>` : ''}<button class="btn ghost sm danger-text" data-act="dDel" ${id}>토의방 지우기</button>`;
};

export function groupsView() {
  const G = S.groups, rooms = activeRooms();
  const head = `<div class="page-head"><div><h1>모둠 토의</h1><p>토의방에서 친구들과 서평이나 독서 일지를 모아 제미나이에게 정리와 논제를 받고, 함께 토의한 내용을 기록해요. 토의방은 선생님도, 나도 열 수 있어요.</p></div><div class="btn-row">${G && rooms.length ? '<button class="btn primary" data-act="dOpen">+ 토의방 열기</button>' : ''}<button class="btn" data-act="groupsRefresh">새로 고침</button></div></div>`;
  if (!G) return head + loadingBox();
  if (!rooms.length && !G.mine.length) return `${head}<div class="empty"><h3>들어간 수업방이 없어요</h3><p>수업방에 들어가면 토의방을 열거나 들어갈 수 있어요.</p></div>`;
  const mine = (g) => {
    const own = g.creatorId === S.me.id && g.kind === 'open';
    return `<div class="card dg-card mb${g.closed ? ' closed' : ''}"><div class="btn-row"><h3>${esc(g.name)}</h3>${kindChip(g)}<span class="chip">${esc(roomName(g.roomId))}</span>${g.closed ? '<span class="chip">닫힘</span>' : ''}</div>${codeLine(g)}
    <p class="small u-m-8-0">${g.members.map((m) => `<span class="mem${m.id === S.me.id ? ' me' : ''}">${esc(m.label)}</span>`).join('')}</p>
    <div class="btn-row u-mb-10">${g.closed ? '' : `<button class="btn primary sm" data-act="sessNew" data-id="${esc(g.id)}">+ 새 토의 시작</button>`}${own ? manage(g) : ''}${g.kind === 'open' ? `<button class="btn ghost sm" data-act="dLeave" data-id="${esc(g.id)}">나가기</button>` : ''}</div>
    ${g.sessions.length ? `<div class="sess-list">${g.sessions.map((x) => sessItem(x, x.by === S.me.id)).join('')}</div>` : '<p class="muted small">아직 토의가 없어요. ‘새 토의 시작’을 눌러 보세요.</p>'}</div>`;
  };
  const open = (g) => {
    const full = g.members.length >= GROUP_MAX;
    return `<div class="pick-row"><div><b>${esc(g.name)}</b> ${kindChip(g)}<p class="muted small">${esc(roomName(g.roomId))} · 연 사람: ${esc(g.createdBy)} · ${g.members.length} / ${GROUP_MAX}명${g.members.length ? ` · ${g.members.map((m) => esc(m.label)).join(', ')}` : ''}</p></div><button class="btn sm${full ? '' : ' primary'}" data-act="dJoin" data-id="${esc(g.id)}"${full ? ' disabled' : ''}>${full ? '꽉 참' : '들어가기'}</button></div>`;
  };
  return `${head}<div class="card mb"><form id="groupCodeForm" class="inline-fields"><div class="field u-fx-1 u-mw-200"><label for="dcCode">입장 코드로 들어가기 <span class="muted small">친구가 알려 준 토의방 코드</span></label><input type="text" id="dcCode" name="code" maxlength="8" placeholder="예: AB3CD" autocomplete="off" class="code-input"></div><button class="btn" type="submit">들어가기</button></form></div>
  <h3 class="sec-h">내 토의방</h3>${G.mine.length ? G.mine.map(mine).join('') : '<div class="empty mb"><h3>아직 들어간 토의방이 없어요</h3><p>토의방을 열거나, 아래에서 친구가 연 토의방에 들어가 보세요.</p></div>'}
  <h3 class="sec-h">들어갈 수 있는 토의방</h3>${G.open.length ? G.open.map(open).join('') : '<p class="muted small">지금 열려 있는 다른 토의방이 없어요.</p>'}`;
}

export function teacherGroupsView() {
  const T = S.tgroups, room = S.rooms?.find((r) => r.id === S.tgRoom), can = room?.canEdit;
  const head = `<div class="page-head"><div><button class="btn ghost sm back" data-act="nav" data-view="rooms">← 수업방 관리</button><h1>토의방 <span class="muted sub-year">${room ? esc(roomTitle(room)) : ''}</span></h1><p>선생님이 토의방을 열거나 명단에서 모둠을 짤 수 있고, 학생도 토의방을 열 수 있어요. 토의를 누르면 모은 글, 제미나이 답, 토의 기록을 볼 수 있어요.</p></div>
  <div class="btn-row">${T && can && !room.archived ? '<button class="btn primary" data-act="dOpen">+ 토의방 열기</button>' : ''}<button class="btn" data-act="openRoster" data-id="${esc(S.tgRoom)}">명단·모둠 짜기</button><button class="btn" data-act="groupsRefresh">새로 고침</button></div></div>`;
  if (!T || !room) return head + loadingBox();
  const alone = T.roster.filter((s) => s.class_no !== '시범' && !T.groups.some((g) => g.members.some((m) => m.id === s.person_id)));
  const aloneBox = alone.length ? `<div class="card dg-alone mb"><b>아직 토의방이 없는 학생 ${alone.length}명</b> <span class="muted small">토의방에 넣어 주거나, 친구가 연 방에 들어가도록 안내해 주세요.</span><p class="small u-mt-6">${alone.map((s) => `<span class="mem">${studentLabel(s)}</span>`).join('')}</p></div>` : '';
  const card = (g) => {
    const rest = T.roster.filter((s) => !g.members.some((m) => m.id === s.person_id)), id = esc(g.id);
    return `<div class="room-card${g.closed ? ' archived' : ''}"><div class="btn-row"><h3>${esc(g.name)}</h3>${kindChip(g)}${g.closed ? '<span class="chip">닫힘</span>' : ''}</div>${codeLine(g)}
    <div class="small">${g.members.length ? g.members.map((m) => `<span class="mem">${esc(m.label)}${can ? ` <button class="x" data-act="dMemDel" data-id="${id}" data-p="${esc(m.id)}" aria-label="${esc(m.label)} 빼기">×</button>` : ''}</span>`).join('') : '<span class="muted">아직 참여 학생이 없어요</span>'}</div>
    ${can && rest.length && g.members.length < GROUP_MAX ? `<div class="inline-fields"><select id="dm-${id}" class="u-fx-1" aria-label="넣을 학생">${rest.map((s) => `<option value="${esc(s.person_id)}">${studentLabel(s)}</option>`).join('')}</select><button class="btn sm" data-act="dMemAdd" data-id="${id}">넣기</button></div>` : ''}
    ${g.sessions.length ? g.sessions.map((x) => sessItem(x, can)).join('') : '<p class="muted small">토의 없음</p>'}${can ? `<div class="btn-row">${manage(g)}</div>` : ''}</div>`;
  };
  return head + aloneBox + (T.groups.length ? `<div class="room-grid">${T.groups.map(card).join('')}</div>` : '<div class="empty"><h3>아직 토의방이 없어요</h3><p>‘+ 토의방 열기’를 누르거나, 명단 화면에서 모둠 번호를 골라 저장하세요. 학생도 직접 토의방을 열 수 있어요.</p></div>');
}

function openGroupModal() {
  const rooms = activeRooms();
  const body = isStudent()
    ? `${rooms.length > 1 ? `<div class="field"><label for="dRoom">수업방</label><select id="dRoom">${rooms.map((r) => `<option value="${esc(r.id)}">${esc(roomTitle(r))}</option>`).join('')}</select></div>` : ''}<p class="muted small">토의방을 열면 입장 코드가 생겨요. 같은 수업방 친구에게 코드를 알려 주거나, 친구가 ‘들어갈 수 있는 토의방’에서 바로 들어올 수 있어요. 한 방에 ${GROUP_MAX}명까지 들어올 수 있어요.</p>`
    : `<div class="field"><p class="small u-fw-700 u-mb-6">참여 학생 <span class="muted u-fw-500">고르지 않으면 학생이 입장 코드로 들어와요 (최대 ${GROUP_MAX}명)</span></p><div class="dg-pick">${S.tgroups.roster.map((s) => `<label class="check"><input type="checkbox" class="dPick" value="${esc(s.person_id)}"> ${studentLabel(s)}</label>`).join('')}</div></div>`;
  openModal(`<div class="modal-head"><h3>토의방 열기</h3></div><form id="groupForm"><div class="modal-body"><div class="field"><label for="dName">토의방 이름</label><input type="text" id="dName" name="name" maxlength="60" placeholder="예: 『아몬드』 읽은 사람 모여라"></div>${body}</div><div class="modal-foot"><button class="btn" type="button" data-act="closeModal">취소</button><button class="btn primary" type="submit">열기</button></div></form>`, { mid: !isStudent() });
  $('#dName').focus();
}
const groupOf = (el) => (isStudent() ? S.groups.mine : S.tgroups.groups).find((g) => g.id === el.dataset.id);
/** 토의 지우기 확인. 지웠으면 true */
export async function removeSession(id, title) {
  if (!(await confirmBox(`‘<b>${esc(title)}</b>’ 토의를 지울까요?<br><span class="small muted">이 토의에 남긴 제미나이 답, 토의 기록, 모둠 정리도 함께 보이지 않게 돼요. 모둠원 모두의 목록에서 사라지고, 되돌릴 수 없어요.</span>`, '토의 지우기', true))) return false;
  await api.deleteSession(id);
  toast('토의를 지웠어요.');
  return true;
}

export const forms = {
  groupForm: async ({ name }) => {
    if (!name.trim()) throw new Error('토의방 이름을 써 주세요.');
    const people = isStudent() ? null : [...document.querySelectorAll('.dPick:checked')].map((c) => c.value);
    if (people?.length > GROUP_MAX) throw new Error(`한 토의방에는 ${GROUP_MAX}명까지 들어갈 수 있어요.`);
    await api.openGroup(isStudent() ? $('#dRoom')?.value ?? activeRooms()[0].id : S.tgRoom, name, people);
    closeModal();
    await reload();
    toast(isStudent() ? '토의방을 열었어요. 입장 코드를 친구들에게 알려 주세요.' : '토의방을 열었어요. 학생은 입장 코드로 들어올 수 있어요.');
  },
  groupCodeForm: async ({ code }) => {
    if (!code.trim()) throw new Error('입장 코드를 써 주세요.');
    const name = await api.joinGroup(code.trim());
    await reload();
    toast(`‘${name}’ 토의방에 들어갔어요.`);
  },
  groupNameForm: async ({ name }, f) => { await api.renameGroup(f.dataset.id, name); closeModal(); await reload(); },
  sessForm: async ({ title }, f) => { const id = await api.createSession(f.dataset.id, title); closeModal(); go('session', { id }); },
};
export const actions = {
  openTG: (el) => go('tgroups', { roomId: el.dataset.id }),
  groupsRefresh: () => reload(),
  dOpen: () => openGroupModal(),
  dJoin: async (el) => { const name = await api.joinGroup(el.dataset.id); await reload(); toast(`‘${name}’ 토의방에 들어갔어요.`); },
  dLeave: async (el) => {
    if (!(await confirmBox('이 토의방에서 나갈까요?<br><span class="small muted">내가 공유한 글은 토의에서 사라지고, 내가 쓴 토의 기록은 그대로 남아요.</span>', '나가기', true))) return;
    await api.leaveGroup(el.dataset.id);
    await reload();
    toast('토의방에서 나왔어요.');
  },
  dRename: (el) => { const g = groupOf(el); openModal(`<div class="modal-head"><h3>토의방 이름 바꾸기</h3></div><form id="groupNameForm" data-id="${esc(g.id)}"><div class="modal-body"><input type="text" name="name" aria-label="토의방 이름" maxlength="60" value="${esc(g.name)}"></div><div class="modal-foot"><button class="btn" type="button" data-act="closeModal">취소</button><button class="btn primary" type="submit">저장</button></div></form>`); },
  dClose: async (el) => {
    const g = groupOf(el);
    if (!(await confirmBox(g.closed ? '토의방을 다시 열까요?' : '토의방을 닫을까요? 닫으면 새 친구가 들어올 수 없고 토의 기록은 보기만 할 수 있어요. 다시 열 수 있어요.', g.closed ? '다시 열기' : '닫기', !g.closed))) return;
    await api.closeGroup(g.id, !g.closed);
    await reload();
  },
  dDel: async (el) => {
    const g = groupOf(el), n = g.sessions.length;
    if (!(await confirmBox(`‘<b>${esc(g.name)}</b>’ 토의방을 지울까요?<br><span class="small muted">${n ? `이 방의 토의 ${n}개와 기록도 함께 보이지 않게 돼요. ` : ''}모둠원 모두의 목록에서 사라지고, 되돌릴 수 없어요.</span>`, '토의방 지우기', true))) return;
    await api.deleteGroup(g.id);
    await reload();
    toast('토의방을 지웠어요.');
  },
  dMemAdd: async (el) => { await api.setGroupMember(el.dataset.id, document.getElementById(`dm-${el.dataset.id}`).value, true); await reload(); },
  dMemDel: async (el) => {
    const name = groupOf(el).members.find((m) => m.id === el.dataset.p).label;
    if (!(await confirmBox(`<b>${esc(name)}</b> 학생을 이 토의방에서 뺄까요?<br><span class="small muted">이 학생이 공유한 글은 토의에서 사라지고, 쓴 기록은 남아요.</span>`, '빼기', true))) return;
    await api.setGroupMember(el.dataset.id, el.dataset.p, false);
    await reload();
  },
  saveTeams: async () => {
    const sel = [...document.querySelectorAll('.g-no')], map = Object.fromEntries(sel.map((x) => [x.dataset.id, x.value ? Number(x.value) : null]));
    const moved = sel.filter((x) => x.dataset.was && x.dataset.was !== x.value).length;
    if (moved && !(await confirmBox(`모둠이 바뀌는 학생이 ${moved}명 있어요. 저장할까요?<br><span class="small muted">그 학생이 앞 모둠의 토의에 공유한 글은 사라져요. 쓴 토의 기록은 남아요.</span>`, '저장'))) return;
    await api.saveTeams(S.rosterId, map);
    await reload();
    toast('모둠을 저장했어요.');
  },
  sessNew: (el) => { openModal(`<div class="modal-head"><h3>새 토의 시작</h3></div><form id="sessForm" data-id="${esc(el.dataset.id)}"><div class="modal-body"><div class="field"><label for="sessTitle">토의 이름</label><input type="text" id="sessTitle" name="title" maxlength="100" placeholder="예: 1차 토의 - 인물의 선택"></div></div><div class="modal-foot"><button class="btn" type="button" data-act="closeModal">취소</button><button class="btn primary" type="submit">만들기</button></div></form>`); },
  openSess: (el) => go('session', { id: el.dataset.id }),
  sessDel: async (el) => {
    const s = (isStudent() ? S.groups.mine : S.tgroups.groups).flatMap((g) => g.sessions).find((x) => x.id === el.dataset.id);
    if (await removeSession(s.id, s.title)) await reload();
  },
};

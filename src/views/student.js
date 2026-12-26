// 로그인 전 화면과 학생 화면
import { roomTitle } from '../labels.js';
import { S } from '../state.js';
import { esc, loadingBox, openModal, shortTime } from '../ui.js';

export function guestView() {
  return `<section class="hero"><h1>책나래</h1><p>학생들이 책을 읽고 사실·추론·비판·공감·창조의 다섯 단계로 생각을 기록하는 공간입니다.</p><p class="muted">학생과 선생님은 학교 구글 계정(@bmrschool.org)으로, 학부모는 평소 쓰는 구글 계정으로 로그인해 주세요.</p><div class="btn-row"><button class="btn primary lg" data-act="login">구글 계정으로 로그인</button></div><p class="muted small mt">학부모는 선생님께 받은 학부모 코드가 있어야 자녀의 서평을 볼 수 있어요.</p></section>`;
}

/** 보관하지 않은 내 수업방 */
export const activeRooms = () => (S.myRooms ?? []).filter((r) => !r.archived);
export function roomBanner() {
  const rooms = activeRooms();
  if (!rooms.length) return '<div class="room-banner none"><span><b>아직 들어간 수업방이 없어요.</b> 선생님께 받은 입장 코드로 수업방에 들어가 주세요.</span><button class="btn sm primary" data-act="nav" data-view="srooms">수업방 들어가기</button></div>';
  return `<div class="room-banner"><span class="rb-label">내 수업방</span>${rooms.map((r) => `<span class="rb-room">${esc(roomTitle(r))} <small>${esc(r.teacher)} 선생님</small></span>`).join('')}<button class="btn sm ghost" data-act="nav" data-view="srooms">${rooms.length > 1 ? '수업방 확인' : '잘못 들어왔나요?'}</button></div>`;
}

export function profileView() {
  const p = S.me.profile, first = !p;
  return `<div class="page-head"><div><h1>${first ? '처음 오셨네요! 내 정보를 등록해요' : '내 정보'}</h1><p>기수·반·번호·이름은 언제든 고칠 수 있어요.</p></div></div>
  <div class="card narrow"><form id="profileForm">
    <div class="field"><label for="pfCohort">기수<span class="req">*</span></label><div class="cohort-box">(<input type="text" id="pfCohort" name="cohort" inputmode="numeric" maxlength="3" data-digits value="${esc(p?.cohort)}" placeholder="숫자">)기</div><span class="muted small">숫자만 입력해요.</span></div>
    <div class="inline-fields"><div class="field grow"><label for="pfClass">반<span class="req">*</span></label><input type="text" id="pfClass" name="classNo" maxlength="20" value="${esc(p?.class_no)}" placeholder="예: 3"></div>
    <div class="field grow"><label for="pfNumber">번호<span class="req">*</span></label><input type="text" id="pfNumber" name="number" inputmode="numeric" maxlength="3" data-digits value="${esc(p?.number)}" placeholder="예: 7"></div></div>
    <div class="field mt"><label for="pfName">이름<span class="req">*</span></label><input type="text" id="pfName" name="name" maxlength="40" value="${esc(p?.name)}" placeholder="이름"></div>
    <p class="muted small mb">로그인 계정: ${esc(S.me.email)}</p>
    <div class="btn-row"><button class="btn primary" type="submit">저장하기</button>${first ? '' : '<button class="btn" type="button" data-act="nav" data-view="home">취소</button>'}</div>
  </form></div>`;
}

export function studentRoomsView() {
  const rooms = S.myRooms;
  const card = (r) => {
    const fresh = S.justJoined === r.id;
    return `<div class="room-card${r.archived ? ' archived' : ''}${fresh ? ' fresh' : ''}"><div class="btn-row"><span class="chip">${esc(r.school_year)}</span>${fresh ? '<span class="chip new">방금 들어감</span>' : ''}${r.archived ? '<span class="chip">보관됨</span>' : ''}</div><h3>${esc(r.name)}</h3><p class="muted small">담당: ${esc(r.teacher)} 선생님 · 들어온 날 ${esc(shortTime(r.joined_at))}</p><div class="btn-row mt"><button class="btn sm ghost" data-act="leaveRoom" data-id="${esc(r.id)}">이 수업방에서 나가기</button></div></div>`;
  };
  const list = !rooms ? loadingBox() : rooms.length
    ? `<h2 class="section-title">지금 들어가 있는 수업방 ${rooms.length}곳</h2><p class="muted small mb">우리 반 수업방이 아니면 ‘이 수업방에서 나가기’를 누르고, 선생님께 받은 코드로 다시 들어가세요.</p><div class="room-grid">${rooms.map(card).join('')}</div>`
    : '<div class="empty"><h3>들어간 수업방이 없어요</h3><p>선생님께 받은 입장 코드를 위에 입력하세요.</p></div>';
  return `<div class="page-head"><div><h1>수업방</h1><p>선생님께 받은 입장 코드로 수업방에 들어가요. 들어가기 전에 어느 수업방인지 한 번 더 확인해요.</p></div></div>
  <div class="card mb"><form id="joinForm" class="inline-fields"><div class="field grow-2"><label for="joinCode">입장 코드</label><input type="text" id="joinCode" name="code" class="code-input" placeholder="예: ABCDEF" maxlength="10" autocomplete="off"></div><button class="btn primary" type="submit">확인하기</button></form></div>${list}`;
}

export function joinConfirmModal(room, code) {
  openModal(`<div class="modal-head"><h3>이 수업방이 맞나요?</h3></div><div class="modal-body">${room.already
    ? '<p>이미 들어가 있는 수업방이에요.</p>'
    : '<p class="muted">이 코드는 아래 수업방의 코드예요. 선생님이 알려 준 수업방이 맞는지 확인해 주세요.</p>'}
    <div class="join-preview"><span class="chip">${esc(room.school_year)}</span><b>${esc(room.name)}</b><span class="muted">담당: ${esc(room.teacher)} 선생님</span></div></div>
    <div class="modal-foot">${room.already ? '<button class="btn primary" data-act="closeModal">확인</button>'
    : `<button class="btn" data-act="closeModal">아니요, 코드를 다시 볼게요</button><button class="btn primary" data-act="joinYes" data-code="${esc(code)}">네, 이 수업방에 들어갈게요</button>`}</div>`, { mid: true });
}

export function leaveRoomModal(id) {
  const room = S.myRooms.find((r) => r.id === id), n = S.home.reviews.filter((r) => r.roomId === id).length;
  const others = activeRooms().filter((r) => r.id !== id);
  const move = !n ? '' : others.length
    ? `<div class="field mt"><label for="leaveTo">이 방에서 쓴 서평 ${n}편과 일지를 옮길 수업방</label><select id="leaveTo">${others.map((r) => `<option value="${esc(r.id)}">${esc(roomTitle(r))}</option>`).join('')}</select></div>`
    : `<p class="small sum-note mt">이 방에서 쓴 서평 ${n}편은 지워지지 않아요. 다음에 들어가는 수업방에서 이어 쓸 수 있어요.</p>`;
  openModal(`<div class="modal-head"><h3>수업방에서 나갈까요?</h3></div><div class="modal-body"><div class="join-preview"><span class="chip">${esc(room.school_year)}</span><b>${esc(room.name)}</b><span class="muted">담당: ${esc(room.teacher)} 선생님</span></div>
    <p class="muted small mt">나가면 이 방의 우리 반 일지와 친구들 서평이 보이지 않아요. 다시 들어가려면 입장 코드가 필요해요.</p>${move}</div>
    <div class="modal-foot"><button class="btn" data-act="closeModal">취소</button><button class="btn danger solid" data-act="leaveYes" data-id="${esc(id)}">나가기</button></div>`, { mid: true });
}

// 로그인 전 화면과 학생 화면
import { esc, loadingBox, openModal, shortTime } from '../ui.js';

export function guestView(S) {
  const outsider = S.outsider;
  return `<section class="hero"><h1>책나래</h1><p>학생들이 책을 읽고 사실·추론·비판·공감·창조의 다섯 단계로 생각을 기록하는 공간입니다.</p>${outsider
    ? `<p class="muted"><b>${esc(outsider)}</b> 계정으로는 들어올 수 없어요. 학교 구글 계정(@bmrschool.org)으로 다시 로그인해 주세요.</p><div class="btn-row"><button class="btn primary lg" data-act="logout">로그아웃하고 다른 계정으로</button></div>`
    : '<p class="muted">학교 구글 계정(@bmrschool.org)으로 로그인한 학생과 선생님만 쓸 수 있어요.</p><div class="btn-row"><button class="btn primary lg" data-act="login">학교 구글 계정으로 로그인</button></div>'}</section>`;
}

export const studentLabel = (p) => `(${esc(p.cohort)})기 ${esc(p.class_no)}반 ${esc(p.number)}번 ${esc(p.name)}`;

export function profileView(S) {
  const p = S.me.profile, first = !p;
  return `<div class="page-head"><div><h1>${first ? '처음 오셨네요! 내 정보를 등록해요' : '내 정보'}</h1><p>기수·반·번호·이름은 언제든 고칠 수 있어요.</p></div></div>
  <div class="card narrow"><form id="profileForm">
    <div class="field"><label for="pfCohort">기수<span class="req">*</span></label><div class="cohort-box">(<input type="text" id="pfCohort" name="cohort" inputmode="numeric" maxlength="3" data-digits value="${esc(p?.cohort)}" placeholder="숫자">)기</div><span class="muted small">숫자만 입력해요.</span></div>
    <div class="inline-fields"><div class="field grow"><label for="pfClass">반<span class="req">*</span></label><input type="text" id="pfClass" name="classNo" maxlength="20" value="${esc(p?.class_no)}" placeholder="예: 3"></div>
    <div class="field grow"><label for="pfNumber">번호<span class="req">*</span></label><input type="text" id="pfNumber" name="number" inputmode="numeric" maxlength="3" data-digits value="${esc(p?.number)}" placeholder="예: 7"></div></div>
    <div class="field mt"><label for="pfName">이름<span class="req">*</span></label><input type="text" id="pfName" name="name" maxlength="40" value="${esc(p?.name)}" placeholder="이름"></div>
    <p class="muted small mb">로그인 계정: ${esc(S.me.email)}</p>
    <div class="btn-row"><button class="btn primary" type="submit">저장하기</button>${first ? '' : '<button class="btn" type="button" data-act="nav" data-view="srooms">취소</button>'}</div>
  </form></div>`;
}

export function studentRoomsView(S) {
  const rooms = S.myRooms;
  const card = (r) => {
    const fresh = S.justJoined === r.id;
    return `<div class="room-card${r.archived ? ' archived' : ''}${fresh ? ' fresh' : ''}"><div class="btn-row"><span class="chip">${esc(r.school_year)}</span>${fresh ? '<span class="chip new">방금 들어감</span>' : ''}${r.archived ? '<span class="chip">보관됨</span>' : ''}</div><h3>${esc(r.name)}</h3><p class="muted small">담당: ${esc(r.teacher)} 선생님 · 들어온 날 ${esc(shortTime(r.joined_at))}</p></div>`;
  };
  const list = !rooms ? loadingBox() : rooms.length
    ? `<h2 class="section-title">지금 들어가 있는 수업방 ${rooms.length}곳</h2><p class="muted small mb">우리 반 수업방이 아니면 선생님께 명단에서 빼 달라고 말씀드린 뒤, 맞는 코드로 다시 들어가세요.</p><div class="room-grid">${rooms.map(card).join('')}</div>`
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

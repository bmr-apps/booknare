// 교사·관리자 화면
import { esc, loadingBox, openModal, shortTime } from '../ui.js';

const GIFT_SOON = '짝에게 보내기 기능은 다음 단계에서 열려요. 지금은 설정만 저장돼요.';

export function roomsView(S) {
  const f = S.roomFilter;
  const head = `<div class="page-head"><div><h1>수업방 관리</h1><p>학년도마다 수업방을 만들고 입장 코드를 학생에게 알려 주세요. 다른 선생님의 수업방은 보기만 할 수 있어요.</p></div></div>
  <div class="card mb"><form id="roomForm" class="inline-fields"><div class="field grow-2"><label for="rmName">수업방 이름</label><input type="text" id="rmName" name="name" maxlength="100" placeholder="예: 2학년 3반 국어"></div>
  <div class="field year-field"><label for="rmYear">학년도</label><input type="text" id="rmYear" name="year" inputmode="numeric" maxlength="4" data-digits value="${new Date().getFullYear()}"></div><button class="btn primary" type="submit">수업방 만들기</button></form></div>`;
  if (!S.rooms) return head + loadingBox();
  const years = [...new Set(S.rooms.map((r) => String(r.school_year)))];
  const filters = `<div class="filters"><select id="roomYear" aria-label="학년도"><option value="all">모든 학년도</option>${years.map((y) => `<option value="${esc(y)}"${f.year === y ? ' selected' : ''}>${esc(y)}학년도</option>`).join('')}</select>
  <label class="check"><input type="checkbox" id="roomMine"${f.mine ? ' checked' : ''}> 내 수업방만</label><label class="check"><input type="checkbox" id="roomArch"${f.archived ? ' checked' : ''}> 보관한 방도 보기</label></div>`;
  const list = S.rooms.filter((r) => (f.year === 'all' || String(r.school_year) === f.year) && (f.archived || !r.archived) && (!f.mine || r.teacher_id === S.me.id));
  const card = (r) => {
    const id = `data-id="${esc(r.id)}"`;
    return `<div class="room-card${r.archived ? ' archived' : ''}"><div class="btn-row"><span class="chip">${esc(r.school_year)}학년도</span>${r.archived ? '<span class="chip">보관됨</span>' : ''}${r.canEdit ? '' : '<span class="chip">보기만</span>'}</div>
    <h3>${esc(r.name)}</h3><p class="muted small">담당: ${esc(r.teacher)} · 학생 ${r.memberCount}명</p>
    <div class="code"><span>${esc(r.code)}</span><button class="btn ghost sm" data-act="copyCode" data-code="${esc(r.code)}">복사</button></div>
    ${r.canEdit ? `<label class="check" title="${GIFT_SOON}"><input type="checkbox" class="room-gift" ${id}${r.gift_enabled ? ' checked' : ''}${S.giftAllowed ? '' : ' disabled'}> 짝에게 보내기 ${S.giftAllowed ? '<span class="muted">(다음 단계에서 열려요)</span>' : '<span class="muted">(관리자가 학교 전체에서 껐어요)</span>'}</label>` : ''}
    <div class="btn-row"><button class="btn sm" data-act="openRoster" ${id}>명단${r.canEdit ? ' 관리' : ' 보기'}</button>${r.canEdit ? `<button class="btn sm ghost" data-act="editRoom" ${id}>수정</button><button class="btn sm ghost" data-act="newCode" ${id}>새 코드</button><button class="btn sm ghost" data-act="archiveRoom" ${id}>${r.archived ? '복원' : '보관'}</button>` : ''}</div></div>`;
  };
  const empty = S.rooms.length
    ? '<div class="empty"><h3>조건에 맞는 수업방이 없어요</h3><p>위의 학년도와 보기 조건을 바꿔 보세요.</p></div>'
    : '<div class="empty"><h3>수업방이 없어요</h3><p>위에서 첫 수업방을 만들어 보세요.</p></div>';
  return head + filters + (list.length ? `<div class="room-grid">${list.map(card).join('')}</div>` : empty);
}

export function editRoomModal(r) {
  openModal(`<div class="modal-head"><h3>수업방 수정</h3></div><form id="editRoomForm" data-id="${esc(r.id)}"><div class="modal-body"><div class="field"><label for="erName">수업방 이름</label><input type="text" id="erName" name="name" maxlength="100" value="${esc(r.name)}"></div><div class="field"><label for="erYear">학년도</label><input type="text" id="erYear" name="year" inputmode="numeric" maxlength="4" data-digits value="${esc(r.school_year)}"></div></div>
  <div class="modal-foot"><button class="btn" type="button" data-act="closeModal">취소</button><button class="btn primary" type="submit">저장</button></div></form>`);
}

export function rosterView(S) {
  const room = S.rooms?.find((r) => r.id === S.rosterId);
  if (!room || !S.roster) return loadingBox('명단을 불러오는 중…');
  const row = (s) => `<tr><td>${esc(s.cohort)}</td><td>${esc(s.class_no)}</td><td>${esc(s.number)}</td><td><b>${esc(s.name)}</b></td><td class="muted small">${esc(s.email)}</td><td class="muted small">${esc(shortTime(s.joined_at))}</td>${room.canEdit ? `<td><button class="btn sm danger" data-act="removeMember" data-id="${esc(s.person_id)}">빼기</button></td>` : ''}</tr>`;
  return `<div class="page-head"><div><button class="btn ghost sm back" data-act="nav" data-view="rooms">← 수업방 관리</button><h1>${esc(room.name)} <span class="muted sub-year">${esc(room.school_year)}학년도</span></h1>
  <p>담당 ${esc(room.teacher)} · 학생 ${S.roster.length}명 · 입장 코드 <b class="code-text">${esc(room.code)}</b></p></div></div>${S.roster.length
    ? `${room.canEdit ? '<p class="muted small mb">잘못 들어온 학생은 ‘빼기’를 누르고, 맞는 수업방의 코드를 알려 주세요.</p>' : ''}<div class="table-wrap"><table class="table"><thead><tr><th>기수</th><th>반</th><th>번호</th><th>이름</th><th>계정</th><th>들어온 날</th>${room.canEdit ? '<th>명단 조정</th>' : ''}</tr></thead><tbody>${S.roster.map(row).join('')}</tbody></table></div>`
    : `<div class="empty"><h3>아직 들어온 학생이 없어요</h3><p>학생에게 입장 코드 <b>${esc(room.code)}</b>를 알려 주세요.</p></div>`}`;
}

export function teachersView(S) {
  const head = `<div class="page-head"><div><h1>교사 관리</h1><p>초대한 교사는 모든 학생의 자료를 볼 수 있고, 자기 수업방을 만들 수 있어요.</p></div></div>
  <div class="card mb"><form id="teacherForm" class="inline-fields"><div class="field grow-2"><label for="tcEmail">학교 계정 이메일</label><input type="email" id="tcEmail" name="email" placeholder="teacher@bmrschool.org"></div>
  <div class="field grow"><label for="tcName">이름</label><input type="text" id="tcName" name="name" maxlength="40" placeholder="예: 김민지"></div><button class="btn primary" type="submit">초대하기</button></form>
  <p class="small muted mt">초대 메일은 보내지 않아요. 앱 주소를 복사해 직접 알려 주세요. <button class="btn sm" data-act="copyUrl">앱 주소 복사</button></p></div>`;
  if (!S.teachers) return head + loadingBox();
  const gift = `<div class="card mb switch-row"><div><h3>짝에게 보내기 (학교 전체)</h3><p class="muted small">끄면 모든 수업방에서 멈춰요. ${GIFT_SOON}</p></div><label class="check"><input type="checkbox" id="giftAllowed"${S.giftAllowed ? ' checked' : ''}> 허용하기</label></div>`;
  const row = (t) => `<tr><td><b>${esc(t.name)}</b></td><td>${esc(t.email)}</td><td class="muted small">${esc(shortTime(t.invited_at))}</td><td><span class="chip${t.active ? ' done-chip' : ''}">${t.active ? '사용 중' : '중지'}</span></td><td><button class="btn sm${t.active ? ' danger' : ''}" data-act="toggleTeacher" data-id="${esc(t.person_id)}">${t.active ? '사용 중지' : '다시 사용'}</button></td></tr>`;
  return head + gift + (S.teachers.length
    ? `<div class="table-wrap"><table class="table"><thead><tr><th>이름</th><th>이메일</th><th>초대일</th><th>상태</th><th></th></tr></thead><tbody>${S.teachers.map(row).join('')}</tbody></table></div>`
    : '<div class="empty"><h3>초대한 교사가 없어요</h3></div>');
}

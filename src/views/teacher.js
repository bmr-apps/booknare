// 교사·관리자 화면
import { roomTitle } from '../labels.js';
import { S } from '../state.js';
import { $, esc, loadingBox, openModal, shortTime } from '../ui.js';

const TEAM_NOS = Array.from({ length: 10 }, (_, i) => i + 1); // DB 도 1~10 만 받음

export function roomsView() {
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
    ${r.canEdit && S.me.stage3 ? `<label class="check" title="같은 수업방 친구끼리 서평 기록을 보내고 빈칸에 가져올 수 있어요"><input type="checkbox" class="room-gift" ${id}${r.gift_enabled ? ' checked' : ''}${S.giftAllowed ? '' : ' disabled'}> 짝에게 보내기 ${S.giftAllowed ? '<span class="muted">(짝 활동을 할 때 켜요)</span>' : '<span class="muted">(관리자가 학교 전체에서 껐어요)</span>'}</label>` : ''}
    <div class="btn-row"><button class="btn sm" data-act="openRoster" ${id}>명단${r.canEdit ? ' 관리' : ' 보기'}</button><button class="btn sm" data-act="dashRoom" ${id}>현황판</button><button class="btn sm" data-act="openFeed" ${id}>일지 보기</button>${S.me.stage3 ? `<button class="btn sm" data-act="openTG" ${id}>토의방</button>` : ''}${r.canEdit ? `<button class="btn sm" data-act="amOpen" ${id}>일지 회차</button>` : ''}${r.canEdit ? `<button class="btn sm ghost" data-act="editRoom" ${id}>수정</button><button class="btn sm ghost" data-act="newCode" ${id}>새 코드</button><button class="btn sm ghost" data-act="archiveRoom" ${id}>${r.archived ? '복원' : '보관'}</button>` : ''}</div></div>`;
  };
  const empty = S.rooms.length
    ? '<div class="empty"><h3>조건에 맞는 수업방이 없어요</h3><p>위의 학년도와 보기 조건을 바꿔 보세요.</p></div>'
    : '<div class="empty"><h3>수업방이 없어요</h3><p>위에서 첫 수업방을 만들어 보세요.</p></div>';
  return head + filters + (list.length ? `<div class="room-grid">${list.map(card).join('')}</div>` : empty);
}

const bulkText = (n) => (n ? `${n}명 고름` : '학생을 고르면 한꺼번에 옮길 수 있어요');
/** 고른 학생 수에 맞춰 옮기기 띠를 고침 (명단 전체를 다시 그리지 않음) */
export function bulkSync() {
  const n = Object.keys(S.rsel).length, total = document.querySelectorAll('.rs-ck').length;
  $('#bulkBar').classList.toggle('on', n > 0);
  $('#bulkBar button').disabled = !n;
  $('#bulkCount').textContent = bulkText(n);
  $('#rsAll').checked = n > 0 && n === total;
  $('#rsAll').indeterminate = n > 0 && n < total;
}

export function demoModal() {
  const rooms = S.rooms.filter((r) => r.teacher_id === S.me.id && !r.archived && !r.name.startsWith('[시범] '));
  openModal(`<div class="modal-head"><h3>교사 시범</h3></div><div class="modal-body"><p>학생 자격으로 서평과 일지를 직접 써 볼 수 있어요. 학생 정보 등록과 수업방 입장은 자동으로 돼요.</p>
  <div class="demo-pick"><label><span><input type="radio" name="demoWhere" value="" checked><b>시범용 수업방</b></span><span class="small muted">나만의 시범방에서 연습해요. 학생들에게는 보이지 않아요. 처음 누르면 자동으로 만들어져요.</span></label>
  <label><span><input type="radio" name="demoWhere" value="real"${rooms.length ? '' : ' disabled'}><b>실제 수업방</b></span><span class="small muted">학생들과 같은 방에 들어가 시범을 보여요. 일지와 공개한 서평이 학생에게 보이고, 현황판 통계에서는 빠져요.</span>${rooms.length
    ? `<select id="demoRoom" aria-label="시범을 보일 수업방">${rooms.map((r) => `<option value="${esc(r.id)}">${esc(roomTitle(r))}</option>`).join('')}</select>` : '<span class="small muted">담당 수업방이 없어요.</span>'}</label></div></div>
  <div class="modal-foot"><button class="btn" data-act="closeModal">취소</button><button class="btn primary" data-act="startDemo">시범 시작</button></div>`, { mid: true });
}

export function editRoomModal(r) {
  openModal(`<div class="modal-head"><h3>수업방 수정</h3></div><form id="editRoomForm" data-id="${esc(r.id)}"><div class="modal-body"><div class="field"><label for="erName">수업방 이름</label><input type="text" id="erName" name="name" maxlength="100" value="${esc(r.name)}"></div><div class="field"><label for="erYear">학년도</label><input type="text" id="erYear" name="year" inputmode="numeric" maxlength="4" data-digits value="${esc(r.school_year)}"></div></div>
  <div class="modal-foot"><button class="btn" type="button" data-act="closeModal">취소</button><button class="btn primary" type="submit">저장</button></div></form>`);
}

export function rosterView() {
  const room = S.rooms?.find((r) => r.id === S.rosterId);
  if (!room || !S.roster) return loadingBox('명단을 불러오는 중…');
  const targets = S.rooms.filter((r) => r.id !== room.id && !r.archived), n = Object.keys(S.rsel).length;
  const bulk = `<div class="bulk-bar${n ? ' on' : ''}" id="bulkBar"><b id="bulkCount">${bulkText(n)}</b><select id="bulkTo" aria-label="옮길 수업방"><option value="">옮길 수업방 고르기…</option>${targets.map((r) => `<option value="${esc(r.id)}">${esc(roomTitle(r))} (${esc(r.teacher)})</option>`).join('')}</select>
  <label class="check small"><input type="checkbox" id="bulkWork" checked> 이 방에서 쓴 서평·일지도 함께 옮기기</label><button class="btn primary sm" data-act="bulkMove"${n ? '' : ' disabled'}>고른 학생 옮기기</button></div>`;
  // 모둠: 담당 교사는 번호를 고르고, 다른 교사는 보기만
  const teamOf = (s) => S.rosterTeams.find((g) => g.members.some((m) => m.id === s.person_id))?.no ?? '', canTeam = room.canEdit && !room.archived;
  const team = (s) => (canTeam ? `<select class="g-no" data-id="${esc(s.person_id)}" data-was="${teamOf(s)}" aria-label="${esc(s.name)} 모둠"><option value="">-</option>${TEAM_NOS.map((n) => `<option value="${n}"${teamOf(s) === n ? ' selected' : ''}>${n}모둠</option>`).join('')}</select>` : teamOf(s) ? `${teamOf(s)}모둠` : '-');
  const stage3 = S.me.stage3, teamBar = canTeam && stage3 ? '<div class="btn-row mb"><button class="btn primary sm" data-act="saveTeams">모둠 저장</button><span class="muted small u-fx-1 u-mw-200">모둠 칸에서 번호를 고른 뒤 저장하세요. 한 모둠은 6명까지예요. 학생 화면의 ‘모둠 토의’에 바로 보여요.</span></div>' : '';
  const row = (s) => `<tr>${room.canEdit ? `<td><input type="checkbox" class="rs-ck" data-id="${esc(s.person_id)}"${S.rsel[s.person_id] ? ' checked' : ''} aria-label="${esc(s.name)} 고르기"></td>` : ''}${stage3 ? `<td>${team(s)}</td>` : ''}<td>${esc(s.cohort)}</td><td>${esc(s.class_no)}</td><td>${esc(s.number)}</td><td><b>${esc(s.name)}</b></td><td class="muted small">${esc(s.email)}</td><td class="muted small">${esc(shortTime(s.joined_at))}</td>${room.canEdit ? `<td><div class="btn-row">${s.class_no === '시범' ? '' : `<button class="btn sm" data-act="openGuardians" data-id="${esc(s.person_id)}">학부모</button>`}<button class="btn sm danger" data-act="removeMember" data-id="${esc(s.person_id)}">빼기</button></div></td>` : ''}</tr>`;
  return `<div class="page-head"><div><button class="btn ghost sm back" data-act="nav" data-view="rooms">← 수업방 관리</button><h1>${esc(room.name)} <span class="muted sub-year">${esc(room.school_year)}학년도</span></h1>
  <p>담당 ${esc(room.teacher)} · 학생 ${S.roster.length}명 · 입장 코드 <b class="code-text">${esc(room.code)}</b></p></div>${stage3 ? `<div class="btn-row"><button class="btn" data-act="openTG" data-id="${esc(room.id)}">모둠 토의 보기</button></div>` : ''}</div>${S.roster.length
    ? `${teamBar}${room.canEdit ? `<p class="muted small mb">잘못 들어온 학생은 왼쪽 칸에서 골라 옮기세요. 해가 바뀌어 옮길 때 ‘함께 옮기기’를 끄면 지난 기록이 이 방에 남아요.</p>${bulk}` : ''}<div class="table-wrap"><table class="table"><thead><tr>${room.canEdit ? '<th><input type="checkbox" id="rsAll" aria-label="모두 고르기"></th>' : ''}${stage3 ? '<th>모둠</th>' : ''}<th>기수</th><th>반</th><th>번호</th><th>이름</th><th>계정</th><th>들어온 날</th>${room.canEdit ? '<th>명단 조정</th>' : ''}</tr></thead><tbody>${S.roster.map(row).join('')}</tbody></table></div>`
    : `<div class="empty"><h3>아직 들어온 학생이 없어요</h3><p>학생에게 입장 코드 <b>${esc(room.code)}</b>를 알려 주세요.</p></div>`}`;
}

export function teachersView() {
  const head = `<div class="page-head"><div><h1>교사 관리</h1><p>초대한 교사는 모든 학생의 자료를 볼 수 있고, 자기 수업방을 만들 수 있어요.</p></div></div>
  <div class="card mb"><form id="teacherForm" class="inline-fields"><div class="field grow-2"><label for="tcEmail">학교 계정 이메일</label><input type="email" id="tcEmail" name="email" placeholder="teacher@bmrschool.org"></div>
  <div class="field grow"><label for="tcName">이름</label><input type="text" id="tcName" name="name" maxlength="40" placeholder="예: 김민지"></div><button class="btn primary" type="submit">초대하기</button></form>
  <p class="small muted mt">초대 메일은 보내지 않아요. 앱 주소를 복사해 직접 알려 주세요. <button class="btn sm" data-act="copyUrl">앱 주소 복사</button></p></div>`;
  if (!S.teachers) return head + loadingBox();
  const gift = `<div class="card mb switch-row"><div><h3>짝에게 보내기 (학교 전체)</h3><p class="muted small">같이 활동한 친구에게 서평 기록을 보내고, 받은 학생은 빈칸에만 가져와요. 담당 교사가 수업방마다 켜야 쓸 수 있고, 여기서 끄면 모든 수업방에서 멈춰요.</p></div><label class="check"><input type="checkbox" id="giftAllowed"${S.giftAllowed ? ' checked' : ''}> 허용하기</label></div>`;
  const row = (t) => `<tr><td><b>${esc(t.name)}</b></td><td>${esc(t.email)}</td><td class="muted small">${esc(shortTime(t.invited_at))}</td><td><span class="chip${t.active ? ' done-chip' : ''}">${t.active ? '사용 중' : '중지'}</span></td><td><button class="btn sm${t.active ? ' danger' : ''}" data-act="toggleTeacher" data-id="${esc(t.person_id)}">${t.active ? '사용 중지' : '다시 사용'}</button></td></tr>`;
  const legacy = '<div class="card mb switch-row"><div><h3>옛 자료 옮기기</h3><p class="muted small">옛 책나래(구글 시트)의 학생 글을 새 앱으로 옮기고, 모둠 토의·꼬리 질문·짝에게 보내기를 공개해요.</p></div><button class="btn" data-act="nav" data-view="legacy">열기</button></div>';
  return head + gift + legacy + (S.teachers.length
    ? `<div class="table-wrap"><table class="table"><thead><tr><th>이름</th><th>이메일</th><th>초대일</th><th>상태</th><th></th></tr></thead><tbody>${S.teachers.map(row).join('')}</tbody></table></div>`
    : '<div class="empty"><h3>초대한 교사가 없어요</h3></div>');
}

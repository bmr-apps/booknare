// 책나래 시작점: 로그인 상태 → 역할 확인 → 화면 전환과 단추 연결
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './style.css';
import { loginWithGoogle, logout, onUserChange } from './auth.js';
import * as api from './api.js';
import { $, LOGO, closeModal, confirmBox, copyText, errMsg, esc, fail, toast } from './ui.js';
import { guestView, joinConfirmModal, profileView, studentLabel, studentRoomsView } from './views/student.js';
import { editRoomModal, roomsView, rosterView, teachersView } from './views/teacher.js';

const APP_URL = new URL(import.meta.env.BASE_URL, location.origin).href;
const fresh = () => ({ me: null, outsider: '', view: '', myRooms: null, justJoined: null, rooms: null, giftAllowed: true, rosterId: null, roster: null, teachers: null, roomFilter: { year: 'all', mine: false, archived: false } });
let S = fresh();

/* ───────── 그리기 ───────── */
const VIEWS = { guest: guestView, profile: profileView, srooms: studentRoomsView, rooms: roomsView, roster: rosterView, teachers: teachersView };
const NAV = {
  student: [['srooms', '수업방'], ['profile', '내 정보']],
  teacher: [['rooms', '수업방 관리']],
  admin: [['rooms', '수업방 관리'], ['teachers', '교사 관리']],
};
const ROLE_NAME = { admin: '관리자', teacher: '교사', student: '학생' };

function topbar() {
  const me = S.me, cur = S.view === 'roster' ? 'rooms' : S.view;
  const nav = me ? NAV[me.role].filter(([v]) => me.role !== 'student' || me.profile || v === 'profile') : [];
  const label = !me ? '' : me.role === 'student' ? (me.profile ? studentLabel(me.profile) : '') : esc(me.role === 'admin' ? me.email : me.name);
  return `<header class="topbar"><div class="topbar-inner"><a class="brand" href="./"><span class="brand-mark">${LOGO}</span>책나래</a>
  <nav class="nav">${nav.map(([v, t]) => `<button data-act="nav" data-view="${v}" class="${cur === v ? 'on' : ''}">${t}</button>`).join('')}</nav>
  <div class="who">${me ? `<span class="role ${me.role}">${ROLE_NAME[me.role]}</span><span>${label}</span><button class="btn sm" data-act="logout">로그아웃</button>` : ''}</div></div></header>`;
}
function render() { $('#app').innerHTML = `${topbar()}<main>${VIEWS[S.view](S)}</main>`; }

/** 화면을 바꾸고 자료를 새로 불러옴 */
function go(view, { rosterId = null } = {}) {
  S.view = view;
  if (view === 'roster') { S.rosterId = rosterId; S.roster = null; }
  render();
  window.scrollTo(0, 0);
  reload().catch(fail);
}

const LOADERS = {
  srooms: async (s) => ({ myRooms: await api.myRooms(s.me) }),
  rooms: async (s) => { const [rooms, giftAllowed] = await Promise.all([api.listRooms(s.me), api.giftAllowed()]); return { rooms, giftAllowed }; },
  roster: async (s) => { const [rooms, roster] = await Promise.all([api.listRooms(s.me), api.roster(s.rosterId)]); return { rooms, roster }; },
  teachers: async () => { const [teachers, giftAllowed] = await Promise.all([api.listTeachers(), api.giftAllowed()]); return { teachers, giftAllowed }; },
};
let loadNo = 0;
async function reload() {
  const no = ++loadNo, s = S, load = LOADERS[s.view];
  if (!load) return;
  const data = await load(s);
  if (no !== loadNo || s !== S) return; // 그사이 화면이나 사람이 바뀌었으면 늦게 온 응답은 버림
  Object.assign(S, data);
  render();
}

/* ───────── 시작 ───────── */
let userId; // undefined: 아직 모름, null: 로그인 안 함
async function start(user) {
  S = fresh();
  const s = S;
  closeModal();
  if (!user) return go('guest');
  $('#app').innerHTML = '<div class="boot"><div class="spinner"></div><p>책나래를 여는 중…</p></div>';
  try {
    const me = await api.loadMe(user.email);
    if (s !== S) return;
    S.me = me;
    if (!me) { S.outsider = user.email || '지금'; return go('guest'); }
    go(me.role !== 'student' ? 'rooms' : me.profile ? 'srooms' : 'profile');
  } catch (e) {
    if (s === S) $('#app').innerHTML = `<div class="boot"><p>앱을 열지 못했어요.</p><p class="small center-msg">${esc(errMsg(e))}</p><div class="btn-row"><button class="btn" data-act="restart">다시 시도</button><button class="btn ghost" data-act="logout">로그아웃</button></div></div>`;
  }
}
// 창을 오갈 때도 불리므로 사람이 바뀌었을 때만 다시 시작. (이 안에서 바로 supabase 를 부르면 멈출 수 있어 setTimeout 으로 미룸)
let user = null;
if (/[?#&]error_description=/.test(location.href)) setTimeout(() => toast('로그인하지 못했어요. 다시 시도해 주세요.', true), 0);
onUserChange((u) => {
  user = u;
  if ((u?.id ?? null) === userId) return;
  userId = u?.id ?? null;
  setTimeout(() => start(u), 0);
});

/* ───────── 단추 ───────── */
const roomOf = (el) => S.rooms.find((r) => r.id === el.dataset.id);
const ACT = {
  nav: (el) => go(el.dataset.view),
  restart: () => start(user),
  login: async () => { const { error } = await loginWithGoogle(); if (error) throw error; },
  logout: async () => { const { error } = await logout(); if (error) throw error; },
  overlayClose: (el, ev) => { if (ev.target === el) closeModal(); },
  closeModal: () => closeModal(),

  joinYes: async (el) => {
    const id = await api.joinRoom(el.dataset.code);
    closeModal();
    S.justJoined = id;
    await reload();
    toast('수업방에 들어갔어요!');
  },

  copyCode: async (el) => { const c = el.dataset.code; toast((await copyText(c)) ? '입장 코드를 복사했어요.' : '코드: ' + c); },
  copyUrl: async () => toast((await copyText(APP_URL)) ? '앱 주소를 복사했어요.' : APP_URL),
  openRoster: (el) => go('roster', { rosterId: el.dataset.id }),
  editRoom: (el) => editRoomModal(roomOf(el)),
  newCode: async (el) => {
    if (!(await confirmBox('입장 코드를 새로 만들까요? 예전 코드로는 더 이상 들어올 수 없어요. (이미 들어온 학생은 그대로예요)', '새 코드 만들기'))) return;
    await api.renewCode(el.dataset.id);
    await reload();
    toast('새 입장 코드를 만들었어요.');
  },
  archiveRoom: async (el) => {
    const r = roomOf(el);
    if (!(await confirmBox(r.archived ? '이 수업방을 복원할까요?' : '이 수업방을 보관할까요? 보관한 방에는 새 학생이 들어올 수 없어요. 명단은 그대로 남아요.', r.archived ? '복원' : '보관'))) return;
    await api.archiveRoom(r.id, !r.archived);
    await reload();
    toast(r.archived ? '복원했어요.' : '보관했어요. ‘보관한 방도 보기’를 켜면 볼 수 있어요.');
  },
  removeMember: async (el) => {
    const roomId = S.rosterId, name = S.roster.find((s) => s.person_id === el.dataset.id).name;
    if (!(await confirmBox(`<b>${esc(name)}</b> 학생을 수업방 명단에서 뺄까요?`, '빼기', true))) return;
    await api.removeMember(roomId, el.dataset.id);
    await reload();
    toast('명단에서 뺐어요.');
  },
  toggleTeacher: async (el) => {
    const t = S.teachers.find((x) => x.person_id === el.dataset.id);
    if (t.active && !(await confirmBox(`<b>${esc(t.name)}</b> 선생님의 사용을 중지할까요? 수업방과 학생 자료를 볼 수 없게 돼요.`, '사용 중지', true))) return;
    await api.setTeacherActive(t.person_id, !t.active);
    await reload();
  },
};
document.addEventListener('click', async (ev) => {
  const el = ev.target.closest('[data-act]');
  if (!el || !ACT[el.dataset.act]) return;
  const isButton = el.tagName === 'BUTTON';
  if (isButton) el.disabled = true; // 두 번 눌림 막기
  try { await ACT[el.dataset.act](el, ev); } catch (e) { fail(e); } finally { if (isButton) el.disabled = false; }
});
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && $('#modal-root').firstChild) closeModal(); });

/* ───────── 입력 ───────── */
document.addEventListener('input', (ev) => {
  const t = ev.target;
  if (t.matches('[data-digits]') && /\D/.test(t.value)) t.value = t.value.replace(/\D/g, '');
});
document.addEventListener('change', async (ev) => {
  const t = ev.target;
  if (t.id === 'roomYear') { S.roomFilter.year = t.value; render(); }
  if (t.id === 'roomMine') { S.roomFilter.mine = t.checked; render(); }
  if (t.id === 'roomArch') { S.roomFilter.archived = t.checked; render(); }
  if (t.id !== 'giftAllowed' && !t.classList.contains('room-gift')) return;
  const on = t.checked;
  t.disabled = true;
  try {
    if (t.id === 'giftAllowed') { await api.setGiftAllowed(on); S.giftAllowed = on; }
    else { await api.setRoomGift(t.dataset.id, on); roomOf(t).gift_enabled = on; }
    toast('설정을 저장했어요.');
  } catch (e) { t.checked = !on; fail(e); } finally { t.disabled = false; }
});

const FORMS = {
  profileForm: async (data) => {
    const first = !S.me.profile;
    S.me.profile = await api.saveProfile(S.me, data);
    toast(first ? '반가워요! 이제 수업방에 들어가 볼까요?' : '내 정보를 저장했어요.');
    go('srooms');
  },
  joinForm: async ({ code }) => joinConfirmModal(await api.previewRoom(code), code),
  roomForm: async (data) => { await api.createRoom(data); await reload(); toast('수업방을 만들었어요. 입장 코드를 학생에게 알려 주세요.'); },
  editRoomForm: async (data, f) => { await api.editRoom(f.dataset.id, data.name, data.year); closeModal(); await reload(); toast('수정했어요.'); },
  teacherForm: async (data) => { await api.inviteTeacher(data); await reload(); toast('초대했어요. 앱 주소를 알려 주세요.'); },
};
document.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const f = ev.target, btn = f.querySelector('[type=submit]');
  btn.disabled = true;
  try { await FORMS[f.id](Object.fromEntries(new FormData(f)), f); } catch (e) { fail(e); } finally { btn.disabled = false; }
});

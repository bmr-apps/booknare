// 책나래 시작점: 로그인 상태 → 역할 확인 → 화면 전환과 단추 연결
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './style.css';
import { loginWithGoogle, logout, onUserChange } from './auth.js';
import * as api from './api.js';
import { assignById, roomTitle, studentLabel } from './labels.js';
import { go, reload, render, setup } from './nav.js';
import { myqAnswered, setRv, trimS } from './progress.js';
import { actions as advice, advHas, advSel, ADV_STAGES, editorFloat } from './review/advice.js';
import { bkSync, flush, hasUnsaved, leaveEditor, markRaw } from './review/autosave.js';
import { actions as editor, editorView, homeView, startEditor } from './review/editor.js';
import { actions as docs } from './review/export.js';
import { actions as gifts, giftAll, giftCount, giftFind } from './review/gifts.js';
import { actions as tails } from './review/tails.js';
import { actions as journal, jFlush, jMark, jq, journalCurrent } from './review/journal.js';
import { actions as literature, cmClose, cmMap, copiedFromCard, openCmProfile, setX } from './review/literature.js';
import { actions as questions, myqById, myqSave } from './review/questions.js';
import { S, resetState } from './state.js';
import { session } from './store.js';
import { $, LOGO, autosize, autosizeAll, closeModal, confirmBox, copyText, errMsg, esc, fail, loadingBox, setHtml, toast } from './ui.js';
import { actions as dashboard, dashView, studentOverviewView } from './views/dashboard.js';
import { actions as feed, feedView } from './views/feed.js';
import { actions as groups, forms as groupForms, groupsView, teacherGroupsView } from './views/groups.js';
import { actions as discuss, loadSession, sessionView, startPoll, unsavedSession } from './views/session.js';
import { actions as guardian, codeView, finalsView, forms as guardianForms, loadFinals } from './views/guardian.js';
import { actions as peers, pubsView } from './views/peers.js';
import { actions as prompts, promptsView } from './views/prompts.js';
import { activeRooms, guestView, joinConfirmModal, leaveRoomModal, profileView, studentRoomsView } from './views/student.js';
import { bulkSync, demoModal, editRoomModal, roomsView, rosterView, teachersView } from './views/teacher.js';

const APP_URL = new URL(import.meta.env.BASE_URL, location.origin).href;

/* ───────── 그리기 ───────── */
const VIEWS = {
  guest: guestView, profile: profileView, srooms: studentRoomsView, home: homeView, editor: editorView, feed: feedView, pubs: pubsView,
  dash: dashView, student: studentOverviewView, rooms: roomsView, roster: rosterView, prompts: promptsView, teachers: teachersView,
  groups: groupsView, tgroups: teacherGroupsView, session: sessionView,
  gcode: codeView, gfinals: finalsView,
  legacy: () => S.legacy?.view() ?? loadingBox(),
};
const NAV = {
  student: [['home', '내 서평'], ['feed', '우리 반 일지'], ['groups', '모둠 토의'], ['pubs', '친구들 서평'], ['srooms', '수업방'], ['profile', '내 정보']],
  teacher: [['dash', '현황판'], ['rooms', '수업방 관리'], ['prompts', '프롬프트·예시']],
  admin: [['dash', '현황판'], ['rooms', '수업방 관리'], ['prompts', '프롬프트·예시'], ['teachers', '교사 관리']],
  guardian: [['gfinals', '자녀의 서평'], ['gcode', '자녀 연결하기']],
};
const PARENT = { legacy: 'teachers', roster: 'rooms', editor: 'home', student: 'dash', tgroups: 'rooms' }; // 메뉴에 없는 화면은 어느 메뉴에 속하나
const ROLE_NAME = { admin: '관리자', teacher: '교사', student: '학생', guardian: '학부모' };

function topbar() {
  const me = S.me, staff = me?.role !== 'student', cur = S.view === 'feed' && staff ? 'rooms' : S.view === 'session' ? (staff ? 'rooms' : 'groups') : PARENT[S.view] ?? S.view;
  const nav = me ? NAV[me.role].filter(([v]) => (me.role === 'student' ? (me.profile || v === 'profile') && !(me.demo && v === 'profile') && (me.stage3 || v !== 'groups') : v !== 'gfinals' || S.children?.length)) : [];
  const label = !me ? '' : me.role === 'student' ? (me.profile ? studentLabel(me.profile) : '') : esc(me.role === 'teacher' ? me.name : me.email);
  const demo = me?.demo ? '<button class="btn sm primary" data-act="endDemo">시범 마치기</button>' : me?.role === 'teacher' || me?.role === 'admin' ? '<button class="btn sm" data-act="openDemo">교사 시범</button>' : '';
  return `<header class="topbar"><div class="topbar-inner"><a class="brand" href="./"><span class="brand-mark">${LOGO}</span>책나래</a>
  <nav class="nav">${nav.map(([v, t]) => `<button data-act="nav" data-view="${v}" class="${cur === v ? 'on' : ''}">${t}</button>`).join('')}</nav>
  <div class="who">${me ? `<span class="role ${me.role}">${me.demo ? '시범' : ROLE_NAME[me.role]}</span><span>${label}</span>${demo}<button class="btn sm" data-act="logout">로그아웃</button>` : ''}</div></div></header>`;
}

/* ───────── 화면별 준비와 자료 불러오기 ───────── */
const loadRooms = async () => { S.myRooms = await api.myRooms(S.me); return S.myRooms; };
setup({
  views: VIEWS,
  frame: (html) => `${topbar()}<main>${html}</main>${S.view === 'editor' ? editorFloat() : ''}`,
  drawn: () => {
    document.body.classList.toggle('with-drawer', S.view === 'editor' && S.drawer && S.tab !== 'final');
    autosizeAll();
  },
  leave: async () => { if (S.view === 'editor') { await leaveEditor(); S.review = null; S.drawer = false; } if (S.view === 'session') S.sessDraft = unsavedSession(); },
  /** 앞 화면의 자료가 잠깐 보이지 않게 먼저 비움 */
  enter: {
    editor: ({ id }) => { S.openId = id; S.review = null; },
    roster: ({ rosterId }) => { S.rosterId = rosterId; S.roster = null; S.rosterTeams = []; S.rsel = {}; },
    groups: () => { S.groups = null; },
    tgroups: ({ roomId }) => { S.tgRoom = roomId; S.tgroups = null; },
    session: ({ id, from }) => { S.sessId = id; S.sessFrom = from ?? ''; S.sess = null; startPoll(); },
    dash: ({ filter }) => { if (filter) { S.dashFilter = filter; S.dash = null; } },
    student: ({ id }) => { S.ovId = id; S.ov = null; S.ovTab = 'reviews'; },
    feed: ({ roomId }) => { S.feedRoom = roomId || (S.me.role === 'student' ? S.feedRoom : ''); S.feedAssign = 'all'; S.feed = null; },
    pubs: () => { S.pubs = null; },
  },
  loaders: {
    home: async () => { bkSync(); const [, reviews, list] = await Promise.all([loadRooms(), api.myReviews(), S.me.stage3 ? api.myGifts() : []]); return { home: { reviews, gifts: list } }; },
    srooms: async () => { const [, reviews] = await Promise.all([loadRooms(), api.myReviews()]); return { home: { reviews } }; },
    editor: async () => {
      if (S.review) return {};
      try { const r = await api.getMyReview(S.me, S.openId); return () => startEditor(r); } catch (e) { return () => { go('home'); fail(e); }; }
    },
    feed: async () => {
      if (S.me.role === 'student') { await loadRooms(); if (!S.myRooms.some((r) => r.id === S.feedRoom)) S.feedRoom = activeRooms().at(-1)?.id ?? ''; }
      return { feed: S.feedRoom ? await api.roomFeed(S.me, S.feedRoom) : null };
    },
    pubs: async () => ({ pubs: await api.pubList(S.me) }),
    dash: async () => { const [rooms, dash] = await Promise.all([api.listRooms(S.me), api.dashboard(S.dashFilter)]); return { rooms, dash }; },
    student: async () => ({ ov: await api.studentOverview(S.ovId) }),
    rooms: async () => { const [rooms, giftAllowed] = await Promise.all([api.listRooms(S.me), api.giftAllowed()]); return { rooms, giftAllowed }; },
    roster: async () => { const [rooms, roster, list] = await Promise.all([api.listRooms(S.me), api.roster(S.rosterId), S.me.stage3 ? api.teacherGroups(S.rosterId) : []]); return { rooms, roster, rosterTeams: list.filter((g) => g.kind === 'team') }; },
    groups: async () => { const [, list] = await Promise.all([loadRooms(), api.myGroups()]); return { groups: list }; },
    tgroups: async () => { const [rooms, roster, list] = await Promise.all([api.listRooms(S.me), api.roster(S.tgRoom), api.teacherGroups(S.tgRoom)]); return { rooms, tgroups: { roster, groups: list } }; },
    session: loadSession,
    prompts: async () => { const [rooms, settings] = await Promise.all([api.listRooms(S.me), api.listSettings()]); return { rooms, settings }; },
    teachers: async () => { const [teachers, giftAllowed] = await Promise.all([api.listTeachers(), api.giftAllowed()]); return { teachers, giftAllowed }; },
    // 관리자가 한 번 쓰는 화면이라 열 때만 받아 옴
    legacy: async () => { const [legacy, teachers, stage3Open] = await Promise.all([import('./views/legacy.js'), api.listTeachers(), api.stage3Open()]); return { legacy, teachers, stage3Open }; },
    gfinals: loadFinals,
    gcode: async () => ({ children: await api.myChildren() }),
  },
});

/* ───────── 시작 ───────── */
let userId; // undefined: 아직 모름, null: 로그인 안 함
let user = null;
async function start(u) {
  resetState();
  const mine = S.session;
  closeModal();
  if (!u) { go('guest'); return; }
  $('#app').innerHTML = '<div class="boot"><div class="spinner"></div><p>책나래를 여는 중…</p></div>';
  try {
    const me = await api.loadMe(u.email);
    if (mine !== S.session) return;
    // 학교 사람이 아니면 학부모 화면. 볼 수 있는 자료는 DB 가 연결된 자녀의 완성본으로만 제한함
    if (!me) { S.me = { role: 'guardian', email: u.email }; go('gfinals'); return; }
    // 교사 시범: 교사가 이 탭에서만 학생 화면을 씀
    S.me = me.role !== 'student' && me.profile && session.get('demo') === me.id ? { ...me, role: 'student', demo: true } : me;
    go(S.me.role !== 'student' ? 'dash' : S.me.profile ? 'home' : 'profile');
  } catch (e) {
    if (mine === S.session) $('#app').innerHTML = `<div class="boot"><p>앱을 열지 못했어요.</p><p class="small center-msg">${esc(errMsg(e))}</p><div class="btn-row"><button class="btn" data-act="restart">다시 시도</button><button class="btn ghost" data-act="logout">로그아웃</button></div></div>`;
  }
}
// 창을 오갈 때도 불리므로 사람이 바뀌었을 때만 다시 시작. (이 안에서 바로 supabase 를 부르면 멈출 수 있어 setTimeout 으로 미룸)
if (/[?#&]error_description=/.test(location.href)) setTimeout(() => toast('로그인하지 못했어요. 다시 시도해 주세요.', true), 0);
onUserChange((u) => {
  user = u;
  if ((u?.id ?? null) === userId) return;
  userId = u?.id ?? null;
  setTimeout(() => start(u), 0);
});

/* ───────── 단추 ───────── */
/** 바깥을 누르거나 Esc 로 닫기. 쓰던 글이 있으면 닫지 않음 */
function dismissModal() {
  if (S.cmModal) { cmClose(); return; }
  if ([...document.querySelectorAll('#modal-root textarea')].some((t) => t.value !== t.defaultValue)) { toast('쓰던 글이 있어요. 저장하거나 ‘닫기’를 눌러 주세요.', true); return; }
  closeModal();
}
const roomOf = (el) => S.rooms.find((r) => r.id === el.dataset.id);
const ACT = {
  ...editor, ...questions, ...literature, ...advice, ...docs, ...journal, ...dashboard, ...feed, ...peers, ...prompts, ...guardian, ...groups, ...discuss, ...tails, ...gifts,

  nav: (el) => go(el.dataset.view),
  restart: () => start(user),
  login: async () => { const { error } = await loginWithGoogle(); if (error) throw error; },
  logout: async () => {
    await leaveEditor();
    const { error } = await logout();
    if (error) throw error;
  },
  overlayClose: (el, ev) => { if (ev.target === el) dismissModal(); },
  closeModal: () => closeModal(),

  joinYes: async (el) => {
    const id = await api.joinRoom(el.dataset.code);
    closeModal();
    S.justJoined = id;
    await reload();
    toast('수업방에 들어갔어요!');
  },

  leaveRoom: (el) => leaveRoomModal(el.dataset.id),
  leaveYes: async (el) => {
    const to = $('#leaveTo')?.value ?? '', toName = S.myRooms.find((r) => r.id === to)?.name;
    const moved = await api.leaveRoom(el.dataset.id, to);
    closeModal();
    S.feedRoom = '';
    await reload();
    toast(moved && toName ? `수업방에서 나왔어요. 서평 ${moved}편을 ‘${toName}’(으)로 옮겼어요.` : '수업방에서 나왔어요.');
  },

  openDemo: async () => { S.rooms ??= await api.listRooms(S.me); demoModal(); },
  startDemo: async () => {
    const real = $('input[name=demoWhere]:checked').value === 'real';
    await api.startDemo(real ? $('#demoRoom').value : '');
    session.set('demo', S.me.id);
    await start(user);
  },
  endDemo: async () => {
    if (!(await confirmBox('교사 시범을 마치고 원래 화면으로 돌아갈까요?<br><span class="small muted">시범으로 쓴 기록은 그대로 남아 다음 시범 때 이어서 쓸 수 있어요.</span>', '돌아가기'))) return;
    await leaveEditor();
    session.remove('demo');
    await start(user);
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
    delete S.rsel[el.dataset.id];
    await reload();
    toast('명단에서 뺐어요.');
  },
  bulkMove: async () => {
    const ids = Object.keys(S.rsel), to = S.rooms.find((r) => r.id === $('#bulkTo').value), withWork = $('#bulkWork').checked;
    if (!to) { toast('옮길 수업방을 골라 주세요.', true); return; }
    const names = S.roster.filter((s) => S.rsel[s.person_id]).map((s) => esc(s.name)).join(', ');
    if (!(await confirmBox(`고른 학생 <b>${ids.length}명</b>을 ‘<b>${esc(roomTitle(to))}</b>’ 수업방으로 옮길까요?<br><span class="small muted">${names}</span><br><span class="small muted">${withWork ? '이 방에서 쓴 서평과 일지도 함께 옮겨요. (일지 회차 연결만 풀려요)' : '서평과 일지는 이 방에 그대로 남아요.'}</span>`, `${ids.length}명 옮기기`))) return;
    const res = await api.moveStudents(S.rosterId, to.id, ids, withWork);
    S.rsel = {};
    await reload();
    toast(`${res.moved}명을 ‘${to.name}’(으)로 옮겼어요.${res.works ? ` 서평 ${res.works}편도 함께 옮겼어요.` : ''}`);
  },
  legacyDo: (el) => S.legacy.actions[el.dataset.do](el),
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
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && $('#modal-root').firstChild) dismissModal(); });

/* ───────── 입력 ───────── */
document.addEventListener('input', (ev) => {
  const t = ev.target, d = t.dataset;
  if (t.matches('[data-digits]') && /\D/.test(t.value)) t.value = t.value.replace(/\D/g, '');
  if (t.matches('textarea[data-auto]')) autosize(t);
  if (S.review) editInput(t, d);
  if (t.id === 'giftFind') giftFind(t.value.trim());
  if (t.id === 'dashSearch') {
    S.search = t.value.trim();
    clearTimeout(S.searchTimer);
    S.searchTimer = setTimeout(() => { if (S.view !== 'dash') return; render(); const s = $('#dashSearch'); s.focus(); s.setSelectionRange(s.value.length, s.value.length); }, 250);
  }
});
/** 편집기에서 쓰는 칸: 서평(field), 문학 활동(x), 내가 만든 질문(mq), 일지(j·jq) */
function editInput(t, d) {
  if (d.field) { setRv(d.field, t.value); markRaw(d.field, t.value); }
  if (d.x) {
    setX(d.x, t.value);
    const [, i, key] = /^charmap\.chars\.(\d+)\.(want|heart|fear|act)$/.exec(d.x) ?? [], w = key && $(`#rw-${key}`);
    if (w) setHtml(w, copiedFromCard(cmMap().chars[i], key) ? '카드 문장을 그대로 옮긴 부분이 있어요. 소설 속 장면을 떠올리며 <b>내 말로</b> 바꾸어 써 보세요.' : '');
  }
  if (d.mq) {
    const [id, key] = d.mq.split('|'), q = myqById(id), card = t.closest('.myq-card');
    if (!q) return;
    q[key] = t.value;
    myqSave();
    if (key === 'answer') { $(`#mqc-${id}`).textContent = `${trimS(t.value).length}자`; card.classList.toggle('done', myqAnswered(q)); }
    if (key === 'draft') card.querySelectorAll('[data-act="myqCopy"], [data-act="myqDirect"]').forEach((b) => { b.disabled = trimS(t.value).length < 5; });
  }
  const j = (d.j || d.jq) && journalCurrent();
  if (!j) return;
  if (d.j) j[d.j] = t.value; else j.qAnswer = { ...j.qAnswer, [d.jq]: t.value };
  jMark(j.entryId);
  if (d.j === 'summary') {
    const c = $('#jSumCount'), n = trimS(t.value).length;
    c.textContent = `${n}자${n > 220 ? ' · 조금 더 줄여 볼까요?' : ''}`;
    c.classList.toggle('u-co-warn', n > 220);
  }
}
document.addEventListener('focusout', (ev) => {
  const d = ev.target.dataset ?? {};
  if (d.field || d.x || d.mq) flush();
  if (d.j || d.jq) jFlush();
});

/** 고르는 칸: id 또는 class → 할 일 */
const CHANGE = {
  roomYear: (t) => { S.roomFilter.year = t.value; render(); },
  roomMine: (t) => { S.roomFilter.mine = t.checked; render(); },
  roomArch: (t) => { S.roomFilter.archived = t.checked; render(); },
  giftAllowed: (t) => saveSwitch(t, async (on) => { await api.setGiftAllowed(on); S.giftAllowed = on; }),
  'room-gift': (t) => saveSwitch(t, async (on) => { await api.setRoomGift(t.dataset.id, on); roomOf(t).gift_enabled = on; }),
  'rs-ck': (t) => { if (t.checked) S.rsel[t.dataset.id] = true; else delete S.rsel[t.dataset.id]; bulkSync(); },
  rsAll: (t) => { S.rsel = {}; document.querySelectorAll('.rs-ck').forEach((c) => { c.checked = t.checked; if (t.checked) S.rsel[c.dataset.id] = true; }); bulkSync(); },
  dashFilter: (t) => { S.dashFilter = t.value; S.dash = null; render(); return reload(); },
  dashSort: (t) => { S.dashSort = t.value; render(); },
  dashWait: (t) => { S.dashWait = t.checked; render(); },
  feedRoom: (t) => { S.feedRoom = t.value; S.feedAssign = 'all'; S.feed = null; render(); return reload(); },
  feedAssign: (t) => { S.feedAssign = t.value; render(); },
  amKind: (t) => { $('#amText').value = jq(t.value).text; },
  legacyFile: (t) => S.legacy.pickFile(t.files[0]),
  'legacy-t': (t) => S.legacy.pickTeacher(t),
  giftAll: (t) => giftAll(t.checked),
  'gift-k': () => giftCount(),
  'gift-j': () => giftCount(),
  'adv-k': (t) => {
    advSel()[t.value] = t.checked;
    const none = !ADV_STAGES.some(([k]) => S.advSel[k] && advHas(k));
    document.querySelectorAll('.adv-copy').forEach((b) => { b.disabled = none; });
  },
};
async function saveSwitch(t, save) {
  const on = t.checked;
  t.disabled = true;
  try { await save(on); toast('설정을 저장했어요.'); } catch (e) { t.checked = !on; throw e; } finally { t.disabled = false; }
}
document.addEventListener('change', async (ev) => {
  const t = ev.target, fn = CHANGE[t.id] ?? CHANGE[[...t.classList].find((c) => CHANGE[c])];
  try { await fn?.(t); } catch (e) { fail(e); }
  if (!S.review) return;
  if (t.dataset.reopen && S.cmCur) openCmProfile(S.cmCur);
  const j = t.dataset.jassign && journalCurrent();
  if (j) {
    const a = assignById(S.review.assigns, t.value);
    Object.assign(j, { assignId: t.value, qKind: a?.qKind ?? '', qText: a?.qText ?? '' });
    jMark(j.entryId);
    render();
  }
});
// 저장되지 않은 글이 있으면 창을 닫기 전에 한 번 더 묻고, 그사이 이 기기에 보관해 둠
window.addEventListener('beforeunload', (ev) => { if (S.review && hasUnsaved()) { flush(); jFlush(); ev.preventDefault(); } if (unsavedSession()) ev.preventDefault(); });
// 휴대폰은 창을 닫을 때 위 알림이 없을 수 있어, 화면이 가려질 때 저장
document.addEventListener('visibilitychange', () => { if (document.hidden && S.review) { flush(); jFlush(); } });

const FORMS = {
  ...guardianForms, ...groupForms,
  profileForm: async (data) => {
    const first = !S.me.profile;
    S.me.profile = await api.saveProfile(S.me, data);
    toast(first ? '반가워요! 이제 수업방에 들어가 볼까요?' : '내 정보를 저장했어요.');
    go(first ? 'srooms' : 'home');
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

// 책나래 DB 읽기·쓰기. 권한은 모두 DB(RLS·함수)가 확인하고, 여기 검사는 안내 문구용입니다.
import { supabase } from './supabase.js';

const str = (v) => String(v ?? '').trim();
/** 결과에서 data 만 꺼냄. 오류면 던짐 */
async function run(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}
const rpc = (name, args) => run(supabase.rpc(name, args));
/** 고친 줄이 없으면(RLS 로 막히면) 오류 없이 빈 목록이 오므로 직접 확인 */
async function changed(query, msg) {
  if (!(await run(query)).length) throw new Error(msg);
}
const byText = (a, b) => String(a).localeCompare(String(b), 'ko', { numeric: true });

function checkYear(v) {
  if (!/^2\d{3}$/.test(str(v))) throw new Error('학년도는 네 자리 숫자로 입력하세요. 예: 2026');
  return Number(str(v));
}
function checkRoomName(v) {
  if (!str(v)) throw new Error('수업방 이름을 입력하세요.');
  return str(v);
}

/** 로그인한 사람의 역할. 학교 사람이 아니면 null */
export async function loadMe(email) {
  if (!(await rpc('ensure_me'))) return null;
  const id = await rpc('my_id');
  const [staff, profile] = await Promise.all([
    run(supabase.from('staff').select('name, role').eq('person_id', id).eq('active', true).maybeSingle()),
    run(supabase.from('profiles').select('cohort, class_no, number, name').eq('person_id', id).maybeSingle()),
  ]);
  return { id, email, role: staff?.role ?? 'student', name: staff?.name ?? '', profile };
}

export async function saveProfile(me, form) {
  const cohort = str(form.cohort), classNo = str(form.classNo), number = str(form.number), name = str(form.name);
  if (!/^\d{1,3}$/.test(cohort)) throw new Error('기수는 숫자만 입력하세요.');
  if (!classNo) throw new Error('반을 입력하세요.');
  if (!/^\d{1,3}$/.test(number)) throw new Error('번호는 숫자만 입력하세요.');
  if (!name) throw new Error('이름을 입력하세요.');
  const row = { cohort: Number(cohort), class_no: classNo, number: Number(number), name };
  // person_id 는 고칠 수 없는 칸이라 upsert 를 쓰지 않고 등록과 수정을 나눔
  if (me.profile) await changed(supabase.from('profiles').update(row).eq('person_id', me.id).select('person_id'), '내 정보를 저장하지 못했습니다.');
  else await run(supabase.from('profiles').insert({ person_id: me.id, ...row }));
  return row;
}

const staffNames = async () => new Map((await run(supabase.from('staff').select('person_id, name'))).map((s) => [s.person_id, s.name]));

/** 학생: 내가 들어간 수업방 (들어간 순서대로) */
export async function myRooms(me) {
  const [rows, names] = await Promise.all([
    run(supabase.from('members').select('joined_at, rooms(id, name, school_year, teacher_id, archived)').eq('person_id', me.id).order('joined_at')),
    staffNames(),
  ]);
  return rows.filter((m) => m.rooms).map(({ joined_at, rooms: r }) => ({ ...r, joined_at, teacher: names.get(r.teacher_id) ?? '' }));
}

export async function previewRoom(code) {
  if (!str(code)) throw new Error('입장 코드를 입력하세요.');
  const [room] = await rpc('preview_room', { p_code: str(code) });
  if (!room) throw new Error('입장 코드가 맞지 않거나 보관된 수업방입니다. 코드를 다시 확인해 주세요.');
  return room;
}
export const joinRoom = (code) => rpc('join_room', { p_code: str(code) });

/** 교사: 모든 수업방 (최근 학년도부터) */
export async function listRooms(me) {
  const [rows, names] = await Promise.all([
    run(supabase.from('rooms').select('id, name, school_year, teacher_id, archived, gift_enabled, room_codes(code), members(count)')),
    staffNames(),
  ]);
  return rows.map(({ room_codes, members, ...r }) => ({
    ...r, code: room_codes?.code ?? '', memberCount: members?.[0]?.count ?? 0,
    teacher: names.get(r.teacher_id) ?? '', canEdit: me.role === 'admin' || r.teacher_id === me.id,
  })).sort((a, b) => b.school_year - a.school_year || byText(a.name, b.name));
}
export const createRoom = async (form) => rpc('create_room', { p_name: checkRoomName(form.name), p_year: checkYear(form.year) });
const patchRoom = (id, patch) => changed(supabase.from('rooms').update(patch).eq('id', id).select('id'), '내가 만든 수업방만 바꿀 수 있습니다.');
export const editRoom = async (id, name, year) => patchRoom(id, { name: checkRoomName(name), school_year: checkYear(year) });
export const archiveRoom = (id, archived) => patchRoom(id, { archived });
export const setRoomGift = (id, on) => patchRoom(id, { gift_enabled: on });
export const renewCode = (id) => rpc('renew_room_code', { p_room: id });

export async function roster(roomId) {
  const rows = await run(supabase.from('members').select('person_id, joined_at, people(email, profiles(cohort, class_no, number, name))').eq('room_id', roomId));
  return rows.map(({ person_id, joined_at, people }) => ({ person_id, joined_at, email: people?.email ?? '', ...(people?.profiles ?? { cohort: '', class_no: '', number: '', name: '(정보 없음)' }) }))
    .sort((a, b) => a.cohort - b.cohort || byText(a.class_no, b.class_no) || a.number - b.number || byText(a.name, b.name));
}
export const removeMember = (roomId, personId) =>
  changed(supabase.from('members').delete().eq('room_id', roomId).eq('person_id', personId).select('person_id'), '내가 만든 수업방의 명단만 바꿀 수 있습니다.');

/** 관리자: 초대한 교사 (staff 와 people 은 관계가 둘이라 외래키 이름을 적음) */
export async function listTeachers() {
  const rows = await run(supabase.from('staff').select('person_id, name, active, invited_at, people!staff_person_id_fkey(email)').eq('role', 'teacher').order('invited_at'));
  return rows.map(({ people, ...t }) => ({ ...t, email: people?.email ?? '' }));
}
export async function inviteTeacher(form) {
  if (!str(form.name)) throw new Error('교사 이름을 입력하세요.');
  return rpc('invite_teacher', { p_email: str(form.email), p_name: str(form.name) });
}
export const setTeacherActive = (personId, active) => rpc('set_teacher_active', { p_person: personId, p_active: active });

export const giftAllowed = async () => (await run(supabase.from('app_settings').select('gift_allowed').single())).gift_allowed;
export const setGiftAllowed = (on) => changed(supabase.from('app_settings').update({ gift_allowed: on }).eq('id', true).select('id'), '관리자만 바꿀 수 있습니다.');

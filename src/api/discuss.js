// 모둠 토의와 꼬리 질문. 표를 직접 읽지 않고 모두 DB 함수로 읽고 씁니다(친구에게 보일 칸을 함수가 고름)
import { supabase } from '../supabase.js';
import { labels, rpc, run } from './base.js';
import { journalOut } from './journals.js';

/* ───────── 토의방 ───────── */
const groupIds = (g) => [g.createdBy, ...g.members];
/** 사람 번호를 이름표로 바꿈 */
const groupOut = (g, name) => ({ ...g, createdBy: name(g.createdBy), creatorId: g.createdBy, members: g.members.map((id) => ({ id, label: name(id) })) });

export async function myGroups() {
  const { mine, open } = await rpc('my_groups');
  const name = await labels([...mine, ...open].flatMap(groupIds));
  return { mine: mine.map((g) => groupOut(g, name)), open: open.map((g) => groupOut(g, name)) };
}
export async function teacherGroups(roomId) {
  const list = await rpc('teacher_groups', { p_room: roomId });
  const name = await labels(list.flatMap(groupIds));
  return list.map((g) => groupOut(g, name));
}
/** people 을 비우면 학생이 여는 방, 목록(빈 목록도)이면 교사가 여는 방 */
export const openGroup = (roomId, name, people = null) => rpc('open_group', { p_room: roomId, p_name: name, p_people: people });
export const joinGroup = (key) => rpc('join_group', { p_key: key });
export const leaveGroup = (id) => rpc('leave_group', { p_group: id });
export const renameGroup = (id, name) => rpc('update_group', { p_group: id, p_name: name });
export const closeGroup = (id, closed) => rpc('update_group', { p_group: id, p_closed: closed });
export const deleteGroup = (id) => rpc('delete_group', { p_group: id });
export const setGroupMember = (id, personId, on) => rpc('set_group_member', { p_group: id, p_person: personId, p_on: on });
/** map: 학생 번호 → 모둠 번호(없으면 null) */
export const saveTeams = (roomId, map) => rpc('save_teams', { p_room: roomId, p_map: map });

/* ───────── 토의 ───────── */
export const createSession = (groupId, title) => rpc('create_session', { p_group: groupId, p_title: title });
export const deleteSession = (id) => rpc('delete_session', { p_session: id });
export const sessionVersion = (id) => rpc('session_version', { p_session: id });

const tailOut = (t, name, me) => ({ ...t, author: name(t.author), mine: t.author === me?.id });
export async function getSession(me, id) {
  const s = await rpc('get_session', { p_session: id });
  if (!s) return null; // 지워졌거나 토의방에서 빠짐
  const tails = s.members.flatMap((m) => m.share?.tails ?? []);
  const name = await labels([...s.members.map((m) => m.id), ...s.lines.map((l) => l.author), ...tails.map((t) => t.author), s.adviceBy, s.summaryBy]);
  return {
    ...s, canWrite: s.canWrite && me.role === 'student', adviceBy: name(s.adviceBy), summaryBy: name(s.summaryBy),
    members: s.members.map((m, i) => ({ ...m, letter: String.fromCharCode(65 + i), label: name(m.id), isMe: m.id === me.id, share: m.share && { ...m.share, tails: m.share.tails?.map((t) => tailOut(t, name, me)) } })),
    lines: s.lines.map((l) => ({ ...l, author: name(l.author), mine: l.author === me.id })),
  };
}
export const setSessionMode = (id, mode) => rpc('set_session_mode', { p_session: id, p_mode: mode });
export const shareToSession = (id, kind, refId, topic) => rpc('share_to_session', { p_session: id, p_kind: kind, p_ref: refId, p_topic: topic });
export const unshare = (id) => rpc('unshare', { p_session: id });
export const saveSessionAdvice = (id, text) => rpc('save_session_advice', { p_session: id, p_text: text });
/** 그사이 친구가 정리를 저장했으면 저장하지 않고 false */
export const saveSessionSummary = (id, text, base) => rpc('save_session_summary', { p_session: id, p_text: text, p_base: base });
export const addLine = (id, text) => rpc('add_line', { p_session: id, p_text: text });
export const deleteLine = (id) => rpc('delete_line', { p_line: id });

/** 내가 나눌 수 있는 글: 내 서평과 일지 (최근에 고친 것부터) */
export async function shareItems(me) {
  const [reviews, journals] = await Promise.all([rpc('my_reviews'), run(supabase.from('journals').select('*, reviews(title)').eq('person_id', me.id).order('updated_at', { ascending: false }))]);
  return { reviews, journals: journals.map((j) => ({ ...journalOut({ ...j, journal_comments: [] }, () => '', me), title: j.reviews?.title ?? '' })) };
}

/* ───────── 꼬리 질문 ───────── */
/** 내 토의방 친구들이 공유한 서평의 활동 답 */
export async function myPeers() {
  const list = await rpc('my_peers');
  const name = await labels(list.flatMap((p) => [p.owner, ...p.tails.map((t) => t.author)]));
  const me = await rpc('my_id');
  return list.map((p) => ({ ...p, label: name(p.owner), tails: p.tails.map((t) => tailOut(t, name, { id: me })) }));
}
/** 내 서평(교사는 학생 서평)에 달린 꼬리 질문 */
export async function reviewTails(reviewId) {
  const list = await rpc('review_tails', { p_review: reviewId }) ?? [];
  const name = await labels(list.map((t) => t.author));
  return list.map((t) => tailOut(t, name));
}
export const addTail = (reviewId, slot, text) => rpc('add_tail', { p_review: reviewId, p_slot: slot, p_text: text });
export const replyTail = (id, text) => rpc('reply_tail', { p_tail: id, p_text: text });
export const deleteTail = (id) => rpc('delete_tail', { p_tail: id });

/* ───────── 교사: 학생별 모아 보기 ───────── */
export async function studentDiscussions(personId) {
  const list = await rpc('student_discussions', { p_person: personId });
  const name = await labels(list.flatMap((d) => d.members));
  return list.map((d) => ({ ...d, members: d.members.map(name) }));
}

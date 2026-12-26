// 서평: 목록, 읽기, 저장, 완성, 친구 공개, 피드백, 조언, 프롬프트 설정, 현황판
import { BOOK_FIELDS, SETTING_KINDS, SLOT_ORDER } from '../content.js';
import { supabase } from '../supabase.js';
import { changed, labels, rpc, run, staffNames } from './base.js';
import { myPeers, reviewTails, studentDiscussions } from './discuss.js';
import { importMarks } from './gifts.js';
import { journalOut, listRounds } from './journals.js';

const X_KEYS = ['plot5', 'plot6', 'charmap', 'conflictMap', 'myqs'];
const parse = (s, d) => { try { return JSON.parse(s) ?? d; } catch { return d; } };

/* ───────── 목록 ───────── */
export const myReviews = () => rpc('my_reviews');
export const createReview = (genre, roomId) => rpc('create_review', { p_genre: genre, p_room: roomId || null });
export const deleteReview = (id) => rpc('delete_review', { p_review: id });

/* ───────── 서평 한 편 ───────── */
const FULL = '*, rooms(name, school_year, teacher_id), review_finals(*), review_advice(advice, updated_at), review_feedback(*), peer_feedback(*), journals(*, journal_comments(*)), guardian_feedback(id, text, at, hidden_at)';

/** DB 줄 → 화면이 쓰는 모양 */
function shape(row, name, me) {
  const w = row.work, fb = row.review_feedback, fin = row.review_finals;
  const pick = (keys, from) => Object.fromEntries(keys.map((k) => [k, from[k] || '']));
  return {
    id: row.id, genre: row.genre, ownerId: row.person_id, roomId: row.room_id ?? '', roomTeacher: row.rooms?.teacher_id, roomName: row.rooms ? `${row.rooms.school_year} ${row.rooms.name}` : '',
    book: pick([...BOOK_FIELDS.map((f) => f.key), 'publisher'], row), answers: pick(SLOT_ORDER, w), x: pick(X_KEYS, w),
    chips: parse(w.chips, {}), picks: parse(w.picks, []), finalTitle: row.final_title, finalReview: row.final_text,
    progress: row.progress, stageReached: row.stage, extraCount: row.extra, updatedAt: row.updated_at, shared: !!row.shared_at, sharedAt: row.shared_at,
    completed: fin && { at: fin.completed_at, title: fin.final_title, text: fin.final_text, bookTitle: fin.title, author: fin.author },
    advice: row.review_advice?.advice ?? '', adviceAt: row.review_advice?.updated_at ?? '',
    feedback: { overall: fb?.overall ?? '', stages: fb?.stages ?? {}, by: name(fb?.by_id), at: fb?.at ?? '', seen: !!fb?.seen_at },
    pubFb: peerOut(row.peer_feedback, name, me),
    guardianFb: row.guardian_feedback.map((g) => ({ id: g.id, text: g.text, at: g.at, hidden: !!g.hidden_at })).sort((a, b) => (a.at < b.at ? -1 : 1)),
    journals: row.journals.map((j) => journalOut(j, name, me)).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)),
  };
}
const peerOut = (list, name, me) => list.map((f) => ({ fbId: f.id, author: name(f.author_id), text: f.text, at: f.at, mine: f.author_id === me.id })).sort((a, b) => (a.at < b.at ? -1 : 1));

async function load(me, id) {
  const row = await run(supabase.from('reviews').select(FULL).eq('id', id).maybeSingle());
  if (!row) throw new Error('서평을 찾을 수 없습니다.');
  const name = await labels([row.person_id, row.review_feedback?.by_id, ...row.peer_feedback.map((f) => f.author_id), ...row.journals.flatMap((j) => j.journal_comments.map((c) => c.author_id))]);
  return { ...shape(row, name, me), owner: name(row.person_id), mine: row.person_id === me.id };
}
/** 학생: 내 서평을 편집할 자료 (수업방의 일지 회차·프롬프트·예시까지) */
export async function getMyReview(me, id) {
  const r = await load(me, id);
  const [assigns, settings, peers, tails, giftOn] = await Promise.all([r.roomId ? listRounds(r.roomId) : [], loadSettings(r.roomId), me.stage3 ? myPeers() : [], me.stage3 ? reviewTails(id) : [], me.stage3 && r.roomId ? rpc('gift_on', { p_room: r.roomId }) : false]);
  return { ...r, assigns, peers, tails, giftOn, prompt: settings.prompt('review'), myqPrompt: settings.prompt('myq'), examples: settings.examples(`examples:${r.genre}`) };
}
export const pubReview = load;
export async function teacherReview(me, id) {
  const r = await load(me, id);
  const [student, tails, imported] = await Promise.all([run(supabase.from('profiles').select('cohort, class_no, number, name').eq('person_id', r.ownerId).single()), me.stage3 ? reviewTails(id) : [], importMarks(id)]);
  return { ...r, canEdit: me.role === 'admin' || r.roomTeacher === me.id, student, tails, imported };
}
/** 진행률만 다시 셈할 때 쓰는 가벼운 읽기 */
export async function bareReview(id) {
  const row = await run(supabase.from('reviews').select('*').eq('id', id).maybeSingle());
  if (!row) throw new Error('서평을 찾을 수 없습니다.');
  return shape({ ...row, peer_feedback: [], guardian_feedback: [], journals: [] }, () => '', {});
}

export const saveFields = (id, fields, p) => rpc('save_review', { p_review: id, p_patch: fields, p_progress: p.progress, p_stage: p.stage, p_extra: p.extra });
export const completeReview = (id) => rpc('complete_review', { p_review: id });
export const cancelReview = (id) => rpc('cancel_review', { p_review: id });
export const setShared = (id, on) => rpc('share_review', { p_review: id, p_on: on });

/* ───────── 조언 (학생이 붙여 넣은 제미나이 정리) ───────── */
export async function saveAdvice(id, text) {
  const at = new Date().toISOString();
  await run(supabase.from('review_advice').upsert({ review_id: id, advice: text, updated_at: at }));
  return { advice: text, adviceAt: at };
}
export const clearAdvice = (id) => run(supabase.from('review_advice').delete().eq('review_id', id));

/* ───────── 피드백 ───────── */
export const markFeedbackSeen = (id) => rpc('mark_feedback_seen', { p_review: id });
export async function saveFeedback(me, id, overall, stages) {
  const clean = Object.fromEntries(Object.entries(stages).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v));
  const at = await rpc('save_feedback', { p_review: id, p_overall: overall.trim(), p_stages: clean });
  const empty = !overall.trim() && !Object.keys(clean).length;
  return { overall: overall.trim(), stages: clean, by: `${me.name} 선생님`, at: empty ? '' : at, seen: false };
}
async function peerList(me, reviewId) {
  const rows = await run(supabase.from('peer_feedback').select('*').eq('review_id', reviewId));
  return peerOut(rows, await labels(rows.map((f) => f.author_id)), me);
}
export async function addPubFb(me, reviewId, text) {
  await run(supabase.from('peer_feedback').insert({ review_id: reviewId, text }));
  return peerList(me, reviewId);
}
export async function deletePubFb(me, reviewId, fbId) {
  await changed(supabase.from('peer_feedback').delete().eq('id', fbId).select('id'), '내가 쓴 피드백이나 내 수업방 학생이 받은 피드백만 지울 수 있습니다.');
  return peerList(me, reviewId);
}

/** 같은 수업방 친구들이 공개한 서평 (내 것 포함) */
export async function pubList(me) {
  const rooms = (await run(supabase.from('members').select('room_id').eq('person_id', me.id))).map((m) => m.room_id);
  if (!rooms.length) return { rooms: 0, list: [] };
  const rows = await run(supabase.from('reviews').select('id, genre, title, author, final_title, shared_at, person_id, peer_feedback(count)').in('room_id', rooms).not('shared_at', 'is', null).order('shared_at', { ascending: false }));
  const name = await labels(rows.map((r) => r.person_id));
  return { rooms: rooms.length, list: rows.map((r) => ({ id: r.id, genre: r.genre, title: r.title, author: r.author, finalTitle: r.final_title, sharedAt: r.shared_at, owner: name(r.person_id), mine: r.person_id === me.id, fbCount: r.peer_feedback[0]?.count ?? 0 })) };
}

/* ───────── 교사: 현황판·모아 보기 ───────── */
/** filter: 'all' | 'none'(수업방에 없는 학생) | 수업방 번호 */
export async function dashboard(filter) {
  const list = await rpc('dashboard', { p_room: ['all', 'none'].includes(filter) ? null : filter });
  const order = new Intl.Collator('ko', { numeric: true });
  return list.filter((s) => filter !== 'none' || !s.rooms.length)
    .sort((a, b) => a.cohort - b.cohort || order.compare(a.class_no, b.class_no) || a.number - b.number || order.compare(a.name, b.name));
}
export async function studentOverview(personId) {
  const [profile, staff, members, reviews, journals, discuss] = await Promise.all([
    run(supabase.from('profiles').select('cohort, class_no, number, name').eq('person_id', personId).maybeSingle()),
    staffNames(),
    run(supabase.from('members').select('rooms(id, name, school_year)').eq('person_id', personId)),
    run(supabase.from('reviews').select('id, genre, title, progress, stage, extra, final_text, updated_at, review_finals(completed_at), review_advice(review_id), review_feedback(seen_at), journals(count)').eq('person_id', personId).order('created_at')),
    run(supabase.from('journals').select('*, reviews(title), journal_comments(count)').eq('person_id', personId).order('created_at', { ascending: false })),
    studentDiscussions(personId),
  ]);
  if (!profile) throw new Error('학생을 찾을 수 없습니다.');
  return {
    id: personId, profile, discuss, demo: staff.has(personId), rooms: members.map((m) => m.rooms),
    reviews: reviews.map((r) => ({ id: r.id, genre: r.genre, title: r.title, progress: r.progress, stageReached: r.stage, extraCount: r.extra, finalLen: r.final_text.trim().length, completedAt: r.review_finals?.completed_at, hasAdvice: !!r.review_advice, feedback: !r.review_feedback ? 'none' : r.review_feedback.seen_at ? 'seen' : 'unseen', journalCount: r.journals[0]?.count ?? 0 })),
    journals: journals.map((j) => ({ ...journalOut({ ...j, journal_comments: [] }, () => '', {}), title: j.reviews?.title, commentCount: j.journal_comments[0]?.count ?? 0 })),
  };
}

/* ───────── 프롬프트·예시: 수업방 설정 → 기본값(관리자) → 처음 값(content.js) ───────── */
export async function loadSettings(roomId) {
  const q = supabase.from('prompt_settings').select('room_id, kind, value');
  const rows = await run(roomId ? q.or(`room_id.is.null,room_id.eq.${roomId}`) : q.is('room_id', null));
  const value = (room, kind) => rows.find((s) => (room ? s.room_id : !s.room_id) && s.kind === kind)?.value;
  const def = (kind) => SETTING_KINDS.find((k) => k.kind === kind);
  return {
    prompt: (kind) => `${def(kind).safety}\n\n${value(true, kind) || value(false, kind) || def(kind).builtin}`,
    examples: (kind) => ({ ...def(kind).builtin, ...parse(value(false, kind), {}), ...parse(value(true, kind), {}) }),
  };
}
export async function listSettings() {
  const [rows, names] = await Promise.all([run(supabase.from('prompt_settings').select('room_id, kind, value, updated_by, updated_at')), staffNames()]);
  return rows.map((s) => ({ roomId: s.room_id ?? 'default', kind: s.kind, value: s.value, updatedBy: names.get(s.updated_by) ?? '', updatedAt: s.updated_at }));
}
export const saveSetting = (scope, kind, value) => rpc('save_setting', { p_room: scope === 'default' ? null : scope, p_kind: kind, p_value: value });

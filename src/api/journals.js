// 독서 일지, 회차, 댓글, 우리 반 일지
import { supabase } from '../supabase.js';
import { changed, labels, rpc, run } from './base.js';

const FEED_MAX = 300; // 우리 반 일지는 최근 것부터 이만큼

/** DB 줄 → 화면이 쓰는 모양 */
export function journalOut(j, name, me) {
  return {
    entryId: j.id, reviewId: j.review_id, assignId: j.round_id ?? '', pages: j.pages, summary: j.summary, quote: j.quote, quotePage: j.quote_page, quoteWhy: j.quote_why,
    learn: j.learn, feel: j.feel, wonder: j.wonder, qKind: j.q_kind, qText: j.q_text, qAnswer: j.q_answer, createdAt: j.created_at, updatedAt: j.updated_at,
    comments: j.journal_comments.map((c) => ({ commentId: c.id, authorId: c.author_id, author: name(c.author_id), text: c.text, at: c.at, mine: c.author_id === me.id })).sort((a, b) => (a.at < b.at ? -1 : 1)),
  };
}

export async function saveJournal(reviewId, j) {
  const entry = { round_id: j.assignId, q_kind: j.qKind, q_answer: j.qAnswer, pages: j.pages, summary: j.summary, quote: j.quote, quote_page: j.quotePage, quote_why: j.quoteWhy, learn: j.learn, feel: j.feel, wonder: j.wonder };
  const row = await rpc('save_journal', { p_review: reviewId, p_journal: j.entryId, p_entry: entry });
  return { createdAt: row.created_at, assignId: row.round_id ?? '', qKind: row.q_kind, qText: row.q_text };
}
export const deleteJournal = (id) => rpc('delete_journal', { p_journal: id });

/* ───────── 회차 ───────── */
const roundOut = (a) => ({ assignId: a.id, no: a.no, date: a.date ?? '', range: a.range, qKind: a.q_kind, qText: a.q_text });
export const listRounds = async (roomId) => (await run(supabase.from('journal_rounds').select('*').eq('room_id', roomId).order('no'))).map(roundOut);
export async function saveRound(roomId, a) {
  if (a.no && !Number(a.no)) throw new Error('회차는 1부터 쓰세요.');
  const no = Number(a.no) || Math.max(0, ...(await listRounds(roomId)).map((x) => x.no)) + 1;
  const row = { no, date: a.date || null, range: a.range.trim(), q_kind: a.qKind, q_text: a.qText.trim() };
  const t = supabase.from('journal_rounds');
  await changed(a.assignId ? t.update(row).eq('id', a.assignId).select('id') : t.insert({ room_id: roomId, ...row }).select('id'), '내가 만든 수업방의 회차만 고칠 수 있습니다.');
  return listRounds(roomId);
}
export async function deleteRound(roomId, id) {
  await changed(supabase.from('journal_rounds').delete().eq('id', id).select('id'), '내가 만든 수업방의 회차만 지울 수 있습니다.');
  return listRounds(roomId);
}

/* ───────── 우리 반 일지 ───────── */
export async function roomFeed(me, roomId) {
  const [room, assigns, rows, titles] = await Promise.all([
    run(supabase.from('rooms').select('id, name, school_year').eq('id', roomId).maybeSingle()),
    listRounds(roomId),
    run(supabase.from('journals').select('*, journal_comments(*)').eq('room_id', roomId).order('updated_at', { ascending: false }).limit(FEED_MAX)),
    rpc('room_book_titles', { p_room: roomId }),
  ]);
  if (!room) throw new Error('수업방을 찾을 수 없습니다.');
  const name = await labels(rows.flatMap((j) => [j.person_id, ...j.journal_comments.map((c) => c.author_id)]));
  const title = new Map(titles.map((t) => [t.review_id, t.title]));
  const entries = rows.map((j) => ({ ...journalOut(j, name, me), author: name(j.person_id), mine: j.person_id === me.id, bookTitle: title.get(j.review_id) ?? '' }));
  const myCommentCount = {};
  entries.filter((e) => !e.mine).forEach((e) => { myCommentCount[e.assignId] = (myCommentCount[e.assignId] || 0) + e.comments.filter((c) => c.mine).length; });
  return { room, assigns, entries, myCommentCount, full: rows.length === FEED_MAX };
}
export const addComment = (journalId, text) => run(supabase.from('journal_comments').insert({ journal_id: journalId, text }));
export const deleteComment = (id) => changed(supabase.from('journal_comments').delete().eq('id', id).select('id'), '댓글을 지우지 못했습니다.');

// 학부모: 코드로 연결, 완성한 서평 읽기, 피드백 / 교사: 코드 만들기, 연결 끊기, 피드백 숨기기
import { supabase } from '../supabase.js';
import { changed, rpc, run } from './base.js';

/* ───────── 학부모 ───────── */
export const myChildren = () => rpc('my_children');
const CODE_MSG = {
  bad: '코드가 맞지 않거나 이미 썼거나 기간이 지났어요. 선생님께 코드를 확인해 주세요.',
  locked: '코드를 여러 번 잘못 넣어 잠시 막혔어요. 한 시간 뒤에 다시 해 주세요.',
  full: '이 학생에게는 이미 두 명이 연결되어 있어요. 선생님께 문의해 주세요.',
};
/** link=false: 확인만 하고 가린 이름을 돌려줌 */
export async function useGuardianCode(code, link) {
  if (!String(code ?? '').trim()) throw new Error('선생님께 받은 코드를 입력하세요.');
  const res = await rpc('use_guardian_code', { p_code: code, p_link: link });
  if (CODE_MSG[res.status]) throw new Error(CODE_MSG[res.status]);
  return res;
}
export const childFinals = (personId) => run(supabase.from('review_finals').select('review_id, genre, title, author, final_title, final_text, completed_at').eq('person_id', personId).order('completed_at', { ascending: false }));
export const myGuardianFeedback = (personId) => run(supabase.from('guardian_feedback').select('id, review_id, text, at').eq('person_id', personId).order('at'));
export const addGuardianFeedback = (reviewId, text) => rpc('add_guardian_feedback', { p_review: reviewId, p_text: text });
export const deleteGuardianFeedback = (id) => changed(supabase.from('guardian_feedback').delete().eq('id', id).select('id'), '내가 쓴 피드백만 지울 수 있습니다.');

/* ───────── 학생 ───────── */
export const myGuardianCount = () => rpc('my_guardian_count');

/* ───────── 교사 ───────── */
export async function guardiansOf(personId) {
  const [links, codes] = await Promise.all([
    run(supabase.from('guardian_links').select('guardian_id, created_at, guardians(email)').eq('person_id', personId).order('created_at')),
    run(supabase.from('guardian_codes').select('code, expires_at').eq('person_id', personId).gt('expires_at', new Date().toISOString()).order('created_at')),
  ]);
  return { links: links.map((l) => ({ id: l.guardian_id, email: l.guardians?.email ?? '', at: l.created_at })), codes };
}
export const createGuardianCode = (personId) => rpc('create_guardian_code', { p_person: personId });
export const deleteGuardianCode = (code) => changed(supabase.from('guardian_codes').delete().eq('code', code).select('code'), '코드를 지우지 못했습니다. 이미 쓴 코드일 수 있어요.');
export const unlinkGuardian = (guardianId, personId) => rpc('unlink_guardian', { p_guardian: guardianId, p_person: personId });
export const hideGuardianFeedback = (id, hide) => rpc('hide_guardian_feedback', { p_id: id, p_hide: hide });

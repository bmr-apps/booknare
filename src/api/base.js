// Supabase 호출의 공통 부분. 권한은 모두 DB(RLS·함수)가 확인하고, 화면 쪽 검사는 안내 문구용입니다.
import { supabase } from '../supabase.js';

export const str = (v) => String(v ?? '').trim();
/** 결과에서 data 만 꺼냄. 오류면 던짐 */
export async function run(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}
export const rpc = (name, args) => run(supabase.rpc(name, args));
/** 고친 줄이 없으면(RLS 로 막히면) 오류 없이 빈 목록이 오므로 직접 확인 */
export async function changed(query, msg) {
  if (!(await run(query)).length) throw new Error(msg);
}
export const byText = (a, b) => String(a).localeCompare(String(b), 'ko', { numeric: true });

/** 교사 이름 (사람 번호 → 이름) */
export const staffNames = async () => new Map((await run(supabase.from('staff').select('person_id, name'))).map((s) => [s.person_id, s.name]));

/** 이름표: 학생은 '3반 7번 이름', 교사는 '이름 선생님' */
export async function labels(ids) {
  const list = [...new Set(ids)].filter(Boolean);
  if (!list.length) return () => '';
  const [profiles, staff] = await Promise.all([
    run(supabase.from('profiles').select('person_id, class_no, number, name').in('person_id', list)),
    staffNames(),
  ]);
  const map = new Map(profiles.map((p) => [p.person_id, `${p.class_no}반 ${p.number}번 ${p.name}`]));
  staff.forEach((name, id) => map.set(id, `${name} 선생님`));
  return (id) => map.get(id) ?? '(나간 학생)';
}

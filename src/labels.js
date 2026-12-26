// 여러 화면이 함께 쓰는 작은 표시
import { GENRE_LABEL } from './content.js';
import { esc } from './ui.js';

export const CIRC = ['', '①', '②', '③', '④', '⑤', '⑥'];
export const stageShort = (st) => st.name.replace(' 독해', '');
export const genreChip = (g) => `<span class="chip ${g === 'nonfiction' ? 'non' : 'lit'}">${esc(GENRE_LABEL[g] || g)}</span>`;
export const roomTitle = (r) => `${r.school_year} ${r.name}`;
export const studentLabel = (p) => (p.class_no === '시범' ? `교사 시범 · ${esc(p.name)}` : `(${esc(p.cohort)})기 ${esc(p.class_no)}반 ${esc(p.number)}번 ${esc(p.name)}`);
/** 회차 이름 */
export const assignLabel = (a) => (a ? `${a.no}회차${a.date ? ` · ${a.date}` : ''}${a.range ? ` · ${a.range}` : ''}` : '회차 없이 쓴 일지');
export const assignById = (list, id) => (list || []).find((a) => a.assignId === id) || null;

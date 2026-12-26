// 서평을 얼마나 썼는지 셈하는 규칙
import { FREE_ITEMS, FREE_MIN, LIT, MIN_LEN, STAGES } from './content.js';
import { S } from './state.js';

export const trimS = (v) => String(v ?? '').trim();
export const isLit = (r = S.review) => r?.genre === 'literary';
export const FINAL_KEYS = ['finalTitle', 'finalReview'];
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

/* 관계도는 친구와 교사 화면에도 그려지므로, 번호·좌표처럼 그대로 그림에 들어가는 값은 정해진 모양만 받음 */
const objects = (v) => (Array.isArray(v) ? v.filter((o) => o && typeof o === 'object') : []);
const idOf = (v) => String(v ?? '').replace(/\W/g, '');
const oneOf = (v, list) => (list.includes(v) ? v : list[0]);
const refCards = (v) => (Array.isArray(v) ? v.map(Number).filter((n) => LIT.ennea[n - 1]) : []);
function cleanMap(m) {
  return {
    seq: Number(m.seq) || 0,
    chars: objects(m.chars).map((c) => ({ ...c, id: idOf(c.id), x: Number(c.x) || 0, y: Number(c.y) || 0, mode: oneOf(c.mode, ['role', 'detail']), cards: { want: refCards(c.cards?.want), heart: refCards(c.cards?.heart), fear: refCards(c.cards?.fear) } })),
    rels: objects(m.rels).map((r) => ({ ...r, id: idOf(r.id), a: idOf(r.a), b: idOf(r.b), dir: oneOf(r.dir, ['none', 'ab', 'both']), when: oneOf(r.when, ['all', 'start', 'end']) })),
    customValues: objects(m.customValues).map((v) => ({ ...v, id: idOf(v.id) })),
  };
}

/** 저장된 글자(JSON)를 활동 자료로 풀어 r.xo 에 둠 */
export function parseX(r) {
  const read = (k, empty) => { try { return JSON.parse(r.x[k]) ?? empty; } catch { return empty; } };
  const x = { plot5: read('plot5', {}), plot6: read('plot6', []), charmap: read('charmap', {}), conflictMap: read('conflictMap', {}), myqs: read('myqs', []) };
  x.myqs = objects(x.myqs);
  if (!Array.isArray(x.plot6)) x.plot6 = [];
  while (x.plot6.length < 6) x.plot6.push('');
  x.charmap = cleanMap(x.charmap);
  r.xo = x;
  return r;
}

export const myqAnswered = (q) => !!trimS(q?.final) && trimS(q.answer).length >= MIN_LEN;

/** 이 칸을 완료했나? */
export function keyFilled(r, k) {
  const { plot5, plot6, charmap, conflictMap, myqs } = r.xo;
  const count = (list, min) => list.filter((s) => typeof s === 'string' && trimS(s).length >= min).length;
  switch (k) {
    case 'title': return !!trimS(r.book.title);
    case 'plot5': return count(Object.values(plot5), 5) >= 4;
    case 'plot6': return count(plot6, 2) >= 5;
    case 'charmap': return charmap.chars.length >= 2;
    case 'conflictMap': return count(Object.values(conflictMap), 2) >= 3;
    case 'myqs': return myqs.some(myqAnswered);
    default: return trimS(has(r.book, k) ? r.book[k] : r.answers[k]).length >= MIN_LEN;
  }
}
/** 골라 쓰기 활동을 완료했나? (f3 은 글 대신 인물 관계도로도 완료) */
export const freeItemDone = (r, k) => keyFilled(r, k) || (k === 'f3' && keyFilled(r, 'charmap'));
export const freeDoneCount = (r = S.review) => FREE_ITEMS.filter((k) => freeItemDone(r, k)).length;

/** 편집기 단계: 책 정보 → 사실적 독해 → 골라 쓰기 */
export const EXTRA_STAGE = { id: 'extra', name: '골라 쓰기', tag: '서평 쓰기', desc: `사실적 독해 밖의 활동 가운데 ${FREE_MIN}가지 이상을 골라 써요.`, color: '#0f766e', slots: [], required: [] };
export const EDIT_STAGES = [STAGES[0], STAGES[1], EXTRA_STAGE];
export const stageDone = (i, r = S.review) => (EDIT_STAGES[i].id === 'extra' ? freeDoneCount(r) >= FREE_MIN : EDIT_STAGES[i].required.every((g) => g.some((k) => keyFilled(r, k))));
export function reached(r = S.review) {
  const i = EDIT_STAGES.findIndex((_, n) => !stageDone(n, r));
  return i < 0 ? EDIT_STAGES.length : i;
}
export function percent(r = S.review) {
  const must = [['title'], ...STAGES[1].required];
  const done = must.filter((g) => g.some((k) => keyFilled(r, k))).length + Math.min(FREE_MIN, freeDoneCount(r));
  return Math.round((done / (must.length + FREE_MIN)) * 100);
}
/** 저장할 때 함께 보내는 진행 상황 */
export const progressOf = (r) => ({ progress: percent(r), stage: reached(r), extra: freeDoneCount(r) });

/** 이 단계에서 보여 줄 칸: 쓴 칸과, 아직 안 쓴 사실적 독해 필수 칸 */
export const visibleSlots = (st, r) => st.slots.filter((s) => trimS(r.answers[s])
  || (st.id === 'fact' && st.required.some((g) => g.includes(s) && !g.some((k) => keyFilled(r, k)))));
export const requiredSet = (st) => Object.fromEntries(st.required.flat().map((k) => [k, true]));

/** 지금 편집 중인 서평의 칸 읽기·쓰기 */
const homeOf = (r, k) => (FINAL_KEYS.includes(k) ? r : has(r.book, k) ? r.book : r.answers);
export const rv = (k) => (S.review ? homeOf(S.review, k)[k] || '' : '');
export function setRv(k, v, r = S.review) { homeOf(r, k)[k] = v; }
export const filled = (k) => !!S.review && keyFilled(S.review, k);
export const slotDone = (s) => (s === 'f1' ? ['f1', 'plot5', 'plot6'].some(filled) : filled(s));

/** 독서 일지에 쓴 내용이 있나? */
export const jHasContent = (j) => ['summary', 'quote', 'learn', 'feel', 'wonder'].some((k) => trimS(j[k])) || Object.values(j.qAnswer || {}).some(trimS);

// 짝에게 보내기: 보내기, 받은 서평 보기, 골라서 가져오기
import { labels, rpc } from './base.js';

export async function giftTargets(reviewId) {
  const list = await rpc('gift_targets', { p_review: reviewId });
  const name = await labels(list.map((t) => t.id));
  return list.map((t) => ({ ...t, label: name(t.id) })).sort((a, b) => a.label.localeCompare(b.label, 'ko', { numeric: true }));
}
export const sendReview = (reviewId, to) => rpc('send_review', { p_review: reviewId, p_to: to });

export async function myGifts() {
  const list = await rpc('my_gifts');
  const name = await labels(list.map((g) => g.from));
  return list.map((g) => ({ ...g, from: name(g.from) }));
}
export async function giftPreview(id) {
  const g = await rpc('gift_preview', { p_gift: id });
  if (!g) throw new Error('받은 서평을 찾을 수 없어요. 선생님이 기능을 껐거나 친구가 서평을 지웠을 수 있어요.');
  return { ...g, from: (await labels([g.from]))(g.from) };
}
/** target 을 비우면 새 서평. 결과: { reviewId, filled: [채운 칸], skipped, journals } */
export const importGift = (id, target, keys, journals) => rpc('import_gift', { p_gift: id, p_target: target || null, p_keys: keys, p_journals: journals });
export const hideGift = (id) => rpc('hide_gift', { p_gift: id });

/** 친구에게서 가져온 칸: 칸 이름 → { from, at, edited }. 일지는 'j:<일지 번호>' */
export async function importMarks(reviewId) {
  const marks = await rpc('import_marks', { p_review: reviewId });
  const name = await labels(Object.values(marks).map((m) => m.from));
  return Object.fromEntries(Object.entries(marks).map(([k, m]) => [k, { ...m, from: name(m.from) }]));
}

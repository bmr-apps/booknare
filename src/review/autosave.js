// 자동 저장: 실패해도 지워지지 않게
//  * 저장할 내용은 서버에 보내기 전에 이 기기(브라우저)에 먼저 보관합니다.
//  * 저장이 확인되면 보관한 것을 지우고, 실패하면 간격을 늘려 가며 다시 보냅니다.
//  * 서평을 닫거나 앱을 다시 열어도 보관한 내용이 남아 있어 다시 보내고, 서평을 열면 되살립니다.
import * as api from '../api.js';
import { parseX, progressOf, setRv } from '../progress.js';
import { S } from '../state.js';
import { local } from '../store.js';
import { $, errMsg, fail, toast } from '../ui.js';
import { updateChrome } from './editor.js';
import { jFlush } from './journal.js';

const WAIT = 2000; // 글쓰기를 멈추고 이만큼 지나면 저장
const isEmpty = (o) => !Object.keys(o).length;

/* ───── 저장 상태 표시 ───── */
const SAVE_TEXT = { dirty: '쓰는 중…', saving: '저장 중…', saved: '저장됨', error: '저장 지연 · 이 기기에 보관 중' };
export const saveStateHtml = () => `<span id="saveState" class="save ${S.saveState === 'dirty' ? '' : S.saveState}">${SAVE_TEXT[S.saveState]}</span>`;
export function setSave(state) {
  S.saveState = state;
  const el = $('#saveState');
  if (el) el.outerHTML = saveStateHtml();
}

/** 고친 칸 하나를 저장 예약 */
export function markRaw(key, value) {
  S.dirty[key] = value;
  setSave('dirty');
  clearTimeout(S.saveTimer);
  S.saveTimer = setTimeout(flush, WAIT);
  updateChrome();
}

/* ───── 이 기기에 보관 ───── { 서평 번호: { f: 서평 칸, j: 일지 } } */
const bkKey = () => `backup:${S.me.id}`;
const bkAll = () => local.get(bkKey(), {});
function bkSave(all) {
  try { if (isEmpty(all)) local.remove(bkKey()); else local.set(bkKey(), all); } catch { /* 저장 공간이 없으면 보관만 못 하고 서버 저장은 계속함 */ }
}
export function bkPut(rid, fields, journals) {
  const all = bkAll(), b = all[rid] ?? { f: {}, j: {} };
  Object.assign(b.f, fields);
  Object.assign(b.j, journals);
  all[rid] = b;
  bkSave(all);
}
/** 서버에 저장된 것과 같은 값만 지움 (그사이 더 쓴 내용은 남김) */
export function bkDone(rid, fields, journals) {
  const all = bkAll(), b = all[rid];
  if (!b) return;
  Object.keys(fields ?? {}).forEach((k) => { if (b.f[k] === fields[k]) delete b.f[k]; });
  Object.keys(journals ?? {}).forEach((k) => { if (JSON.stringify(b.j[k]) === JSON.stringify(journals[k])) delete b.j[k]; });
  if (isEmpty(b.f) && isEmpty(b.j)) delete all[rid];
  bkSave(all);
}
/** 서평을 지웠거나(jid 없음) 일지를 지웠을 때 보관한 것도 버림 */
export function bkDrop(rid, jid) {
  const all = bkAll(), b = all[rid];
  if (!b) return;
  if (jid) delete b.j[jid];
  if (!jid || (isEmpty(b.f) && isEmpty(b.j))) delete all[rid];
  bkSave(all);
}
/** 다시 보내도 소용없는 오류 (지운 서평·일지) */
export const bkGone = (e) => /(서평|일지)을?를? 찾을 수 없습니다/.test(e?.message ?? '');
export const retryDelay = (n) => Math.min(12000, 2500 * (n + 1)) + Math.floor(Math.random() * 2000);

/* ───── 저장 ───── */
export function flush() {
  if (!S.review) return Promise.resolve();
  if (S.inflight) return S.inflight;
  const fields = S.dirty, review = S.review, id = review.id, session = S.session;
  if (isEmpty(fields)) return Promise.resolve();
  S.dirty = {};
  clearTimeout(S.saveTimer);
  clearTimeout(S.retryTimer);
  setSave('saving');
  bkPut(id, fields);
  S.inflight = api.saveFields(id, fields, progressOf(review)).then((at) => {
    if (session !== S.session) return undefined;
    S.inflight = false;
    S.saveFails = 0;
    bkDone(id, fields);
    review.updatedAt = at;
    if (!isEmpty(S.dirty)) return flush();
    if (S.review === review) setSave('saved');
    return undefined;
  }, (e) => {
    if (session !== S.session) return;
    S.inflight = false;
    if (bkGone(e)) { bkDrop(id); fail(e); return; }
    S.saveFails = (S.saveFails || 0) + 1;
    if (S.review !== review) { bkLater(); return; }
    S.dirty = { ...fields, ...S.dirty };
    setSave('error');
    // 인터넷 문제가 아니라 글이 너무 긴 것처럼 고칠 수 있는 까닭이면 그 까닭을 알려 줌
    if (/너무 길어요/.test(e.message)) fail(e);
    else if (S.saveFails === 1 || S.saveFails % 4 === 0) toast(`지금 저장이 늦어지고 있어요. 쓴 내용은 이 기기에 보관해 두었고, 잠시 뒤 다시 저장해요. (${errMsg(e)})`, true);
    S.retryTimer = setTimeout(flush, retryDelay(S.saveFails - 1));
  });
  return S.inflight;
}
/** 완성·공개처럼 저장된 글로 하는 일 앞에서: 다 저장된 것을 확인하고, 안 되면 멈춤 */
export async function flushAll() {
  while (S.inflight || !isEmpty(S.dirty)) {
    await flush();
    if (S.saveState === 'error') throw new Error('아직 저장되지 않은 글이 있어요. 저장된 뒤에 다시 해 주세요.');
  }
}
export const hasUnsaved = () => !isEmpty(S.dirty) || !!S.inflight || !isEmpty(S.jDirty);

/** 열려 있지 않은 서평의 보관 내용을 서버로 보냄 */
export async function bkSync() {
  if (S.bkSyncing || S.me?.role !== 'student') return;
  const all = bkAll(), session = S.session, ids = Object.keys(all).filter((rid) => rid !== S.review?.id);
  if (!ids.length) return;
  S.bkSyncing = true;
  let failed = false;
  for (const rid of ids) {
    try {
      const { f, j } = all[rid];
      if (!isEmpty(f)) {
        const r = await api.bareReview(rid); // 진행률을 다시 셈하려고 저장된 글에 합쳐 봄
        applyFields(r, f);
        await api.saveFields(rid, f, progressOf(parseX(r)));
        if (session !== S.session) return;
        bkDone(rid, f);
      }
      for (const [jid, entry] of Object.entries(j)) {
        await api.saveJournal(rid, entry);
        if (session !== S.session) return;
        bkDone(rid, null, { [jid]: entry });
      }
    } catch (e) {
      if (session !== S.session) return;
      if (bkGone(e)) bkDrop(rid); else failed = true;
    }
  }
  S.bkSyncing = false;
  if (failed) bkLater(); else S.bkFails = 0;
}
export function bkLater() {
  S.bkFails = (S.bkFails || 0) + 1;
  clearTimeout(S.bkTimer);
  S.bkTimer = setTimeout(bkSync, retryDelay(S.bkFails));
}

function applyFields(r, f) {
  Object.entries(f).forEach(([k, v]) => {
    if (k in r.x) r.x[k] = v;
    else if (k === 'chips' || k === 'picks') { try { r[k] = JSON.parse(v); } catch { /* 깨진 값은 건너뜀 */ } }
    else setRv(k, v, r);
  });
}
/** 서평을 열 때: 아직 저장되지 않은 보관 내용이 있으면 되살림 */
export function bkRestore(review) {
  const b = bkAll()[review.id];
  if (!b) return null;
  applyFields(review, b.f);
  Object.entries(b.j).forEach(([jid, entry]) => {
    const j = review.journals.find((x) => x.entryId === jid);
    if (j) Object.assign(j, entry); else review.journals.unshift({ comments: [], qText: '', createdAt: '', ...entry });
  });
  return { f: { ...b.f }, j: Object.keys(b.j) };
}

/** 편집기를 떠나기 전에 저장. 먼저 이 기기에 보관하므로, 인터넷이 느리면 기다리지 않고 떠나도 나중에 다시 보냄 */
export async function leaveEditor() {
  if (!S.review || !hasUnsaved()) return;
  bkPut(S.review.id, S.dirty);
  await Promise.race([Promise.all([flush(), jFlush()]), new Promise((ok) => { setTimeout(ok, 4000); })]);
  if (hasUnsaved()) bkLater();
}

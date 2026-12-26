// 관리자: 옛 구글 시트 자료 옮기기 → 대조 → 3단계 공개. 학생 글은 이 브라우저에서 DB 로만 감
import * as api from '../api.js';
import { convert, KIND_LABEL } from '../legacy/convert.js';
import { readXlsx } from '../legacy/xlsx.js';
import { render } from '../nav.js';
import { S } from '../state.js';
import { confirmBox, esc, toast } from '../ui.js';

const BAD = { missing: '옮겨지지 않음', diff: '내용이 다름' };
const OTHER = { edited: '새 앱에서 고쳤거나 먼저 있던 것', gone: '새 앱에서 지운 것' };
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const table = (head, rows) => `<div class="table-wrap mt"><table class="table"><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const card = (no, title, body) => `<section class="card mb"><h3>${no}. ${title}</h3>${body}</section>`;
const button = (act, label, cls = 'primary') => `<button class="btn ${cls}" data-act="legacyDo" data-do="${act}">${label}</button>`;

/** 이미 새 앱에 있는 교사가 아닌, 이번에 등록할 교사 */
const newTeachers = (lg) => lg.data.teachers.filter((t) => t.active && t.id !== S.me.email && !S.teachers.some((x) => x.email === t.id));
/** 고르지 않은 교사는 '사용 중지'로 등록 (수업방과 피드백에 이름은 남게) */
const payload = (lg) => ({ ...lg.data, teachers: lg.data.teachers.filter((t) => t.id !== S.me.email).map((t) => (lg.off.has(t.id) ? { ...t, active: false } : t)) });

export function view() {
  const lg = S.lg;
  const head = `<div class="page-head"><div><button class="btn ghost sm back" data-act="nav" data-view="teachers">← 교사 관리</button><h1>옛 자료 옮기기</h1><p>옛 책나래(ver2) 구글 시트의 학생 글을 새 앱으로 옮겨요. 파일은 이 브라우저에서 읽어 책나래 DB 로만 보내고, 다른 곳에는 남기지 않아요.</p></div></div>`;
  const pick = card(1, '파일 고르기', `<ol class="small"><li>옛 앱의 Apps Script 에서 [배포 → 배포 관리 → 보관처리]를 눌러, 학생이 옛 앱에 더 쓰지 않게 해요.</li><li>옛 구글 시트에서 [파일 → 다운로드 → Microsoft Excel(.xlsx)]를 눌러요.</li><li>내려받은 파일을 여기에서 골라요.</li></ol>
    <input type="file" id="legacyFile" accept=".xlsx" aria-label="옛 시트 파일">${lg ? `<p class="small mt">고른 파일: <b>${esc(lg.name)}</b></p>` : ''}`);
  return head + pick + (lg ? previewCard(lg) + checkCard(lg) : '') + openCard(lg);
}

function previewCard(lg) {
  const kinds = Object.keys(KIND_LABEL), of = (k) => lg.data[k]?.length ?? 0;
  const rows = kinds.map((k) => {
    const bad = lg.problems.filter((p) => p.kind === k).length, skip = Object.entries(lg.skipped[k]).filter(([w]) => !w.startsWith('‘고친 점’'));
    return [esc(KIND_LABEL[k]), lg.total[k], `<b>${of(k)}</b>`, lg.dry?.[k] ?? 0, esc(skip.map(([w, n]) => `${w} ${n}`).join(' · ')) || '-', bad ? `<b class="u-co-warn">${bad}</b>` : 0];
  });
  const note = lg.skipped.reviews['‘고친 점’ 칸 (서평은 옮김)'], names = newTeachers(lg);
  const known = new Set([S.me.email, ...S.teachers.map((t) => t.email), ...lg.data.teachers.map((t) => t.id)]);
  const orphan = lg.data.rooms.filter((r) => !known.has(r.teacher));
  const list = (title, items, open) => (items.length ? `<details class="mt"${open ? ' open' : ''}><summary><b>${title} ${items.length}개</b></summary>${table(['시트', '줄', '칸', '까닭'], items.map((p) => [esc(p.sheet), p.row, esc(p.col) || '-', esc(p.why)]))}</details>` : '');
  return card(2, '미리 확인하고 옮기기', `<p class="small">${sum(lg.dry) ? '똑같이 옮겨 본 뒤 모두 되돌린 결과예요. <b>아직 아무것도 저장하지 않았어요.</b> 이미 옮긴 줄은 다시 옮기지 않아요.' : '이 파일에서 옮길 수 있는 줄은 모두 새 앱에 저장되어 있어요.'}</p>
    ${table(['자료', '시트의 줄', '옮길 줄', '이번에 새로 저장', '옮기지 않는 줄', '문제 있는 줄'], rows)}
    ${note ? `<p class="small muted mt">새 앱에 자리가 없는 ‘고친 점’ 칸(서평 ${note}편)은 옛 시트에만 남아요.</p>` : ''}
    ${list('옮기지 못하는 줄', lg.problems, true)}${list('옮기지만 살펴볼 칸', lg.checks, true)}
    ${names.length ? `<h4 class="mt">새로 등록할 교사</h4><p class="small muted">등록한 교사는 모든 학생의 글을 볼 수 있어요. 끄면 ‘사용 중지’로 등록해요.</p>${names.map((t) => `<label class="check"><input type="checkbox" class="legacy-t" data-id="${esc(t.id)}"${lg.off.has(t.id) ? '' : ' checked'}> ${esc(t.name)} <span class="muted small">${esc(t.id)}</span></label>`).join('')}` : ''}
    ${orphan.length ? `<p class="small u-co-warn mt">담당 교사가 새 앱에 없는 수업방: ${esc(orphan.map((r) => `${r.name} (${r.teacher})`).join(', '))}. 옮긴 뒤 ‘교사 관리’에서 초대해 주세요.</p>` : ''}
    <div class="btn-row mt">${sum(lg.dry) ? button('run', '옮기기') : '<span class="chip done-chip">새로 옮길 줄이 없어요</span>'}</div>`);
}

/** 수업방마다 서평·일지가 모두 있는지 */
function roomRows(lg, state) {
  const reviews = new Map(lg.data.reviews.map((r) => [r.id, r])), tally = (list, kind) => { const ok = list.filter((x) => !BAD[state.get(`${kind}|${x.id}`)]).length; return ok === list.length ? `${ok} / ${list.length} ✓` : `<b class="u-co-warn">${ok} / ${list.length}</b>`; };
  return [...lg.data.rooms, { id: null, name: '수업방 없이 쓴 글' }].map((m) => {
    const mine = lg.data.reviews.filter((r) => r.room === m.id), js = lg.data.journals.filter((j) => reviews.get(j.review).room === m.id);
    return [esc(m.name), new Set(mine.map((r) => r.email)).size, tally(mine, 'reviews'), tally(js, 'journals')];
  });
}
const badList = (lg) => lg.check.filter(([, , s]) => BAD[s]);
function checkCard(lg) {
  if (!lg.check) return card(3, '대조하기', `<p class="small">옮긴 뒤, 시트의 글과 새 앱에 저장된 글을 칸마다 비교해요.</p><div class="btn-row mt">${button('check', '대조하기', '')}</div>`);
  const bad = badList(lg), state = new Map(lg.check.map(([k, id, s]) => [`${k}|${id}`, s]));
  const kinds = Object.keys(KIND_LABEL).filter((k) => lg.data[k]).map((k) => {
    const n = (s) => lg.check.filter(([kind, , st]) => kind === k && st === s).length;
    return [esc(KIND_LABEL[k]), lg.data[k].length, n('same'), ...Object.keys(OTHER).map(n), Object.keys(BAD).reduce((a, s) => a + n(s), 0) || 0];
  });
  return card(3, '대조하기', `<p><span class="chip${bad.length ? ' req' : ' done-chip'}">${bad.length ? `맞지 않는 줄 ${bad.length}개` : '모두 맞아요'}</span></p>
    ${table(['수업방', '글을 쓴 학생', '서평 (새 앱 / 시트)', '독서 일지 (새 앱 / 시트)'], roomRows(lg, state))}
    ${table(['자료', '시트', '같음', ...Object.values(OTHER), '맞지 않음'], kinds)}
    ${bad.length ? `<details class="mt" open><summary><b>맞지 않는 줄</b></summary>${table(['자료', '옛 ID', '상태'], bad.map(([k, id, s]) => [esc(KIND_LABEL[k]), esc(id), BAD[s]]))}</details>` : ''}
    <div class="btn-row mt">${button('check', '다시 대조하기', '')}</div>`);
}

function openCard(lg) {
  const on = S.stage3Open;
  return card(4, '3단계 공개하기', `<p class="small">모둠 토의, 꼬리 질문, 짝에게 보내기를 학생과 교사에게 보여요. 이미 앱을 열어 둔 사람은 새로 고침하면 보여요.</p>
    <p><span class="chip${on ? ' done-chip' : ''}">${on ? '공개함' : '아직 관리자에게만 보여요'}</span></p>
    <div class="btn-row">${on ? button('close', '다시 숨기기', '') : button('open', '3단계 공개하기', lg?.check && !badList(lg).length ? 'primary' : '')}</div>`);
}

/* ───────── 할 일 ───────── */
export async function pickFile(file) {
  if (!file) return;
  S.lg = null;
  const parsed = convert(readXlsx(new Uint8Array(await file.arrayBuffer())), S.me.email);
  const lg = { ...parsed, name: file.name, off: new Set(), check: null };
  lg.dry = await api.importLegacy(payload(lg), true);
  S.lg = lg;
  if (S.view === 'legacy') render();
}
export function pickTeacher(t) { S.lg.off[t.checked ? 'delete' : 'add'](t.dataset.id); }

export const actions = {
  run: async () => {
    const lg = S.lg, n = lg.problems.length;
    if (!(await confirmBox(`서평 <b>${lg.dry.reviews ?? 0}편</b>과 일지 <b>${lg.dry.journals ?? 0}편</b>을 비롯해 모두 ${sum(lg.dry)}줄을 새 앱에 저장할까요?${n ? `<br><b>옮기지 못하는 ${n}줄은 빠져요.</b>` : ''}`, '옮기기'))) return;
    await api.importLegacy(payload(lg), false);
    toast('옮겼어요. 이제 하나씩 대조할게요.');
    lg.dry = {};
    S.teachers = await api.listTeachers();
    await actions.check();
  },
  check: async () => { const lg = S.lg; lg.check = await api.checkLegacy(payload(lg)); if (S.view === 'legacy') render(); },
  open: async () => {
    const lg = S.lg, bad = lg?.check ? badList(lg).length : 0;
    const warn = !lg?.check ? '<b>이번에 대조한 결과가 없어요.</b> 옮기기와 대조를 먼저 마치는 것이 좋아요.<br>' : bad ? `<b>대조에서 맞지 않는 줄이 ${bad}개 있어요.</b><br>` : '';
    if (!(await confirmBox(`${warn}3단계 기능을 모든 학생과 교사에게 공개할까요?`, '공개하기'))) return;
    await setOpen(true, '3단계를 공개했어요.');
  },
  close: async () => { if (await confirmBox('3단계 기능을 학생과 교사에게서 숨길까요? 쓴 글은 지워지지 않아요.', '숨기기')) await setOpen(false, '숨겼어요.'); },
};
async function setOpen(on, msg) {
  await api.setStage3(on);
  S.stage3Open = on;
  render();
  toast(msg);
}

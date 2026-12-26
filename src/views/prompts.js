// 교사: 제미나이 프롬프트와 교사 예시 고치기
import * as api from '../api.js';
import { QUESTIONS, SETTING_KINDS, SLOT_ORDER, STAGES } from '../content.js';
import { stageShort } from '../labels.js';
import { reload, render } from '../nav.js';
import { S } from '../state.js';
import { $, confirmBox, esc, fail, loadingBox, shortTime, toast } from '../ui.js';

/** 모둠 토의 예시는 갈래와 상관없이 문학 자료에 한 벌만 둠 */
const DISCUSS_EX = ['discussTopic', 'discussLine', 'discussSummary'];
export function exKeys(genre) {
  const keys = ['book'].concat(SLOT_ORDER);
  return (genre === 'literary' ? keys.concat(['plot5', 'plot6', 'charmap', 'conflictMap']) : keys).concat(['jSummary', 'journal'], genre === 'literary' && S.me.stage3 ? DISCUSS_EX : []);
}
export function exKeyLabel(genre, k) {
  if (k === 'book') return '예시 책 이름';
  const extra = { plot5: '[선택] 5단 구성', plot6: '[선택] 6줄 이야기', charmap: '[선택] 인물 관계도', conflictMap: '[선택] 갈등 정리',
    jSummary: '독서 일지 · 오늘 읽은 내용 예시', journal: '독서 일지 예시', discussTopic: '모둠 토의 · 내가 낼 논제 예시', discussLine: '모둠 토의 · 토의 기록 예시', discussSummary: '모둠 토의 · 모둠 정리 예시' };
  if (extra[k]) return extra[k];
  const st = STAGES.filter(x => x.slots.includes(k))[0];
  return (st ? stageShort(st) + ' · ' : '') + QUESTIONS[genre][k].title;
}
const setting = (scope, kind) => S.settings.find(s => s.roomId === scope && s.kind === kind);
export function promptScopeInfo() {
  const sc = S.pScope, kind = S.pKind;
  const kd = SETTING_KINDS.find(k => k.kind === kind);
  const def = setting('default', kind);
  const room = sc === 'default' ? null : S.rooms.find(r => r.id === sc);
  const ov = room ? setting(sc, kind) : undefined;
  const canEdit = sc === 'default' ? S.me.role === 'admin' : !!(room && room.canEdit);
  let cur, inherited, src;
  if (kd.type === 'prompt') {
    inherited = sc === 'default' ? kd.builtin : (def && def.value ? def.value : kd.builtin);
    cur = sc === 'default' ? (def && def.value ? def.value : kd.builtin) : (ov && ov.value ? ov.value : inherited);
  } else {
    const parse = row => { try { return row && row.value ? JSON.parse(row.value) : {}; } catch { return {}; } };
    inherited = Object.assign({}, kd.builtin, sc === 'default' ? {} : parse(def));
    cur = Object.assign({}, inherited, sc === 'default' ? parse(def) : parse(ov));
  }
  src = sc === 'default' ? (def ? 'edited' : 'builtin') : (ov ? 'room' : (def ? 'default' : 'builtin'));
  return { kd, def, room, ov, canEdit, cur, inherited, src, row: sc === 'default' ? def : ov };
}
export function promptsView() {
  const head = '<div class="page-head"><div><h1>프롬프트·예시</h1><p>제미나이에게 보내는 프롬프트와 학생이 보는 교사 예시를 고쳐요. <b>기본값</b>은 관리자가, <b>수업방 설정</b>은 그 방을 만든 선생님이 고칠 수 있어요. 수업방 설정이 없으면 기본값을 따라요.</p></div></div>';
  if (!S.settings || !S.rooms) return head + loadingBox();
  const I = promptScopeInfo();
  const scopes = '<div class="p-scopes"><button class="p-scope' + (S.pScope === 'default' ? ' on' : '') + '" data-act="pScope" data-v="default"><b>기본값</b><span class="muted small">모든 수업방' + (S.me.role === 'admin' ? '' : ' · 보기만') + '</span></button>' +
    S.rooms.filter(r => !r.archived).map(r => { const n = S.settings.filter(s => s.roomId === r.id).length; return '<button class="p-scope' + (S.pScope === r.id ? ' on' : '') + '" data-act="pScope" data-v="' + esc(r.id) + '"><b>' + esc(r.name) + '</b><span class="muted small">' + esc(r.school_year) + ' · ' + esc(r.teacher) + (r.canEdit ? '' : ' · 보기만') + (n ? ' · 따로 고침 ' + n : '') + '</span></button>'; }).join('') + '</div>';
  const kinds = '<div class="tabs">' + SETTING_KINDS.filter(k => S.me.stage3 || !k.kind.startsWith('discuss')).map(k => '<button data-act="pKind" data-v="' + k.kind + '" class="' + (S.pKind === k.kind ? 'on' : '') + '">' + esc(k.label) + '</button>').join('') + '</div>';
  const srcText = { builtin: '처음 기본값을 쓰고 있어요.', edited: '관리자가 고친 기본값을 쓰고 있어요.', default: '기본값을 따르고 있어요. 여기서 고치면 이 수업방에만 적용돼요.', room: '이 수업방만 따로 고친 내용을 쓰고 있어요.' }[I.src];
  const meta = I.row ? '<span class="muted small">마지막으로 고친 사람: ' + esc(I.row.updatedBy) + ' · ' + esc(shortTime(I.row.updatedAt)) + '</span>' : '';
  let body = '<p class="small u-m-12-0"><b>' + srcText + '</b> ' + meta + '</p>';
  if (I.kd.type === 'prompt') {
    const safety = I.kd.safety;
    body += '<details class="safety"><summary>고칠 수 없는 안전 규칙 보기 <span class="muted small">(고쳐 쓰지 않기, 대신 써 주지 않기, 맞춤법은 규칙만 알려 주기 등)</span></summary><pre>' + esc(safety) + '</pre></details>' +
      '<div class="field"><label>지도 방향 <span class="muted small">안전 규칙 뒤에 붙어서 제미나이에게 보내져요</span></label><textarea id="pText" rows="22" class="mono"' + (I.canEdit ? '' : ' readonly') + '>' + esc(I.cur) + '</textarea></div>';
  } else {
    const genre = S.pKind.split(':')[1];
    body += '<p class="muted small u-mb-10">학생이 질문마다 ‘예시 보기’를 누르면 보이는 글이에요. 쪽수는 (○쪽)으로 비워 두었어요. 칸을 비우면 그 질문에는 예시 버튼이 나오지 않아요.</p>' +
      exKeys(genre).map(k => '<div class="field"><label>' + esc(exKeyLabel(genre, k)) + '</label>' + (k === 'book' ? '<input type="text" data-exk="book" value="' + esc(I.cur.book || '') + '"' + (I.canEdit ? '' : ' readonly') + '>' : '<textarea data-exk="' + k + '" data-auto rows="3"' + (I.canEdit ? '' : ' readonly') + '>' + esc(I.cur[k] || '') + '</textarea>') + '</div>').join('');
  }
  if (I.canEdit) body += '<div class="btn-row p-save"><button class="btn primary" data-act="pSave">저장</button>' + (I.row ? '<button class="btn" data-act="pReset">' + (S.pScope === 'default' ? '처음 기본값으로 되돌리기' : '기본값 따르기 (이 방 설정 지우기)') + '</button>' : '') + '</div>';
  else body += '<p class="muted small">' + (S.pScope === 'default' ? '기본값은 관리자만 고칠 수 있어요.' : '이 수업방은 다른 선생님이 만든 방이라 보기만 할 수 있어요.') + '</p>';
  return head + '<div class="p-grid">' + scopes + '<div class="card">' + kinds + body + '</div></div>';
}

export const actions = {
  pScope: function (el) { S.pScope = el.dataset.v; render(); },
  pKind: function (el) { S.pKind = el.dataset.v; render(); },
  pSave: function (el) {
    const I = promptScopeInfo();
    let value;
    if (I.kd.type === 'prompt') value = $('#pText').value;
    else { const o = {}; document.querySelectorAll('[data-exk]').forEach(t => { o[t.dataset.exk] = t.value; }); value = JSON.stringify(o); }
    el.disabled = true;
    return api.saveSetting(S.pScope, S.pKind, value).then(reload).then(() => { toast('저장했어요. 학생이 서평이나 토의를 새로 열 때부터 적용돼요.'); }).catch(e => { el.disabled = false; fail(e); });
  },
  pReset: function () {
    confirmBox(S.pScope === 'default' ? '고친 기본값을 지우고 처음 기본값으로 되돌릴까요?' : '이 수업방에서 따로 고친 내용을 지우고 기본값을 따를까요?', '되돌리기', true).then(ok => {
      if (!ok) return;
      api.saveSetting(S.pScope, S.pKind, '').then(reload).then(() => { toast('되돌렸어요.'); }).catch(fail);
    });
  },
};

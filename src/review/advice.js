// 제미나이 조언: 프롬프트와 내 글을 복사해 제미나이에 붙여 넣고, 대화 정리를 다시 붙여 넣어 저장
import * as api from '../api.js';
import { BOOK_FIELDS, GENRE_LABEL, STAGES } from '../content.js';
import { jHasContent, trimS, visibleSlots } from '../progress.js';
import { S } from '../state.js';
import { $, ICON, autosizeAll, confirmBox, copyLong, esc, fail, setHtml, shortTime, swapHtml, toast } from '../ui.js';
import { flush } from './autosave.js';
import { Q, chipsLine, priorPaneInner } from './editor.js';
import { litText } from './literature.js';
import { myqLines } from './questions.js';

/* ───── 조언 상자 (탭과 떠 있는 창에서 함께 씀) ───── */
/** 대화 정리에서 ‘■ 생각을 넓히는 질문’ 3개를 골라내요 */
export function advQuestions(t) {
  const lines = String(t || '').split('\n');
  const at = lines.findIndex(l => /^\s*■\s*생각을 넓히는 질문/.test(l));
  if (at < 0) return null;
  const qs = [], rest = lines.slice(0, at);
  let k = at + 1;
  for (; k < lines.length; k++) {
    const l = lines[k].trim();
    if (/^■/.test(l) || l.indexOf('[조언 대화 정리 끝]') === 0) break;
    if (!l) continue;
    const m = /^(?:[①②③]|\d[.)]?)?\s*\[([^\]]+)\]\s*(.+)$/.exec(l);
    if (m) { const p = m[1].split(/[·・,]/).map(x => x.trim()); qs.push({ dir: p[0] || '', kind: p[1] || '', text: m[2].trim() }); }
    else if (qs.length) qs[qs.length - 1].text += ' ' + l;
    else qs.push({ dir: '', kind: '', text: l.replace(/^[①②③\d.)\s]+/, '') });
  }
  return { qs, rest: rest.concat(lines.slice(k)).join('\n') };
}
/** 저장한 조언 정리 보기: 질문 3개는 눈에 띄는 상자로 */
export function adviceView(t) {
  const q = advQuestions(t);
  if (!q || !q.qs.length) return '<div class="advice-text">' + adviceFormat(t) + '</div>';
  const DIR = { '깊게': 'deep', '넓게': 'wide', '나와 잇기': 'me' };
  return '<div class="adv-qbox"><div class="adv-qh">' + ICON.spark + ' 생각을 넓히는 질문 <span class="muted small">답을 생각해서 해당 활동이나 서평 완성하기에 더해 써 보세요.</span></div>' + q.qs.map((x, i) => '<div class="adv-q ' + (DIR[x.dir] || '') + '"><div class="adv-qtag"><span class="dir">' + (['①', '②', '③'][i] || '') + ' ' + esc(x.dir || '질문') + '</span>' + (x.kind ? '<span class="kind">' + esc(x.kind) + '</span>' : '') + '</div><p>' + esc(x.text) + '</p></div>').join('') + '</div><div class="advice-text">' + adviceFormat(q.rest) + '</div>';
}
export function adviceFormat(t) {
  return esc(t).split('\n').map(line => /^\s*\[[^\]]+\]\s*$/.test(line) ? '<span class="h">' + line.trim() + '</span>' : line).join('\n').replace(/<\/span>\n/g, '</span>');
}
/* ───── 제미나이 조언: 떠 있는 창 (서평 완성하기에서는 ‘이전 활동’ 위에 덮여요) ─────
 * ① 조언받을 단계 고르기 → ② 프롬프트와 내 글 복사 → ③ 제미나이와 5번까지 대화하고 ‘대화 끝’
 * → ④ [조언 대화 정리 시작]~[끝]을 붙여 넣어 저장 (칸은 하나, 새로 저장하면 바뀌어요) */
export const ADV_STAGES = [['journal', '독서 일지', '가장 최근에 쓴 일지'], ['fact', '1단계 사실적', '한눈에 줄거리, 명장면 등'], ['extra', '골라 쓰기', '내가 고른 활동, 내가 만든 질문'], ['final', '서평 완성하기', '맞춤법도 이 단계에서만 봐요']];
export const ADV_START = '[조언 대화 정리 시작]', ADV_END = '[조언 대화 정리 끝]';
export function advHas(k) {
  const r = S.review;
  if (k === 'journal') return (r.journals || []).some(jHasContent);
  if (k === 'fact') return STAGES[1].slots.some(s => trimS(r.answers[s])) || litText(r, 'fact').length > 0;
  if (k === 'extra') return STAGES.slice(2).some(st => visibleSlots(st, r).some(s => trimS(r.answers[s])) || litText(r, st.id).length > 0) || myqLines(r).some(q => trimS(q.answer));
  if (k === 'final') return !!trimS(r.finalReview);
  return false;
}
export function advDefault() {
  if (S.tab === 'journal') return 'journal';
  if (S.tab === 'final') return 'final';
  if (S.tab === 'write') return S.stage >= 2 ? 'extra' : 'fact';
  return 'fact';
}
export function advSel() {
  if (!S.advSel) { S.advSel = {}; const d = advDefault(); if (advHas(d)) S.advSel[d] = true; }
  return S.advSel;
}
export function advPanel(where) {
  const r = S.review, sel = advSel();
  const n = ADV_STAGES.filter(a => sel[a[0]] && advHas(a[0])).length;
  let h = '<div class="adv-step"><div class="adv-n">1</div><div class="u-fx-1 u-mw-0"><b>조언받을 단계 고르기</b><div class="adv-picks">' + ADV_STAGES.map(a => {
    const has = advHas(a[0]);
    return '<label class="check adv-pick' + (has ? '' : ' off') + '"><input type="checkbox" class="adv-k" value="' + a[0] + '"' + (sel[a[0]] && has ? ' checked' : '') + (has ? '' : ' disabled') + '><span><b>' + a[1] + '</b><br><span class="muted small">' + (has ? a[2] : '아직 쓴 내용이 없어요') + '</span></span></label>';
  }).join('') + '</div><p class="muted small u-m-4-0-0">제미나이는 고른 단계만 보고, 조언을 <b>4개까지</b> 해요. 맞춤법은 ‘서평 완성하기’를 골랐을 때만 봐요.</p></div></div>' +
    '<div class="adv-step"><div class="adv-n">2</div><div class="u-fx-1 u-mw-0"><b>프롬프트와 내 글 복사하고 제미나이 열기</b><div class="btn-row u-mt-6"><button class="btn gem adv-copy" data-act="copyBundle"' + (n ? '' : ' disabled') + '>' + ICON.spark + ' 복사하기</button><a class="btn" href="https://gemini.google.com/app" target="_blank" rel="noopener">제미나이 열기 ↗</a></div><p class="muted small u-m-4-0-0">제미나이 입력창에 붙여 넣고(Ctrl+V) 보내요. 이름은 들어가지 않아요.</p></div></div>' +
    '<div class="adv-step"><div class="adv-n">3</div><div class="u-fx-1 u-mw-0"><b>제미나이와 5번까지 대화하기</b><p class="small u-m-4-0-0">조언을 읽고 내 생각을 답해요. 마칠 때 꼭 <b class="adv-end">대화 끝</b>이라고 써요. 대화가 목록으로 정리되고, 앞으로 더 정리하면 좋을 점(2개까지)과 <b>생각을 넓히는 질문 3개</b>가 붙어요.</p></div></div>' +
    '<div class="adv-step"><div class="adv-n">4</div><div class="u-fx-1 u-mw-0"><b>정리한 내용 붙여 넣기</b><p class="muted small u-m-2-0-6">' + esc(ADV_START) + '부터 ' + esc(ADV_END) + '까지 복사해 붙여 넣어요. 칸은 하나라서, 새로 저장하면 이전 정리는 바뀌어요.</p>';
  if (r.advice && !S.adviceEdit[where]) {
    h += '<div class="adv-saved">' + adviceView(r.advice) + '</div><div class="advice-meta"><span>저장: ' + esc(shortTime(r.adviceAt)) + '</span><span class="btn-row"><button class="btn sm" data-act="repasteAdvice" data-where="' + where + '">새 정리 붙여 넣기</button><button class="btn sm danger" data-act="clearAdvice">지우기</button></span></div>';
  } else {
    h += '<textarea id="adv-' + where + '" rows="7" placeholder="' + esc(ADV_START) + ' 부터 ' + esc(ADV_END) + ' 까지 붙여 넣어요" class="u-mh-150"></textarea><div class="btn-row u-mt-8"><button class="btn gem" data-act="saveAdvice" data-where="' + where + '">정리 저장하기</button>' + (r.advice ? '<button class="btn" data-act="cancelAdvice" data-where="' + where + '">취소</button>' : '') + '</div>';
  }
  return h + '</div></div>';
}
export function refreshAdvice() {
  ['drawer', 'over'].forEach(w => { const el = document.getElementById('adviceBox-' + w); if (el) setHtml(el, advPanel(w)); });
  const fab = $('.fab'); if (fab) swapHtml(fab, fabHtml());
}
/** 붙여 넣은 글에서 [조언 대화 정리 시작]~[끝]만 골라요 */
export function advExtract(t) {
  const a = t.indexOf(ADV_START), b = t.indexOf(ADV_END);
  if (a >= 0 && b > a) return t.slice(a, b + ADV_END.length).trim();
  return null;
}

/** opt.sel: 넣을 단계를 직접 정할 때(내가 만든 질문 다듬기), opt.plain: 조언 안내 줄을 빼요 */
export function buildBundle(opt) {
  opt = opt || {};
  const r = S.review, q = Q(), sel = opt.sel || advSel();
  const picked = ADV_STAGES.filter(a => sel[a[0]] && advHas(a[0]));
  const L = [r.prompt, '', '--- 아래는 학생의 독서 기록입니다 ---', '[갈래] ' + GENRE_LABEL[r.genre]].concat(opt.plain ? [] : ['[조언받을 단계] ' + picked.map(a => a[1]).join(', ')]).concat(['[책 정보]']);
  BOOK_FIELDS.forEach(f => { if (String(r.book[f.key] || '').trim()) L.push('- ' + f.label + ': ' + r.book[f.key].trim()); });
  const stageBlock = (st, i) => {
    if (i > 1 && !visibleSlots(st, r).length && !litText(r, st.id).length) return;
    const body = [];
    st.slots.forEach(s => {
      const a = String(r.answers[s] || '').trim();
      if (a) { body.push('■ ' + q[s].title, '질문: ' + q[s].prompt, '답: ' + a); if (chipsLine(r, s)) body.push(chipsLine(r, s)); body.push(''); }
    });
    litText(r, st.id).forEach(x => { body.push(x); });
    if (body.length) { L.push('', '[' + st.name + ' - ' + st.tag + ']'); body.forEach(x => { L.push(x); }); }
  };
  if (sel.journal && advHas('journal')) {
    const j = (r.journals || []).filter(jHasContent).slice().sort((a, b) => (a.updatedAt || a.createdAt || '') < (b.updatedAt || b.createdAt || '') ? 1 : -1)[0];
    L.push('', '[독서 일지 - 가장 최근에 쓴 일지]');
    if (j.pages) L.push('읽은 쪽: ' + j.pages);
    [['summary', '오늘 읽은 내용'], ['quote', '인상 깊은 문장'], ['quoteWhy', '고른 이유'], ['learn', '새로 알게 된 것·든 생각'], ['feel', '느낀 점'], ['wonder', '궁금한 점']].forEach(k => { if (trimS(j[k[0]])) L.push(k[1] + ': ' + trimS(j[k[0]])); });
    if (j.qText) { const qa = j.qAnswer || {}; const v = Object.keys(qa).map(k => trimS(qa[k])).filter(Boolean); if (v.length) L.push('오늘의 질문(' + j.qText + '): ' + v.join(' / ')); }
  }
  if (sel.fact && advHas('fact')) stageBlock(STAGES[1], 1);
  if (sel.extra && advHas('extra')) {
    STAGES.forEach((st, i) => { if (i >= 2) stageBlock(st, i); });
    const mql = myqLines(r).filter(x => trimS(x.answer));
    if (mql.length) { L.push('', '[내가 만든 질문]'); mql.forEach(x => { L.push('■ 질문: ' + x.final + (x.tag ? ' (' + x.tag + ' 질문)' : ''), '답: ' + trimS(x.answer), ''); }); }
  }
  if (sel.final && advHas('final')) L.push('', opt.plain ? '[학생이 쓴 서평]' : '[완성한 서평]', (trimS(r.finalTitle) ? '제목: ' + trimS(r.finalTitle) + '\n' : '') + trimS(r.finalReview));
  if (!opt.plain) L.push('', '--- 위 [조언받을 단계]만 살펴보고, [대화 진행 방법]대로 첫 답을 해 주세요. ---');
  return L.join('\n');
}

export function fabHtml() {
  return '<button class="fab" data-act="toggleDrawer">' + ICON.spark + ' 제미나이 조언 <span class="cnt">' + (S.review && S.review.advice ? (S.drawer ? '닫기' : '보기') : '비어 있음') + '</span></button>';
}
export function advTabOk() { return S.tab === 'journal' || S.tab === 'write' || S.tab === 'final'; }
export function editorFloat() {
  if (!S.review) return '';
  const fab = advTabOk() ? fabHtml() : '';
  if (S.tab === 'final') return fab; // 서평 완성하기에서는 ‘이전 활동’ 칸 위에 덮여요
  return fab +
    '<aside class="drawer' + (S.drawer ? ' open' : '') + '" id="drawer"><div class="drawer-head"><strong>' + ICON.spark + ' 제미나이 조언</strong><button class="btn ghost sm" data-act="toggleDrawer">닫기 ✕</button></div>' +
    '<div class="drawer-body"><div id="adviceBox-drawer">' + advPanel('drawer') + '</div></div>' +
    '<div class="drawer-foot">조언을 보며 <b>내 글을 내 손으로</b> 고쳐 써 보세요. 고친 뒤 다시 조언을 받을 수 있어요.</div></aside>';
}

export const actions = {
  toggleDrawer: function () {
    S.drawer = !S.drawer;
    if (S.drawer) S.advSel = null; // 지금 보고 있는 단계로 다시 고르기
    if (S.tab === 'final') {
      const pp = $('#priorPane'); if (pp) { setHtml(pp, priorPaneInner()); autosizeAll(pp); }
      const f = $('.fab'); if (f) swapHtml(f, fabHtml());
      return;
    }
    const db = $('#adviceBox-drawer'); if (db && S.drawer) setHtml(db, advPanel('drawer'));
    const d = $('#drawer'); if (d) d.classList.toggle('open', S.drawer);
    document.body.classList.toggle('with-drawer', S.drawer);
    const fab = $('.fab'); if (fab) swapHtml(fab, fabHtml());
    if (S.drawer && !S.review.advice) setTimeout(() => { const t = $('#adv-drawer'); if (t) t.focus(); }, 250);
  },
  saveAdvice: function (el) {
    const where = el.dataset.where;
    const raw = ($('#adv-' + where) || {}).value || '';
    if (!raw.trim()) { toast('붙여 넣은 내용이 없어요.', true); return; }
    const go2 = text => {
      el.disabled = true;
      api.saveAdvice(S.review.id, text).then(res => {
        S.review.advice = res.advice; S.review.adviceAt = res.adviceAt; S.adviceEdit = { drawer: false, over: false };
        refreshAdvice(); toast('조언 정리를 저장했어요. 정리를 보며 내 글을 고쳐 써 보세요.');
      }).catch(e => { el.disabled = false; fail(e); });
    };
    const ex = advExtract(raw);
    if (ex) { go2(ex); return; }
    confirmBox('붙여 넣은 글에 <b>' + esc(ADV_START) + '</b>와 <b>' + esc(ADV_END) + '</b>가 없어요.<br><span class="small muted">제미나이에게 ‘대화 끝’이라고 쓰면 정리가 나와요. 그래도 붙여 넣은 그대로 저장할까요?</span>', '그대로 저장').then(ok => {
      if (!ok) return;
      if (S.tab === 'final' && !$('#adv-' + where)) { S.drawer = true; }
      go2(raw.trim());
    });
  },
  repasteAdvice: function (el) { S.adviceEdit[el.dataset.where] = true; refreshAdvice(); const t = $('#adv-' + el.dataset.where); if (t) t.focus(); },
  cancelAdvice: function (el) { S.adviceEdit[el.dataset.where] = false; refreshAdvice(); },
  clearAdvice: function () {
    confirmBox('저장한 제미나이 조언 정리를 지울까요? 지운 뒤에 새 정리를 붙여 넣을 수 있어요.', '지우기', true).then(ok => {
      if (!ok) return;
      api.clearAdvice(S.review.id).then(() => {
        S.review.advice = ''; S.review.adviceAt = ''; S.adviceEdit = { drawer: false, over: false };
        refreshAdvice(); toast('조언 정리를 지웠어요.');
      }).catch(fail);
    });
  },
  copyBundle: function () {
    flush();
    return copyLong(buildBundle(), '복사했어요! 제미나이 입력창에 붙여 넣으세요.');
  },
};

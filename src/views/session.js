// 토의 화면: 글 모으기 → 제미나이에 보낼 글 → 답 붙여넣기 → 기록과 모둠 정리. 몇 초마다 바뀐 부분만 새로 그림
import * as api from '../api.js';
import { GENRE_LABEL, STAGES } from '../content.js';
import { go, render } from '../nav.js';
import { jHasContent, trimS } from '../progress.js';
import { adviceFormat } from '../review/advice.js';
import { peerAnswer, slotTitle } from '../review/tails.js';
import { S } from '../state.js';
import { $, ICON, autosize, closeModal, confirmBox, copyLong, esc, keepHtml, loadingBox, openModal, shortTime, toast } from '../ui.js';
import { removeSession } from './groups.js';

const POLL_MS = 4000;
const br = (t) => esc(t).replace(/\n/g, '<br>');

/* ───────── 공유한 글 ───────── */
const qaValues = (j) => Object.values(j.qAnswer ?? {}).map(trimS).filter(Boolean);
function journalLines(j) {
  const L = [['오늘 읽은 내용', j.summary], [`인상 깊은 문장${trimS(j.quotePage) ? `(${j.quotePage}쪽)` : ''}`, j.quote && j.quote + (trimS(j.quoteWhy) ? ` / 고른 이유: ${j.quoteWhy}` : '')],
    ['새롭게 알게 된 것·새로 든 생각', j.learn], ['느낀 점', j.feel], ['궁금한 점', j.wonder], [`오늘의 질문(${j.qText})`, qaValues(j).join(' / ')]];
  return L.filter(([, v]) => trimS(v));
}
const slotsOf = (h) => STAGES.slice(1).flatMap((st) => st.slots.filter((s) => h.answers[s]).map((s) => [st, s]));
/** 제미나이에 보낼 글 */
function shareText(h) {
  if (h.kind === 'journal') return [`[독서 일지] 『${trimS(h.title) || '제목 없음'}』${trimS(h.pages) ? ` (${h.pages}쪽)` : ''}`, ...journalLines(h).map(([k, v]) => `${k}: ${v}`)].join('\n');
  return [`[서평 기록] 『${trimS(h.title) || '제목 없음'}』${trimS(h.author) ? ` · ${h.author}` : ''} (${GENRE_LABEL[h.genre]})`,
    ...slotsOf(h).map(([st, s]) => `${st.name} · ${slotTitle(h.genre, s)}: ${h.answers[s]}`), ...h.myqs.map((q) => `내가 만든 질문 · ${q.q}: ${q.a}`),
    ...(trimS(h.finalText) ? [`서평 글${trimS(h.finalTitle) ? `(${h.finalTitle})` : ''}:\n${h.finalText}`] : [])].join('\n');
}
/** 화면에 보여 줄 글. 친구가 공유한 서평은 답마다 꼬리 질문을 달 수 있음 */
function shareHtml(m, canAsk) {
  const h = m.share, item = (t, body) => `<div class="peer"><div class="peer-h"><b>${esc(t)}</b></div>${body}</div>`, plain = (t) => `<div class="peer-a">${esc(t)}</div>`;
  const body = h.kind === 'journal' ? journalLines(h).map(([k, v]) => item(k, plain(v))).join('')
    : slotsOf(h).map(([, s]) => item(slotTitle(h.genre, s), peerAnswer(h, s, canAsk && !m.isMe))).join('') + h.myqs.map((q) => item(`내가 만든 질문 · ${q.q}`, plain(q.a))).join('') + (trimS(h.finalText) ? item(`서평 글${trimS(h.finalTitle) ? ` · ${h.finalTitle}` : ''}`, plain(h.finalText)) : '');
  return body || '<p class="muted small">아직 쓴 내용이 없어요.</p>';
}
/** 같은 책인가? 직접 고르지 않았으면 공유한 책 제목으로 판단 */
function bookModeOf(X) {
  const titles = X.members.filter((m) => m.share).map((m) => trimS(m.share.title).replace(/\s+/g, '').toLowerCase());
  const auto = titles.length < 2 ? '' : titles.every((t) => t && t === titles[0]) ? 'same' : 'diff';
  return { auto, mode: X.bookMode === 'auto' ? auto || 'same' : X.bookMode };
}
function bundle(X) {
  const shared = X.members.filter((m) => m.share), same = bookModeOf(X).mode === 'same', topics = shared.filter((m) => trimS(m.share.topic));
  return [S.sessSet.prompt(same ? 'discussSame' : 'discussDiff'), '', '--- 아래는 모둠 학생들의 기록입니다 ---', `[책] ${same ? '모둠 학생들이 같은 책을 읽었습니다.' : '학생들이 서로 다른 책을 읽었습니다.'}`,
    ...shared.flatMap((m) => ['', `[학생 ${m.letter}]`, shareText(m.share)]),
    ...(topics.length ? ['', '[학생이 낸 논제]', ...topics.map((m) => `- 학생 ${m.letter}: ${trimS(m.share.topic)}`)] : [])].join('\n');
}

/* ───────── 부분마다 그리기 (바뀐 부분만 다시 그림) ───────── */
const example = (key) => {
  const text = S.sessSet?.examples('examples:literary')[key];
  return text ? `<details class="sess-ex" data-keep="ex-${key}"><summary class="small">교사 예시 보기</summary><div class="ex-box"><div class="ex-text">${esc(text)}</div><p class="muted small">쓰는 방법을 참고하는 예시예요. 그대로 따라 쓰지 말고, 내 책과 내 생각으로 써요.</p></div></details>` : '';
};
const sharedCount = (X) => X.members.filter((m) => m.share).length;
const PARTS = {
  mine: (X) => {
    const my = X.members.find((m) => m.isMe)?.share, { items, topics } = S.sessMine;
    return `<div class="field"><label for="shItem">나눌 글</label><select id="shItem">${items.length ? items.map((it) => `<option value="${it.kind}|${esc(it.id)}"${my?.refId === it.id ? ' selected' : ''}>${esc(it.label)}</option>`).join('') : '<option value="">나눌 글이 없어요. 먼저 서평이나 일지를 써요.</option>'}</select></div>
    <div class="field"><label for="shTopic">내가 낼 논제 <span class="muted small">모둠이 함께 이야기하고 싶은 질문 (선택)</span></label><textarea id="shTopic" data-keep="shTopic" rows="2" data-auto maxlength="1000" placeholder="예: 윤재가 곤이를 찾아간 것은 용기였을까, 무모함이었을까?">${esc(my?.topic)}</textarea>${example('discussTopic')}
    ${topics.length ? `<div class="starter-row"><span class="muted small">내 일지에서:</span>${topics.map((t) => `<button type="button" class="chip tag" data-act="topicPick" data-t="${esc(t)}">${esc(t.length > 40 ? `${t.slice(0, 40)}…` : t)}</button>`).join('')}</div>` : ''}</div>
    <p class="share-note small"><b>모둠 친구와 선생님이 이 글을 볼 수 있어요.</b> 고치면 고친 글이 보여요. 서평을 고르면 활동 답, 내가 만든 질문, 서평 글이 보이고, 제미나이 조언과 선생님 피드백은 보이지 않아요.</p>
    <div class="btn-row"><button class="btn primary" data-act="shSave"${items.length ? '' : ' disabled'}>${my ? '다시 공유하기' : '모둠에 공유하기'}</button>${my ? `<button class="btn" data-act="shStop">공유 취소</button><span class="muted small">공유함 · ${esc(shortTime(my.at))}</span>` : ''}</div>`;
  },
  // 닫힌 토의방에서도 공유는 거둘 수 있음
  closed: (X) => (X.closed ? `<div class="room-banner none"><span><b>닫힌 토의방이에요.</b> 기록을 보기만 할 수 있어요.</span>${S.me.role === 'student' && X.members.find((m) => m.isMe)?.share ? '<button class="btn sm" data-act="shStop">내 글 공유 취소</button>' : ''}</div>` : ''),
  count: (X) => `${sharedCount(X)} / ${X.members.length}명`,
  shared: (X) => X.members.map((m) => {
    const h = m.share;
    return `<div class="sh-card${h ? '' : ' empty'}"><div class="sh-h"><span class="letter">${m.letter}</span><b>${esc(m.label)}</b>${m.isMe ? '<span class="chip opt">나</span>' : ''}${h ? `<span class="chip">${h.kind === 'journal' ? `독서 일지${trimS(h.pages) ? ` · ${esc(h.pages)}쪽` : ''}` : '서평 기록'}</span><span class="muted small">『${esc(trimS(h.title) || '제목 없음')}』</span>` : '<span class="muted small">아직 공유하지 않았어요</span>'}</div>
    ${h ? `${trimS(h.topic) ? `<div class="sh-topic"><span class="chip opt">낸 논제</span> ${esc(h.topic)}</div>` : ''}<details data-keep="sh-${esc(m.id)}"><summary class="small">공유한 글 보기${h.tails?.length ? ` · 꼬리 질문 ${h.tails.length}` : ''}</summary><div class="sh-body">${shareHtml(m, X.canWrite)}</div></details>` : ''}</div>`;
  }).join(''),
  gemini: (X) => {
    const { auto, mode } = bookModeOf(X), n = sharedCount(X);
    return `<p class="small">책: <b>${mode === 'same' ? '같은 책' : '다른 책'}</b> <span class="muted">${X.bookMode === 'auto' ? `(책 제목으로 자동 판단${auto ? '' : ' · 두 명 이상 공유하면 판단해요'})` : '(직접 고름)'}</span></p>
    ${X.canWrite ? `<div class="btn-row u-mb-10">${[['auto', '자동'], ['same', '같은 책'], ['diff', '다른 책']].map(([v, t]) => `<button class="btn sm${X.bookMode === v ? ' primary' : ''}" data-act="sessMode" data-v="${v}">${t}</button>`).join('')}</div>` : ''}
    <p class="muted small">이름은 빼고 ‘학생 A, 학생 B’처럼 보내요. 같은 책이면 서로 다르게 읽은 점에서, 다른 책이면 공통 주제에서 논제를 만들어 달라고 해요.</p>
    <div class="btn-row"><button class="btn gem" data-act="sessCopy"${n ? '' : ' disabled'}>${ICON.spark} 제미나이에 보낼 글 복사</button><a class="btn" href="https://gemini.google.com/app" target="_blank" rel="noopener">제미나이 열기 ↗</a></div>
    ${n ? `<details data-keep="preview"><summary class="small">보낼 글 미리보기</summary><pre class="bundle">${esc(bundle(X))}</pre></details>` : ''}`;
  },
  advice: (X) => {
    if (X.advice && !S.sessAdvEdit) return `<div class="advice-text">${adviceFormat(X.advice)}</div><p class="muted small u-mt-6">${esc(X.adviceBy)} · ${esc(shortTime(X.adviceAt))}</p>${X.canWrite ? '<button class="btn sm" data-act="sessAdvEdit">다시 붙여넣기</button>' : ''}`;
    if (!X.canWrite) return '<p class="muted small">아직 붙여 넣은 답이 없어요.</p>';
    return `<textarea id="sessAdv" data-keep="sessAdv" rows="6" maxlength="45000" aria-label="제미나이 답" placeholder="제미나이의 답을 복사해 붙여 넣어요">${esc(S.sessAdvEdit ? X.advice : '')}</textarea><div class="btn-row u-mt-8"><button class="btn primary" data-act="sessAdvSave">답 저장</button>${S.sessAdvEdit ? '<button class="btn" data-act="sessAdvCancel">취소</button>' : ''}</div>`;
  },
  lines: (X) => (X.lines.length ? X.lines.map((l) => `<div class="line"><b>${esc(l.author)}</b> <span class="muted small">${esc(shortTime(l.at))}</span>${(l.mine && X.canWrite) || X.canModerate ? ` <button class="btn ghost sm" data-act="lineDel" data-id="${esc(l.id)}">지우기</button>` : ''}<p>${br(l.text)}</p></div>`).join('') : '<p class="muted small">아직 기록이 없어요. 토의하면서 나온 생각을 한 사람씩 남겨요.</p>'),
  summary: (X) => {
    const saved = X.summary ? `<div class="sum-card"><div class="sum-h"><span class="chip ok">저장된 모둠 정리</span><span class="muted small">${esc(X.summaryBy)} · ${esc(shortTime(X.summaryAt))}</span></div><div class="sum-text">${br(X.summary)}</div></div>`
      : `<p class="muted small">아직 저장된 정리가 없어요.${X.canWrite ? ' 한 사람이 대표로 정리해서 저장하면 모둠원 모두에게 보여요.' : ''}</p>`;
    if (!X.canWrite) return saved;
    if (X.summary && !S.sumEdit) return `${saved}<div class="btn-row u-mt-8"><button class="btn sm" data-act="sumEdit">정리 고치기</button></div>`;
    return `${saved}<textarea id="sessSum" rows="5" data-auto maxlength="20000" aria-label="모둠 정리" placeholder="예: 우리 모둠은 ‘…’ 논제를 골랐다. 가온은 …, 나래는 …라고 생각했다. 함께 내린 생각은 …">${esc(S.sumDraft ?? X.summary)}</textarea>
    <div class="btn-row u-mt-6"><button class="btn primary sm" data-act="sumSave">정리 저장</button>${X.summary ? '<button class="btn sm" data-act="sumCancel">취소</button>' : ''}<span class="muted small">저장하면 위에 ‘저장된 모둠 정리’로 보여요.</span></div>`;
  },
};
const part = (name, cls = '') => `<div data-part="${name}"${cls ? ` class="${cls}"` : ''}>${PARTS[name](S.sess)}</div>`;
function redraw(...names) {
  names.forEach((n) => { const el = $(`[data-part=${n}]`); if (el) keepHtml(el, PARTS[n](S.sess)); });
}

export function sessionView() {
  const X = S.sess, student = S.me.role === 'student';
  const back = student ? '<button class="btn ghost sm back" data-act="nav" data-view="groups">← 모둠 토의</button>' : `<button class="btn ghost sm back" data-act="backTG">← ${S.sessFrom ? '학생 모아 보기' : '토의방 목록'}</button>`;
  if (!X) return `<div class="page-head"><div>${back}</div></div>${loadingBox()}`;
  let no = 0;
  const card = (title, body) => `<div class="card step-card"><div class="step-num">${++no}</div><div class="u-mw-0"><h3>${title}</h3>${body}</div></div>`;
  return `<div class="page-head"><div>${back}<h1>${esc(X.title)} <span class="muted sub-year">${esc(X.room.name)} · ${esc(X.groupName)}</span></h1></div><div class="btn-row">${X.canDelete ? '<button class="btn ghost danger-text" data-act="sessDelHere">이 토의 지우기</button>' : ''}<button class="btn" data-act="sessRefresh">새로 고침</button></div></div>
  ${part('closed')}<div class="steps">${X.canWrite ? card('내 글 고르고 논제 내기', `<p class="muted small">모둠과 나눌 서평이나 독서 일지를 하나 골라요. 다시 고르면 바뀌어요.</p>${part('mine')}`) : ''}
  ${card(`모둠이 모은 글 <span class="muted small" data-part="count">${PARTS.count(X)}</span>`, `<p class="muted small">모둠원이 공유하면 몇 초 안에 저절로 모여요. 친구의 답을 읽고 꼬리 질문을 달아 보세요.</p>${part('shared', 'sh-grid')}`)}
  ${card('제미나이에게 정리와 논제 받기', part('gemini'))}
  ${card('제미나이 답', part('advice'))}
  ${card('토의 기록', `<p class="muted small">제미나이가 정리한 내용과 논제를 보며 토의하고, 나온 생각을 한 사람씩 남겨요.</p>${example('discussLine')}${part('lines', 'lines')}
  ${X.canWrite ? `<div class="inline-fields u-mt-8"><textarea id="lineText" rows="2" data-auto maxlength="3000" aria-label="토의 기록" placeholder="토의에서 내가 한 말, 친구 말에 대한 내 생각" class="u-fx-1">${esc(S.sessDraft?.id === X.id ? S.sessDraft.line : '')}</textarea><button class="btn primary" data-act="lineAdd">남기기</button></div>` : ''}
  <div class="field u-mt-14"><h4>모둠 정리 <span class="muted small">고른 논제, 서로 다른 생각, 모둠이 함께 내린 생각 (한 사람이 대표로 정리해요)</span></h4>${example('discussSummary')}<div id="sumNote"></div>${part('summary')}</div>`)}</div>`;
}

/* ───────── 불러오기와 새로 고침 ───────── */
/** 화면을 열 때: 토의, 프롬프트·예시, 내가 나눌 글 */
export async function loadSession() {
  const id = S.sessId, X = await api.getSession(S.me, id);
  if (!X) return gone;
  const [sessSet, mine] = await Promise.all([api.loadSettings(X.room.id), X.canWrite ? api.shareItems(S.me) : { reviews: [], journals: [] }]);
  const d = X.canWrite && S.sessDraft?.id === id ? S.sessDraft : null; // 다른 화면에 다녀와도 쓰던 글이 남게
  return { sess: X, sessSet, sessMine: myItems(mine), sumEdit: !!d?.sum, sumDraft: d?.sum || null, sumBase: d?.sum ? d.base : X.summaryRev, sessAdvEdit: false };
}
function myItems({ reviews, journals }) {
  const list = journals.filter(jHasContent);
  const items = [...reviews.map((r) => ({ kind: 'review', id: r.id, at: r.updatedAt, label: `서평 · 『${trimS(r.title) || '제목 없음'}』` })),
    ...list.map((j) => ({ kind: 'journal', id: j.entryId, at: j.updatedAt, label: `일지 · 『${trimS(j.title) || '제목 없음'}』 ${trimS(j.pages) ? `${j.pages}쪽 ` : ''}${shortTime(j.createdAt).slice(0, 5)}` }))].sort((a, b) => (a.at < b.at ? 1 : -1));
  // 일지에 쓴 질문은 논제 후보
  const topics = list.flatMap((j) => [...(j.qKind === 'discuss' ? [j.qAnswer.p0, j.qAnswer.p1] : []), j.qKind === 'keywords' ? j.qAnswer.question : '', j.wonder]).map(trimS).filter(Boolean);
  return { items, topics: [...new Set(topics)].slice(0, 8) };
}
function gone() {
  if (S.view !== 'session') return;
  toast('이 토의가 지워졌거나 토의방에서 빠졌어요. 목록으로 돌아가요.', true);
  backToList();
}
const backToList = () => (S.sessFrom ? go('student', { id: S.sessFrom }) : S.me.role === 'student' ? go('groups') : S.tgRoom || S.sess ? go('tgroups', { roomId: S.sess?.room.id ?? S.tgRoom }) : go('rooms'));

const typing = (name) => { const a = document.activeElement; return /^(INPUT|TEXTAREA|SELECT)$/.test(a?.tagName) && $(`[data-part=${name}]`)?.contains(a); };
/** 토의를 새로 받아 바뀐 부분만 다시 그림. 글을 쓰고 있는 부분은 건드리지 않고 다음 번에 다시 시도 */
export async function refreshSession() {
  const id = S.sessId, session = S.session, no = S.sessNo = (S.sessNo ?? 0) + 1;
  const X = await api.getSession(S.me, id);
  if (session !== S.session || S.view !== 'session' || S.sessId !== id || no !== S.sessNo || !S.sess) return;
  if (!X) { gone(); return; }
  const old = S.sess, differs = (...keys) => keys.some((k) => JSON.stringify(old[k]) !== JSON.stringify(X[k]));
  S.sess = X;
  if (old.canWrite !== X.canWrite) { S.sumEdit = false; S.sumDraft = null; if (!X.closed && X.canWrite) S.sessMine = myItems(await api.shareItems(S.me)); render(); if (X.closed) toast('토의방이 닫혔어요. 기록은 계속 볼 수 있어요.'); return; }
  let wait = false;
  const draw = (...names) => names.forEach((n) => { if (typing(n)) wait = true; else redraw(n); });
  if (differs('members', 'bookMode', 'closed')) { redraw('count'); draw('closed', 'shared', 'gemini'); }
  const mineOf = (s) => JSON.stringify(s.members.find((m) => m.isMe)?.share ?? null);
  if (mineOf(old) !== mineOf(X)) draw('mine');
  if (differs('lines')) draw('lines');
  if (differs('advice', 'adviceAt') && !S.sessAdvEdit && !trimS($('#sessAdv')?.value)) draw('advice');
  if (old.summaryRev !== X.summaryRev) {
    const box = $('#sessSum');
    if (box && trimS(box.value) && trimS(box.value) !== trimS(old.summary)) $('#sumNote').innerHTML = `<div class="sum-note">${esc(X.summaryBy)} 님이 방금 모둠 정리를 저장했어요. 내가 쓰던 정리를 저장하면 어느 쪽을 남길지 물어봐요. <button class="btn sm" data-act="sumTakeNew">친구 정리 보기</button></div>`;
    else showSummary();
  }
  if (wait) S.sess.ver = ''; // 못 그린 부분이 있으니 다음 확인 때 다시 받음
  if (wait) Object.assign(S.sess, { members: old.members, lines: typing('lines') ? old.lines : X.lines });
}
/** 저장하지 않은 토의 기록·모둠 정리 */
export function unsavedSession() {
  if (S.view !== 'session' || !S.sess?.canWrite) return null;
  const line = trimS($('#lineText')?.value), sum = trimS($('#sessSum')?.value), changed = sum && sum !== trimS(S.sess.summary);
  return line || changed ? { id: S.sess.id, line, sum: changed ? sum : '', base: S.sumBase } : null;
}
/** 저장된 정리를 보여 줌 (쓰던 글은 버림) */
function showSummary() {
  Object.assign(S, { sumEdit: false, sumDraft: null, sumBase: S.sess.summaryRev });
  $('#sumNote').innerHTML = '';
  redraw('summary');
}

/** 몇 초마다 ‘바뀌었는지’만 묻고, 바뀌었을 때만 토의 전체를 받음 */
export function startPoll() {
  clearInterval(S.sessTimer);
  let busy = false;
  S.sessTimer = setInterval(async () => {
    if (S.view !== 'session') { clearInterval(S.sessTimer); return; }
    if (busy || document.hidden || !S.sess) return;
    busy = true;
    try { if ((await api.sessionVersion(S.sess.id)) !== S.sess?.ver) await refreshSession(); } catch { /* 인터넷이 끊겨도 조용히 다음 번에 다시 확인 */ } finally { busy = false; }
  }, POLL_MS);
}

export const actions = {
  backTG: () => backToList(),
  sessRefresh: () => refreshSession(),
  sessDelHere: async () => { if (await removeSession(S.sess.id, S.sess.title)) backToList(); },
  topicPick: (el) => { const t = $('#shTopic'); t.value = el.dataset.t; autosize(t); },
  shSave: async () => {
    const [kind, id] = $('#shItem').value.split('|');
    if (!id) { toast('나눌 글을 골라 주세요.', true); return; }
    await api.shareToSession(S.sess.id, kind, id, $('#shTopic').value);
    await refreshSession();
    toast('모둠에 공유했어요.');
  },
  shStop: async () => {
    if (!(await confirmBox('공유를 취소할까요?<br><span class="small muted">모둠 친구 화면에서 내 글과 논제가 사라져요. 내 서평과 일지, 받은 꼬리 질문은 그대로 남아요.</span>', '공유 취소'))) return;
    await api.unshare(S.sess.id);
    await refreshSession();
    toast('공유를 취소했어요.');
  },
  sessMode: async (el) => { await api.setSessionMode(S.sess.id, el.dataset.v); await refreshSession(); },
  sessCopy: () => copyLong(bundle(S.sess), '복사했어요! 제미나이 입력창에 붙여 넣으세요.'),
  sessAdvEdit: () => { S.sessAdvEdit = true; redraw('advice'); $('#sessAdv').focus(); },
  sessAdvCancel: () => { S.sessAdvEdit = false; $('#sessAdv').value = $('#sessAdv').defaultValue; redraw('advice'); },
  sessAdvSave: async () => {
    const t = $('#sessAdv');
    if (!trimS(t.value)) { toast('붙여 넣은 답이 없어요.', true); return; }
    if (S.sess.advice && !S.sessAdvEdit && !(await confirmBox('친구가 먼저 답을 붙여 넣었어요. 내가 붙여 넣은 답으로 바꿀까요?', '바꾸기'))) return;
    await api.saveSessionAdvice(S.sess.id, t.value);
    S.sessAdvEdit = false;
    t.value = '';
    await refreshSession();
    redraw('advice');
    toast('제미나이 답을 저장했어요. 모둠원 모두에게 보여요.');
  },
  lineAdd: async () => {
    const t = $('#lineText');
    if (!trimS(t.value)) { toast('내용을 써 주세요.', true); return; }
    await api.addLine(S.sess.id, t.value);
    t.value = '';
    autosize(t);
    await refreshSession();
  },
  lineDel: async (el) => {
    if (!(await confirmBox('이 토의 기록을 지울까요?', '지우기', true))) return;
    await api.deleteLine(el.dataset.id);
    await refreshSession();
  },
  sumEdit: () => { Object.assign(S, { sumEdit: true, sumDraft: null, sumBase: S.sess.summaryRev }); redraw('summary'); $('#sessSum').focus(); },
  sumCancel: () => showSummary(),
  sumTakeNew: () => showSummary(),
  sumSave: () => saveSummary($('#sessSum').value, S.sumBase),
  sumTake: () => { closeModal(); showSummary(); },
  sumForce: async () => { const text = S.sumMine; closeModal(); await saveSummary(text, S.sess.summaryRev); },
};
async function saveSummary(text, base) {
  if (!trimS(text)) { toast('정리할 내용을 써 주세요.', true); return; }
  const ok = await api.saveSessionSummary(S.sess.id, text, base);
  if (!ok) {
    S.sumMine = text;
    await refreshSession();
    openModal(`<div class="modal-head"><h3>다른 모둠원이 먼저 정리를 저장했어요</h3></div><div class="modal-body"><p class="small">${esc(S.sess.summaryBy)} · ${esc(shortTime(S.sess.summaryAt))}</p><div class="advice-text">${br(S.sess.summary)}</div><p class="small u-mt-10">내가 쓴 정리:</p><div class="advice-text">${br(text)}</div></div><div class="modal-foot"><button class="btn" data-act="sumTake">친구 정리 그대로 두기</button><button class="btn primary" data-act="sumForce">내 정리로 바꾸기</button></div>`, { mid: true });
    return;
  }
  $('#sessSum').value = ''; // 저장한 글이므로 '쓰던 글'로 보지 않게
  await refreshSession();
  showSummary();
  toast('모둠 정리를 저장했어요. 모둠원 모두에게 보여요.');
}

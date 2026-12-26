// 구글 문서로 복사: 책 정보, 활동 기록(표), 조언, 서평을 한 문서로. 화면에 그리지 않고 클립보드에 바로 넣습니다.
import { BOOK_FIELDS, GENRE_LABEL, STAGES } from '../content.js';
import { trimS, visibleSlots } from '../progress.js';
import { S } from '../state.js';
import { copyLong, esc, openModal, toast } from '../ui.js';
import { flush } from './autosave.js';
import { Q, chipsLine } from './editor.js';
import { cmPngData, litDocHtml, litText } from './literature.js';
import { myqLines } from './questions.js';

export function paras(t, style) {
  const parts = String(t || '').trim().split(/\n\s*\n/);
  return parts.map(p => '<p style="' + (style || '') + '">' + esc(p.trim()).replace(/\n/g, '<br>') + '</p>').join('');
}
export function buildDocHtml(png) {
  const r = S.review, q = Q(), p = S.me.profile;
  const td = 'border:1px solid #9aa3ae;padding:6px 9px;vertical-align:top;font-size:10.5pt;';
  const th = td + 'background:#e3eee8;font-weight:bold;';
  const sth = td + 'font-weight:bold;';
  const tbl = 'border-collapse:collapse;width:100%;margin:4px 0 14px;';
  const h2 = 'font-size:14pt;margin:18px 0 6px;color:#1f5c4d;';
  const today = new Date();
  const date = today.getFullYear() + '. ' + (today.getMonth() + 1) + '. ' + today.getDate() + '.';
  let h = '<div style="font-family:Arial,sans-serif;line-height:1.6;">';
  h += '<h1 style="font-size:20pt;margin:0 0 4px;">『' + esc(r.book.title || '제목 없는 책') + '』 서평</h1>';
  h += '<p style="color:#555;margin:0 0 10px;">(' + esc(p.cohort) + ')기 ' + esc(p.class_no) + '반 ' + esc(p.number) + '번 ' + esc(p.name) + ' · ' + esc(GENRE_LABEL[r.genre]) + ' · 서평 · ' + date + '</p>';
  h += '<h2 style="' + h2 + '">1. 책 정보</h2><table style="' + tbl + '"><tbody>';
  BOOK_FIELDS.forEach(f => {
    h += '<tr><td style="' + th + 'width:22%;">' + esc(f.label) + '</td><td style="' + td + '">' + (esc(r.book[f.key]).replace(/\n/g, '<br>') || '-') + '</td></tr>';
  });
  h += '</tbody></table>';
  h += '<h2 style="' + h2 + '">2. 독서 활동 기록</h2><table style="' + tbl + '"><thead><tr><th style="' + th + 'width:15%;">단계</th><th style="' + th + 'width:22%;">질문</th><th style="' + th + '">나의 기록</th></tr></thead><tbody>';
  STAGES.slice(1).forEach(st => {
    const items = visibleSlots(st, r);
    items.forEach((s, i) => {
      const a = String(r.answers[s] || '').trim();
      h += '<tr>' + (i === 0 ? '<td style="' + sth + '" rowspan="' + items.length + '">' + esc(st.name) + '<br><span style="font-weight:normal;color:#666;">' + esc(st.tag) + '</span></td>' : '') +
        '<td style="' + td + '"><b>' + esc(q[s].title) + '</b><br><span style="color:#666;font-size:9.5pt;">' + esc(q[s].prompt) + '</span></td>' +
        '<td style="' + td + '">' + (a ? esc(a).replace(/\n/g, '<br>') : '<span style="color:#999;">(쓰지 않음)</span>') + (chipsLine(r, s) ? '<br><span style="color:#666;font-size:9.5pt;">' + esc(chipsLine(r, s)) + '</span>' : '') + '</td></tr>';
    });
  });
  h += '</tbody></table>';
  h += litDocHtml(r, png, td, th, tbl, 'font-size:12pt;margin:12px 0 4px;');
  const mqd = myqLines(r).filter(q => trimS(q.answer));
  if (mqd.length) h += '<h3 style="font-size:12pt;margin:12px 0 4px;">내가 만든 질문</h3><table style="' + tbl + '"><tbody>' + mqd.map(q => '<tr><td style="' + th + 'width:30%;">' + esc(q.final) + '</td><td style="' + td + '">' + esc(q.answer).replace(/\n/g, '<br>') + '</td></tr>').join('') + '</tbody></table>';
  h += '<h2 style="' + h2 + '">3. 제미나이 조언</h2>';
  h += r.advice ? '<div style="border-left:4px solid #4f46e5;padding:2px 12px;margin:4px 0 14px;">' + paras(r.advice, 'margin:0 0 8px;') + '</div>' : '<p style="color:#999;">(저장된 조언이 없어요)</p>';
  h += '<h2 style="' + h2 + '">4. 나의 서평</h2>';
  if (String(r.finalTitle || '').trim()) h += '<h3 style="font-size:13pt;margin:4px 0 8px;">' + esc(r.finalTitle) + '</h3>';
  h += String(r.finalReview || '').trim() ? paras(r.finalReview, 'margin:0 0 10px;') : '<p style="color:#999;">(아직 쓰지 않았어요)</p>';
  return h + '</div>';
}
export function buildDocText() {
  const r = S.review, q = Q();
  const L = ['『' + (r.book.title || '') + '』 서평', '', '1. 책 정보'];
  BOOK_FIELDS.forEach(f => { L.push(f.label + ': ' + (r.book[f.key] || '-')); });
  L.push('', '2. 독서 활동 기록');
  STAGES.slice(1).forEach(st => {
    st.slots.forEach(s => { const a = String(r.answers[s] || '').trim(); if (a) L.push('[' + st.name + '] ' + q[s].title + ': ' + a + (chipsLine(r, s) ? ' (' + chipsLine(r, s) + ')' : '')); });
    litText(r, st.id).forEach(x => { L.push(x); });
  });
  myqLines(r).forEach(q => { if (trimS(q.answer)) L.push('[내가 만든 질문] ' + q.final + ': ' + trimS(q.answer)); });
  L.push('', '3. 제미나이 조언', r.advice || '(없음)', '', '4. 나의 서평', r.finalTitle || '', r.finalReview || '');
  return L.join('\n');
}
export const DOCS_NEW = 'https://docs.google.com/document/create';
export function docsDone(win) {
  if (win) { toast('복사했어요! 새로 열린 구글 문서에서 Ctrl+V(맥은 ⌘+V)를 누르세요.'); return; }
  openModal('<div class="modal-head"><h3>복사했어요!</h3><button class="btn ghost sm" data-act="closeModal">닫기</button></div><div class="modal-body"><p>새 구글 문서를 열고 <b>Ctrl+V</b>(맥은 ⌘+V)를 눌러 붙여 넣으세요.</p></div><div class="modal-foot"><a class="btn primary" href="' + DOCS_NEW + '" target="_blank" rel="noopener">새 구글 문서 열기 ↗</a></div>');
}

export const actions = {
  toDocs: async function () {
    flush();
    const png = await new Promise(resolve => { cmPngData(resolve); });
    const html = buildDocHtml(png), text = buildDocText();
    // 표 모양까지 복사. 안 되는 브라우저에서는 글자만 복사
    const rich = async () => {
      await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]);
      return true;
    };
    if (!(await rich().catch(() => false))) { await copyLong(text, '글자만 복사했어요. 새 구글 문서를 열어 붙여 넣으세요.'); return; }
    const win = window.open(DOCS_NEW, '_blank');
    if (win) win.opener = null;
    docsDone(win);
  },
};

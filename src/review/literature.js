// 문학 활동: 줄거리 정리, 인물 관계도, 갈등 정리
import { LIT } from '../content.js';
import { impBadge } from '../labels.js';
import { filled, isLit, rv, trimS } from '../progress.js';
import { S } from '../state.js';
import { $, autosizeAll, closeModal, confirmBox, esc, openModal, redrawModal, setHtml, swapHtml, toast } from '../ui.js';
import { flush, markRaw } from './autosave.js';
import { redrawStage } from './editor.js';
import { exampleBtnRow, foldBtn } from './questions.js';

export const LVS = [['bad', '건강하지 못할 때'], ['normal', '보통일 때'], ['good', '건강할 때']];
export const CM_W = 960, CM_H = 560;
export function setX(path, value) {
  const ks = path.split('.'); let o = S.review.xo;
  for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]];
  o[ks[ks.length - 1]] = value;
  markX(ks[0]);
}
export function markX(top) { markRaw(top, JSON.stringify(S.review.xo[top])); }

/* ───── 줄거리 선택 활동 ───── */
export function plotChoices() {
  const t = S.plotTab, d5 = filled('plot5'), d6 = filled('plot6');
  return '<div class="opt-act"><div class="opt-head"><span class="chip opt">선택 활동</span><b>줄거리를 다른 방법으로 정리해 보기</b></div>' +
    '<p class="muted small">처음·중간·끝, 5단 구성, 6줄 이야기 중 <b>하나만</b> 써도 ‘한눈에 줄거리’가 완료돼요. 하지 않아도 다음 단계로 갈 수 있어요.</p>' +
    '<div class="btn-row"><button class="btn sm ' + (t === 'p5' ? 'primary' : '') + '" data-act="plotTab" data-t="p5">1. 5단 구성으로 정리하기' + (d5 ? ' ✓' : '') + '</button>' +
    '<button class="btn sm ' + (t === 'p6' ? 'primary' : '') + '" data-act="plotTab" data-t="p6">2. 6줄로 정리하기' + (d6 ? ' ✓' : '') + '</button></div>' +
    (t === 'p5' ? exampleBtnRow('plot5') + plot5Html() : t === 'p6' ? exampleBtnRow('plot6') + plot6Html() : '') + '</div>';
}
export function plot5Html() {
  const o = S.review.xo.plot5;
  return '<div class="p5"><div class="p5-row p5-head"><div>단계</div><div>무엇을 쓰나</div><div>생각을 돕는 질문</div><div>나의 줄거리</div></div>' +
    LIT.plot5.map(p => '<div class="p5-row"><div class="p5-name">' + esc(p.name) + '</div><div class="p5-concept">' + esc(p.concept) + '</div><ul class="p5-qs">' + p.qs.map(q => '<li>' + esc(q) + '</li>').join('') + '</ul>' +
      '<textarea data-x="plot5.' + p.key + '" data-auto rows="3" placeholder="' + esc(p.name) + ' 부분의 줄거리">' + esc(o[p.key] || '') + '</textarea></div>').join('') + '<p class="muted small">결말이 열려 있거나 순서가 뒤섞인 소설도 있어요. 잘 모르겠는 칸에는 그렇게 생각한 까닭을 적어도 돼요. <b>네 칸 이상</b> 쓰면 완료돼요.</p></div>';
}
export function plot6Html() {
  const a = S.review.xo.plot6;
  return '<div class="p6"><p class="small u-mb-8">이야기 공방의 ‘다섯 문장으로 한 편’에 <b>깨달음 한 줄</b>을 더했어요. <b>그런데 · 그래서</b>로 이어지게 써요.</p>' +
    LIT.plot6.map((l, i) => '<div class="p6-row"><div class="p6-lab"><b>' + esc(l[0]) + '</b><span class="kp6">' + esc(l[2]) + '</span><span class="muted small">' + esc(l[1]) + '</span></div>' +
      '<input type="text" data-x="plot6.' + i + '" value="' + esc(a[i] || '') + '" placeholder="' + esc(l[3]) + '"></div>').join('') + '<p class="muted small"><b>다섯 줄 이상</b> 쓰면 완료돼요.</p></div>';
}

/* ───── 인물 관계도 ───── */
export function roleOf(name) { const R = LIT.roles; return R.filter(r => r.name === name)[0] || R[R.length - 1]; }
export function relType(name) { const T = LIT.rels; return T.filter(t => t.name === name)[0] || T[0]; }
export function cmMap() { return S.review.xo.charmap; }
export function cmChar(id, m) { return ((m || cmMap()).chars.filter(c => c.id === id)[0]) || null; }
export function cmName(m, id) { const c = cmChar(id, m); return c ? (trimS(c.name) || '(이름 없음)') : '?'; }
export function nodeSize(c) { const n = trimS(c.name) || '(이름 없음)'; return { w: Math.max(100, Math.min(210, n.length * 17 + 34)), h: 56 }; }
export function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
export function edgePt(c, tx, ty) {
  const s = nodeSize(c), dx = tx - c.x, dy = ty - c.y;
  if (!dx && !dy) return { x: c.x, y: c.y };
  const k = Math.min((s.w / 2 + 5) / Math.abs(dx || 1e-9), (s.h / 2 + 5) / Math.abs(dy || 1e-9));
  return { x: c.x + dx * k, y: c.y + dy * k };
}
export function linkedIds(m) { const s = {}; m.rels.forEach(r => { s[r.a] = 1; s[r.b] = 1; }); return s; }
export function relVisible(r, view) { return !view || view === 'all' || !r.when || r.when === 'all' || r.when === view; }
export const WHEN_LABEL = { all: '', start: '처음', end: '나중' };
export function cmSvg(m, interactive, view) {
  const T = LIT.rels;
  let h = '<svg class="cm-svg"' + (interactive ? ' id="cmSvg"' : '') + ' viewBox="0 0 ' + CM_W + ' ' + CM_H + '" xmlns="http://www.w3.org/2000/svg" font-family="Pretendard, \'Apple SD Gothic Neo\', \'Malgun Gothic\', sans-serif"><defs>' +
    T.map((t, i) => '<marker id="mk' + i + '" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="' + t.color + '"/></marker>').join('') +
    '</defs><rect x="1" y="1" width="' + (CM_W - 2) + '" height="' + (CM_H - 2) + '" rx="14" fill="#fbfaf7" stroke="#e4e0d6"/>';
  return h + '<g id="' + (interactive ? 'cmLayer' : '') + '">' + cmLayer(m, interactive, view) + '</g></svg>';
}
export function cmLayer(m, interactive, view) {
  view = view || 'all';
  const T = LIT.rels, byId = {}, pairs = {}, linked = linkedIds(m);
  const rels = m.rels.filter(r => relVisible(r, view));
  m.chars.forEach(c => { byId[c.id] = c; });
  rels.forEach(r => { const k = [r.a, r.b].sort().join('|'); (pairs[k] = pairs[k] || []).push(r.id); });
  let lines = '', labels = '', nodes = '';
  rels.forEach(r => {
    const A = byId[r.a], B = byId[r.b]; if (!A || !B) return;
    const sorted = [r.a, r.b].sort(), P = byId[sorted[0]], Qn = byId[sorted[1]];
    const list = pairs[sorted.join('|')], n = list.length, idx = list.indexOf(r.id);
    const off = (idx - (n - 1) / 2) * 14;
    const dx = Qn.x - P.x, dy = Qn.y - P.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
    const A2 = { x: A.x + nx * off, y: A.y + ny * off, name: A.name }, B2 = { x: B.x + nx * off, y: B.y + ny * off, name: B.name };
    const p1 = edgePt(A2, B2.x, B2.y), p2 = edgePt(B2, A2.x, A2.y);
    const ti = Math.max(0, T.indexOf(relType(r.type))), col = T[ti].color;
    const ms = r.dir === 'both' ? ' marker-start="url(#mk' + ti + ')"' : '';
    const me = (r.dir === 'ab' || r.dir === 'both') ? ' marker-end="url(#mk' + ti + ')"' : '';
    const past = view === 'all' && r.when === 'start';
    lines += '<line x1="' + p1.x.toFixed(1) + '" y1="' + p1.y.toFixed(1) + '" x2="' + p2.x.toFixed(1) + '" y2="' + p2.y.toFixed(1) + '" stroke="' + col + '" stroke-width="' + (r.type === '대립·적대' ? 3.5 : 3) + '" stroke-linecap="round"' + (past ? ' stroke-dasharray="8 6" opacity="0.75"' : '') + ms + me + '/>';
    const text = (view === 'all' && WHEN_LABEL[r.when] ? WHEN_LABEL[r.when] + ' · ' : '') + (trimS(r.label) || T[ti].name), tw = Math.max(36, text.length * 13 + 16);
    const mx = (p1.x + p2.x) / 2 + nx * (n > 1 ? off * 0.6 : 0), my = (p1.y + p2.y) / 2 + ny * (n > 1 ? off * 0.6 : 0);
    labels += '<g' + (interactive ? ' class="cm-lab" data-act="cmEditRel" data-id="' + r.id + '"' : '') + '><rect x="' + (mx - tw / 2).toFixed(1) + '" y="' + (my - 11).toFixed(1) + '" width="' + tw + '" height="22" rx="6" fill="#fff" stroke="' + col + '"/>' +
      '<text x="' + mx.toFixed(1) + '" y="' + (my + 4.5).toFixed(1) + '" text-anchor="middle" font-size="13" font-weight="700" fill="' + col + '">' + esc(text) + '</text></g>';
  });
  m.chars.forEach(c => {
    const s = nodeSize(c), role = roleOf(c.role), x0 = c.x - s.w / 2, y0 = c.y - s.h / 2;
    const need = interactive && role.key && !(trimS(c.want) && trimS(c.heart) && trimS(c.fear) && c.value && trimS(c.act));
    nodes += '<g class="cm-node"' + (interactive ? ' data-cid="' + c.id + '"' : '') + '>' +
      '<rect x="' + x0 + '" y="' + y0 + '" width="' + s.w + '" height="' + s.h + '" rx="10" fill="#fff" stroke="' + role.color + '" stroke-width="2"' + (linked[c.id] ? '' : ' stroke-dasharray="5 4"') + '/>' +
      '<path d="M' + (x0 + 10) + ' ' + y0 + ' H' + (x0 + s.w - 10) + ' Q' + (x0 + s.w) + ' ' + y0 + ' ' + (x0 + s.w) + ' ' + (y0 + 10) + ' V' + (y0 + 20) + ' H' + x0 + ' V' + (y0 + 10) + ' Q' + x0 + ' ' + y0 + ' ' + (x0 + 10) + ' ' + y0 + ' Z" fill="' + role.color + '"/>' +
      '<text x="' + c.x + '" y="' + (y0 + 14.5) + '" text-anchor="middle" font-size="11" font-weight="700" fill="#fff">' + esc(c.role) + '</text>' +
      '<text x="' + c.x + '" y="' + (y0 + 42) + '" text-anchor="middle" font-size="16" font-weight="800" fill="#1d2433">' + esc(trimS(c.name) || '(이름 없음)') + '</text>' +
      (need ? '<circle cx="' + (x0 + s.w - 4) + '" cy="' + (y0 + 4) + '" r="7" fill="#b42318"/><text x="' + (x0 + s.w - 4) + '" y="' + (y0 + 8) + '" text-anchor="middle" font-size="10" font-weight="800" fill="#fff">!</text>' : '') + '</g>';
  });
  return lines + labels + nodes;
}
export function relRow(m, r) {
  const t = relType(r.type), arrow = r.dir === 'both' ? '↔' : r.dir === 'ab' ? '→' : '—';
  return '<div class="cm-rel"><i data-css="background:' + t.color + '"></i>' + (WHEN_LABEL[r.when] ? '<span class="chip when-' + r.when + '">' + WHEN_LABEL[r.when] + '</span>' : '') + '<b>' + esc(cmName(m, r.a)) + '</b> ' + arrow + ' <b>' + esc(cmName(m, r.b)) + '</b> <span class="muted">' + esc(t.name) + (trimS(r.label) ? ' · ' + esc(r.label) : '') + '</span>' +
    '<span class="cm-rel-act"><button class="btn ghost sm" data-act="cmEditRel" data-id="' + r.id + '">고치기</button></span></div>';
}
export function charmapCard() {
  const m = cmMap(), linked = linkedIds(m);
  const others = m.chars.filter(c => !linked[c.id]);
  return '<div class="qcard cm-card' + (filled('charmap') ? ' done' : '') + '" id="cmWrap"><div class="qhead"><h3>인물 관계도</h3><span class="chip ext">추가</span><span class="chip opt">선택 활동</span><span class="chip tag">정의 질문</span><span class="chip tag">관점 질문</span><span class="ok">' + (filled('charmap') ? '✓ 완료' : '') + '</span>' + foldBtn('f3') + '</div>' +
    '<p class="qprompt">인물을 더하고 관계를 이어 관계도를 만들어 보세요. <b>이름 카드를 누르면 인물 프로필</b>을 쓸 수 있어요.</p>' +
    '<p class="qhint">주인공 · 대적자 · 주 조력자는 프로필 창이 바로 열려요. 그 밖의 인물은 역할과 특성만 써도 되고, 필요하면 자세히 쓸 수 있어요. 카드는 끌어서 옮겨요.</p>' +
    '<div class="btn-row cm-tools"><button class="btn sm primary" data-act="cmAddChar">+ 인물 더하기</button><button class="btn sm" data-act="cmAddRel"' + (m.chars.length < 2 ? ' disabled' : '') + '>+ 관계 잇기</button><button class="btn sm" data-act="cmPng"' + (m.chars.length ? '' : ' disabled') + '>그림으로 저장</button></div>' +
    exampleBtnRow('charmap') +
    (m.rels.some(r => r.when === 'start' || r.when === 'end') ? '<div class="btn-row cm-view"><span class="small u-fw-700">관계 보기</span>' + [['all', '모두 (바뀐 관계 함께)'], ['start', '처음'], ['end', '끝']].map(v => '<button class="btn sm' + (S.cmView === v[0] ? ' primary' : '') + '" data-act="cmView" data-v="' + v[0] + '">' + v[1] + '</button>').join('') + '</div>' : '') +
    '<div class="cm-board" id="cmBoard">' + (m.chars.length ? cmSvg(m, true, S.cmView) : '<div class="cm-empty">아직 인물이 없어요. ‘+ 인물 더하기’로 주인공부터 넣어 보세요.</div>') + '</div>' +
    '<div class="cm-legend">' + LIT.rels.map(t => '<span><i data-css="background:' + t.color + '"></i>' + esc(t.name) + '</span>').join('') + '<span class="muted">→ 한쪽 마음 · ↔ 서로 · 점선: 처음에만 있던 관계 · <b class="u-co-b42318">!</b> 프로필을 더 써요</span></div>' +
    (others.length ? '<div class="cm-others"><b>그 외 인물</b> <span class="muted small">관계선이 없는 인물</span> ' + others.map(c => '<button class="chip" data-act="cmOpen" data-id="' + c.id + '">' + esc(trimS(c.name) || '(이름 없음)') + ' · ' + esc(c.role) + '</button>').join('') + '</div>' : '') +
    (m.rels.length ? '<div class="cm-rels">' + m.rels.map(r => relRow(m, r)).join('') + '</div>' : '') +
    '<details class="cm-memo"' + (trimS(rv('f3')) ? ' open' : '') + '><summary>관계도 메모 (선택)</summary><textarea data-field="f3" data-auto rows="3" placeholder="관계도로 다 나타내지 못한 내용을 메모해요.">' + esc(rv('f3')) + '</textarea></details></div>';
}
export function refreshCM() { const w = $('#cmWrap'); if (w) { swapHtml(w, charmapCard()); autosizeAll($('#cmWrap')); } }
export function cmPos(m, role) {
  const pref = { '주인공': [480, 280], '대적자': [790, 280], '주 조력자': [170, 280] }[role];
  const c = (pref ? [pref] : []).concat([[480, 90], [790, 90], [170, 90], [480, 470], [790, 470], [170, 470], [325, 185], [635, 185], [325, 380], [635, 380], [325, 470], [635, 90]]);
  for (let i = 0; i < c.length; i++) if (!m.chars.some(x => Math.hypot(x.x - c[i][0], x.y - c[i][1]) < 100)) return c[i];
  return [120 + Math.round(Math.random() * 720), 70 + Math.round(Math.random() * 420)];
}
export function svgPt(svg, e) { const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; return pt.matrixTransform(svg.getScreenCTM().inverse()); }
export let CMD = null;
document.addEventListener('pointerdown', e => {
  const g = e.target.closest && e.target.closest('#cmSvg .cm-node');
  if (!g || !S.review) return;
  const svg = $('#cmSvg'), c = cmChar(g.getAttribute('data-cid')); if (!c) return;
  const p = svgPt(svg, e);
  CMD = { id: c.id, dx: p.x - c.x, dy: p.y - c.y, moved: false, sx: e.clientX, sy: e.clientY };
  try { svg.setPointerCapture(e.pointerId); } catch { /* 손가락을 떼면 끝나므로 못 잡아도 괜찮음 */ }
  e.preventDefault();
});
document.addEventListener('pointermove', e => {
  if (!CMD) return;
  if (!CMD.moved && Math.hypot(e.clientX - CMD.sx, e.clientY - CMD.sy) < 5) return;
  CMD.moved = true;
  const svg = $('#cmSvg'), c = cmChar(CMD.id); if (!svg || !c) return;
  const p = svgPt(svg, e), s = nodeSize(c);
  c.x = Math.round(clamp(p.x - CMD.dx, s.w / 2 + 6, CM_W - s.w / 2 - 6));
  c.y = Math.round(clamp(p.y - CMD.dy, s.h / 2 + 6, CM_H - s.h / 2 - 6));
  setHtml($('#cmLayer'), cmLayer(cmMap(), true, S.cmView));
});
document.addEventListener('pointerup', () => {
  if (!CMD) return;
  const d = CMD; CMD = null;
  if (d.moved) markX('charmap'); else openCmProfile(d.id);
});
document.addEventListener('pointercancel', () => { CMD = null; });

/* ───── 인물 더하기 · 관계 잇기 ───── */
export function cmAddCharModal() {
  const m = cmMap(), used = {}; m.chars.forEach(c => { used[c.role] = 1; });
  const def = ['주인공', '대적자', '주 조력자'].filter(r => !used[r])[0] || '조력자';
  S.cmModal = true;
  openModal('<div class="modal-head"><h3>인물 더하기</h3><button class="btn ghost sm" data-act="cmClose">닫기</button></div><div class="modal-body">' +
    '<div class="field"><label>이름</label><input type="text" id="cmNewName" placeholder="소설 속 인물 이름"></div>' +
    '<div class="field"><label>역할</label><select id="cmNewRole">' + LIT.roles.map(r => '<option' + (r.name === def ? ' selected' : '') + '>' + esc(r.name) + '</option>').join('') + '</select>' +
    '<span class="muted small">주인공 · 대적자 · 주 조력자는 프로필 창이 바로 열려요.</span></div></div>' +
    '<div class="modal-foot"><button class="btn" data-act="cmClose">취소</button><button class="btn primary" data-act="cmSaveChar">더하기</button></div>');
  setTimeout(() => { const t = $('#cmNewName'); if (t) t.focus(); }, 30);
}
export function cmRelModal(id) {
  const m = cmMap(), r = id ? m.rels.filter(x => x.id === id)[0] : null;
  const opt = sel => m.chars.map(c => '<option value="' + c.id + '"' + (sel === c.id ? ' selected' : '') + '>' + esc(trimS(c.name) || '(이름 없음)') + ' · ' + esc(c.role) + '</option>').join('');
  const hero = m.chars.filter(c => c.role === '주인공')[0];
  const a = r ? r.a : (hero ? hero.id : (m.chars[0] || {}).id), b = r ? r.b : (m.chars.filter(c => c.id !== a)[0] || {}).id;
  const dir = r ? r.dir : 'none', when = r ? (r.when || 'all') : 'all';
  S.cmModal = true;
  openModal('<div class="modal-head"><h3>' + (r ? '관계 고치기' : '관계 잇기') + '</h3><button class="btn ghost sm" data-act="cmClose">닫기</button></div><div class="modal-body">' +
    '<div class="inline-fields"><div class="field u-fx-1"><label>누가</label><select id="relA">' + opt(a) + '</select></div><div class="field u-fx-1"><label>누구에게</label><select id="relB">' + opt(b) + '</select></div></div>' +
    '<div class="field u-mt-12"><label>관계 종류 <span class="muted small">선 색이 정해져요</span></label><div class="btn-row" id="relTypes">' + LIT.rels.map(t => {
      const on = (r ? r.type : '우정·우호') === t.name;
      return '<button type="button" class="btn sm rel-type' + (on ? ' on' : '') + '" data-act="relPick" data-t="' + esc(t.name) + '" data-css="--rc:' + t.color + '"><i data-css="background:' + t.color + '"></i>' + esc(t.name) + '</button>';
    }).join('') + '</div></div>' +
    '<div class="field"><label>관계 이름 <span class="muted small">선 위에 보여요 (비우면 종류 이름)</span></label><input type="text" id="relLabel" value="' + esc(r ? r.label : '') + '" placeholder="예: 조부/손자, 짝사랑, 죽마고우, 정략결혼"></div>' +
    '<div class="field"><label>방향</label><div class="btn-row">' + [['none', '방향 없음 —'], ['ab', '한쪽 마음 (누가 → 누구에게)'], ['both', '서로 ↔']].map(d => '<label class="check"><input type="radio" name="relDir" value="' + d[0] + '"' + (dir === d[0] ? ' checked' : '') + '> ' + d[1] + '</label>').join('') + '</div></div>' +
    '<div class="field"><label>시기 <span class="muted small">관계가 바뀌면 ‘처음’ 관계와 ‘나중’ 관계를 따로 이어요. 예: 처음에는 대립 → 나중에는 우정</span></label><div class="btn-row">' + [['all', '처음부터 끝까지'], ['start', '처음에 (나중에 바뀜)'], ['end', '나중에 (바뀐 뒤)']].map(d => '<label class="check"><input type="radio" name="relWhen" value="' + d[0] + '"' + (when === d[0] ? ' checked' : '') + '> ' + d[1] + '</label>').join('') + '</div></div></div>' +
    '<div class="modal-foot">' + (r ? '<button class="btn danger u-mr-auto" data-act="cmDelRel" data-id="' + r.id + '">관계 지우기</button>' : '') + '<button class="btn" data-act="cmClose">취소</button><button class="btn primary" data-act="cmSaveRel" data-id="' + (r ? r.id : '') + '">저장</button></div>');
}

/* ───── 인물 프로필 ───── */
export function vLabel(id, m) {
  if (!id) return '';
  let g = /^h:(.+):(\d)$/.exec(id);
  if (g) { const grp = LIT.values.filter(v => v.group === g[1])[0]; return grp ? grp.group + ' · ' + grp.cards[+g[2]].who : ''; }
  g = /^a:(.+):(\d)$/.exec(id);
  if (g) { const grp = LIT.anti.filter(v => v.group === g[1])[0]; return grp ? grp.group + ' 반대 가치 · ' + grp.cards[+g[2]].who : ''; }
  g = /^u:(.+)$/.exec(id);
  if (g) { const c = (m || cmMap()).customValues.filter(x => x.id === g[1])[0]; return c ? '직접 만든 카드 · ' + c.text : ''; }
  return '';
}
/** 가치 카드의 자세한 내용 [[이름, 내용], ...] */
export function valDetail(id, m) {
  let g = /^h:(.+):(\d)$/.exec(id || '');
  if (g) { const grp = LIT.values.filter(v => v.group === g[1])[0]; const x = grp && grp.cards[+g[2]]; return x ? [[grp.group, x.who], ['이런 행동으로 드러나요', x.act], ['지키려다 잃을 수 있는 것', x.lose]] : []; }
  g = /^a:(.+):(\d)$/.exec(id || '');
  if (g) { const grp = LIT.anti.filter(v => v.group === g[1])[0]; const x = grp && grp.cards[+g[2]]; return x ? [[grp.group + ' 반대 가치', x.who], ['이런 행동으로 드러나요', x.act], ['그가 옳다고 믿는 이유', x.why], ['그가 놓치는 것', x.miss]] : []; }
  g = /^u:(.+)$/.exec(id || '');
  if (g) { const x = (m || cmMap()).customValues.filter(v => v.id === g[1])[0]; return x ? [['직접 만든 카드', x.text]].concat(x.desc ? [['설명', x.desc]] : []) : []; }
  return [];
}
export function refOkHtml(c, k) {
  const on = !!(c.refOk && c.refOk[k]);
  return '<label class="check ref-ok"><input type="checkbox" data-act="cmRefOk" data-k="' + k + '"' + (on ? ' checked' : '') + '> 이 카드를 참고해 <b>내 말로</b> 썼어요</label>';
}
/** 카드 문장을 길게 그대로 옮겼는지 살펴봅니다. */
export function normTxt(t) { return String(t || '').replace(/[\s.,!?·'"“”‘’()~\-]/g, ''); }
export function cardSources(c, k) {
  if (k === 'act') return [c.value, c.value2].filter(Boolean).map(id => valDetail(id).map(l => l[1]).join('|'));
  return (c.cards && c.cards[k] || []).map(n => { const e = LIT.ennea[n - 1]; return e ? [e[k].good, e[k].normal, e[k].bad].join('|') : ''; });
}
export function copiedFromCard(c, k) {
  const t = normTxt(c[k]); if (t.length < 12) return false;
  return cardSources(c, k).some(src => src.split('|').some(line => {
    const L = normTxt(line);
    for (let i = 0; i + 12 <= L.length; i++) if (t.includes(L.slice(i, i + 12))) return true;
    return false;
  }));
}
export function refWarnHtml(c, k) { return '<p class="refwarn" id="rw-' + k + '">' + (copiedFromCard(c, k) ? '카드 문장을 그대로 옮긴 부분이 있어요. 소설 속 장면을 떠올리며 <b>내 말로</b> 바꾸어 써 보세요.' : '') + '</p>'; }
export function enneaText(n, k, lv) { const c = LIT.ennea[n - 1]; return c ? c[k][lv] : ''; }
export function openCmProfile(id) {
  const m = cmMap(), i = m.chars.findIndex(c => c.id === id);
  if (i < 0) return;
  S.cmModal = true; S.cmCur = id;
  openModal(cmProfileHtml(m.chars[i], i), { mid: true });
}
export function cmProfileHtml(c, i) {
  const role = roleOf(c.role), key = !!role.key, detail = key || c.mode === 'detail', P = 'charmap.chars.' + i + '.';
  c.cards = c.cards || { want: [], heart: [], fear: [] };
  const fld = (k, label, hint, rows, req) => '<div class="field"><label>' + esc(label) + (req ? ' <span class="chip req">꼭</span>' : '') + (hint ? ' <span class="muted small u-fw-500">' + esc(hint) + '</span>' : '') + '</label>' +
    (rows === 1 ? '<input type="text" data-x="' + P + k + '" value="' + esc(c[k] || '') + '">' : '<textarea data-x="' + P + k + '" data-auto rows="' + (rows || 2) + '">' + esc(c[k] || '') + '</textarea>') + '</div>';
  const ref = (k, label, hint) => {
    const sel = c.cards[k] || [];
    return '<div class="field"><label>' + esc(label) + ' <span class="chip req">꼭</span>' + (hint ? ' <span class="muted small u-fw-500">' + esc(hint) + '</span>' : '') + '</label>' +
      '<div class="refbar">' + sel.map(n => '<span class="refchip"><b>' + n + '유형 ' + esc(LIT.ennea[n - 1].name) + '</b></span>').join('') +
      '<button type="button" class="btn sm" data-act="cmPickRef" data-k="' + k + '">' + (sel.length ? '참고 카드 바꾸기' : '참고 카드 고르기') + ' (' + sel.length + '/2)</button></div>' +
      (sel.length ? '<div class="card-ref">' + sel.map(n => {
        const e = LIT.ennea[n - 1];
        return '<div class="cr-card"><b>' + n + '유형 ' + esc(e.name) + '</b><span class="el good"><i>건강할 때</i>' + esc(e[k].good) + '</span><span class="el"><i>보통일 때</i>' + esc(e[k].normal) + '</span><span class="el bad"><i>건강하지 못할 때</i>' + esc(e[k].bad) + '</span></div>';
      }).join('') + refOkHtml(c, k) + '</div>' : '') +
      '<textarea data-x="' + P + k + '" data-auto rows="2">' + esc(c[k] || '') + '</textarea>' + refWarnHtml(c, k) + '</div>';
  };
  const val = (k, label, req) => '<div class="field"><label>' + esc(label) + (req ? ' <span class="chip req">꼭</span>' : '') + '</label><div class="refbar">' +
    (c[k] ? '<span class="refchip val"><b>' + esc(vLabel(c[k])) + '</b></span>' : '<span class="muted small">아직 고르지 않았어요</span>') +
    '<button type="button" class="btn sm" data-act="cmPickVal" data-k="' + k + '">가치 카드 ' + (c[k] ? '바꾸기' : '고르기') + '</button></div>' +
    (c[k] ? '<div class="card-ref"><div class="cr-card val">' + valDetail(c[k]).map(l => '<span class="el"><i>' + esc(l[0]) + '</i>' + esc(l[1]) + '</span>').join('') + '</div>' + refOkHtml(c, k) + '</div>' : '') + '</div>';
  const lvSel = k => '<select data-x="' + P + k + '" class="u-w-auto"><option value="">고르기</option>' + LVS.map(l => '<option value="' + l[0] + '"' + (c[k] === l[0] ? ' selected' : '') + '>' + l[1] + '</option>').join('') + '</select>';
  let body = '<div class="inline-fields"><div class="field u-fx-2 u-mw-180"><label>이름</label><input type="text" data-x="' + P + 'name" value="' + esc(c.name || '') + '"></div>' +
    '<div class="field u-fx-1 u-mw-140"><label>역할</label><select data-x="' + P + 'role" data-reopen="1">' + LIT.roles.map(r => '<option' + (r.name === c.role ? ' selected' : '') + '>' + esc(r.name) + '</option>').join('') + '</select></div></div>' +
    '<p class="muted small u-m-6-0-12">' + esc(role.hint) + '</p>';
  if (!key) body += '<div class="seg-row"><span class="small u-fw-700">기록 방식</span><div class="btn-row"><button class="btn sm ' + (detail ? '' : 'primary') + '" data-act="cmMode" data-m="role">역할과 특성만</button><button class="btn sm ' + (detail ? 'primary' : '') + '" data-act="cmMode" data-m="detail">자세히 (프로필)</button></div></div>';
  if (!detail) {
    body += fld('intro', '역할 한 줄', '이야기에서 하는 일', 1) + fld('trait', '특성', '성격이나 눈에 띄는 버릇', 2);
  } else {
    body += fld('intro', '어떤 사람 (한 줄 소개)', '나이 · 하는 일 · 처지', 1) +
      ref('want', '원하는 것 (욕망)', '무엇을 가장 바라나') + ref('heart', '마음과 버릇 (성격 · 특성)', '눈에 보이는 버릇이면 더 좋아요') + ref('fear', '두려운 것', '') +
      '<div class="inline-fields u-ai-flex-start">' + '<div class="u-fx-1 u-mw-220">' + val('value', '중심 가치', true) + '</div><div class="u-fx-1 u-mw-220">' + val('value2', '보조 가치 (선택)') + '</div></div>' +
      fld('act', '이 가치가 드러나는 행동이나 선택', '장면과 쪽수를 함께 써요. 위 가치 카드의 설명을 참고해요', 3, true) + refWarnHtml(c, 'act') +
      (c.role === '대적자' ? fld('why', '대적자가 옳다고 믿는 이유', '그냥 나쁜 사람은 재미가 없어요', 2) : '') +
      '<div class="field"><label>인물의 변화 <span class="muted small u-fw-500">참고 카드의 세 모습으로 보면, 처음과 끝은 어땠나요?</span></label>' +
      '<div class="btn-row"><span class="small">처음</span>' + lvSel('startLv') + '<span>→</span><span class="small">끝</span>' + lvSel('endLv') + '</div>' +
      '<textarea data-x="' + P + 'changeNote" data-auto rows="2" placeholder="처음과 끝에 어떻게 달라졌나요? 근거 장면(쪽수)도 써요." class="u-mt-6">' + esc(c.changeNote || '') + '</textarea></div>';
  }
  return '<div class="modal-head" data-css="border-top:5px solid ' + role.color + '"><h3>인물 프로필 <span class="chip" data-css="background:' + role.color + ';color:#fff">' + esc(c.role) + '</span></h3><button class="btn ghost sm" data-act="cmClose">닫기</button></div>' +
    '<div class="modal-body">' + body + '</div>' +
    '<div class="modal-foot"><button class="btn danger u-mr-auto" data-act="cmDelChar">인물 빼기</button><button class="btn primary" data-act="cmClose">다 썼어요</button></div>';
}
export function cmRefHtml(c, k) {
  const sel = c.cards[k] || [], label = { want: '원하는 것', heart: '마음과 버릇', fear: '두려운 것' }[k];
  return '<div class="modal-head"><h3>' + esc(trimS(c.name) || c.role) + '의 ' + label + ' · 참고 카드 <span class="pill-n">' + sel.length + ' / 2</span></h3><button class="btn primary sm" data-act="cmRefDone">다 골랐어요</button></div>' +
    '<div class="modal-body"><p class="small u-mb-10">9가지 성격 유형 카드예요. 카드마다 <b>건강할 때 · 보통일 때 · 건강하지 못할 때</b>의 모습이 있어요. 인물을 설명할 말을 찾는 <b>참고 카드</b>이니, 2장까지 골라 내 말로 바꾸어 써요.</p>' +
    '<div class="ecards">' + LIT.ennea.map(e => {
      const on = sel.includes(e.n);
      return '<button type="button" class="ecard' + (on ? ' on' : '') + '" data-act="cmRefToggle" data-n="' + e.n + '"><span class="eh"><b>' + e.n + '유형</b> ' + esc(e.name) + (on ? ' <span class="chip opt">고름</span>' : '') + '</span>' +
        '<span class="el good"><i>건강할 때</i>' + esc(e[k].good) + '</span><span class="el"><i>보통일 때</i>' + esc(e[k].normal) + '</span><span class="el bad"><i>건강하지 못할 때</i>' + esc(e[k].bad) + '</span></button>';
    }).join('') + '</div></div>';
}
export function cmValHtml(c, k) {
  const m = cmMap(), cur = c[k];
  const showAnti = c.role === '대적자' || c.role === '방해자' || S.cmShowAnti;
  const card = (id, title, act, extra) => '<button type="button" class="vcard' + (cur === id ? ' on' : '') + '" data-act="cmValSel" data-v="' + esc(id) + '"><b>' + esc(title) + '</b><span>' + esc(act) + '</span>' + (extra ? '<em>' + esc(extra) + '</em>' : '') + '</button>';
  return '<div class="modal-head"><h3>' + esc(trimS(c.name) || c.role) + '의 ' + (k === 'value' ? '중심' : '보조') + ' 가치 카드</h3><button class="btn ghost sm" data-act="cmRefDone">돌아가기</button></div>' +
    '<div class="modal-body"><p class="small u-mb-10">이 인물의 선택은 어떤 가치에 가장 가까운가요? 맞는 카드가 없으면 아래에서 <b>직접 카드를 만들어</b> 더하세요.</p>' +
    LIT.values.map(g => '<div class="vgrp"><h4>' + esc(g.group) + ' <span class="muted small u-fw-500">' + esc(g.desc) + '</span></h4><div class="vcards">' +
      g.cards.map((x, j) => card('h:' + g.group + ':' + j, (j + 1) + '. ' + x.who, x.act, '잃을 수 있는 것: ' + x.lose)).join('') + '</div></div>').join('') +
    (showAnti ? LIT.anti.map(g => '<div class="vgrp anti"><h4>' + esc(g.group) + ' 반대 가치 <span class="muted small u-fw-500">대적자 · 방해자에게 어울려요</span></h4><div class="vcards">' +
    g.cards.map((x, j) => card('a:' + g.group + ':' + j, (j + 1) + '. ' + x.who, x.act, '그가 믿는 이유: ' + x.why)).join('') + '</div></div>').join('') : '<button class="btn ghost sm u-mb-10" data-act="cmShowAnti">반대 가치 카드도 보기</button>') +
    '<div class="vgrp mine"><h4>직접 만든 카드</h4><div class="vcards">' + (m.customValues.length ? m.customValues.map(x => card('u:' + x.id, x.text, x.desc || '', '')).join('') : '<span class="muted small">아직 없어요</span>') + '</div>' +
    '<div class="inline-fields u-mt-10"><div class="field u-fx-1 u-mw-160"><label>카드 이름</label><input type="text" id="cvText" placeholder="예: 끝까지 진실을 말하는 사람"></div><div class="field u-fx-2 u-mw-200"><label>설명 (선택)</label><input type="text" id="cvDesc" placeholder="어떤 행동으로 드러나나요?"></div><button class="btn primary" data-act="cmValAdd">카드 만들어 고르기</button></div></div>' +
    (cur ? '<button class="btn ghost sm" data-act="cmValSel" data-v="">선택 풀기</button>' : '') + '</div>';
}
export function cmClose() {
  closeModal(); S.cmModal = false; S.cmShowAnti = false;
  refreshCM(); refreshCF();
}

/* ───── 그림으로 저장 ───── */
export function cmPngData(cb) {
  const m = cmMap(); if (!m.chars.length) { cb(''); return; }
  const svg = cmSvg(m, false).replace('<svg ', '<svg width="' + CM_W + '" height="' + CM_H + '" ');
  const img = new Image();
  img.onload = () => {
    try {
      const cv = document.createElement('canvas'); cv.width = CM_W * 2; cv.height = CM_H * 2;
      const ctx = cv.getContext('2d'); ctx.scale(2, 2); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, CM_W, CM_H); ctx.drawImage(img, 0, 0);
      cb(cv.toDataURL('image/png'));
    } catch { cb(''); }
  };
  img.onerror = () => { cb(''); };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

/* ───── 갈등 정리 ───── */
export function conflictCard() {
  const c = S.review.xo.conflictMap, m = cmMap(), P = 'conflictMap.';
  const hero = m.chars.filter(x => x.role === '주인공')[0], anti = m.chars.filter(x => x.role === '대적자')[0];
  const f = (k, label, hint, rows) => '<div class="field"><label>' + esc(label) + (hint ? ' <span class="muted small u-fw-500">' + esc(hint) + '</span>' : '') + '</label>' +
    (rows === 1 ? '<input type="text" data-x="' + P + k + '" value="' + esc(c[k] || '') + '">' : '<textarea data-x="' + P + k + '" data-auto rows="' + (rows || 2) + '">' + esc(c[k] || '') + '</textarea>') + '</div>';
  const side = (x, role) => '<div class="vs-side"><b>' + esc(x ? (trimS(x.name) || role) : role) + '</b>이(가) 원하는 것<p>' + (x && trimS(x.want) ? esc(x.want) : '<span class="muted small">인물 관계도에서 ' + role + ' 프로필을 쓰면 여기에 보여요</span>') + '</p></div>';
  const cands = m.rels.filter(r => r.type === '대립·적대');
  const done = filled('conflictMap');
  return '<div class="qcard cf-card' + (done ? ' done' : '') + '" id="cfWrap"><div class="qhead"><h3>갈등 정리</h3><span class="chip ext">추가</span><span class="chip opt">선택 활동</span><span class="chip tag">걸림 질문</span><span class="chip tag">선택 질문</span><span class="ok">' + (done ? '✓ 완료' : '') + '</span>' + foldBtn('conflictMap') + '</div>' +
    '<p class="qprompt">이야기를 움직이는 <b>외적 갈등</b>과 <b>내적 갈등</b>을 정리해 보세요.</p><p class="qhint">외적 갈등은 인물과 바깥(다른 인물, 사회, 자연·운명)의 부딪침, 내적 갈등은 인물 마음속 두 목소리예요. 칸 세 개 이상 쓰면 완료돼요.</p>' + exampleBtnRow('conflictMap') +
    '<div class="cf-box"><h4>외적 갈등</h4><div class="vs">' + side(hero, '주인공') + '<div class="vsx">VS</div>' + side(anti, '대적자') + '</div>' +
    '<div class="field"><label>갈등 상대의 종류</label><div class="btn-row">' + ['인물', '사회·제도', '자연·운명'].map(t => '<button type="button" class="btn sm' + (c.oppType === t ? ' primary' : '') + '" data-act="cfType" data-t="' + t + '">' + t + '</button>').join('') + '</div></div>' +
    f('opp', '갈등 상대', '주인공은 누구(무엇)와 부딪치나요?', 1) +
    (cands.length ? '<div class="btn-row small u-m-n6-0-12"><span class="muted">관계도의 대립 관계:</span>' + cands.map(r => '<button type="button" class="chip" data-act="cfCand" data-v="' + esc(cmName(m, r.a) + ' ↔ ' + cmName(m, r.b)) + '">' + esc(cmName(m, r.a)) + ' ↔ ' + esc(cmName(m, r.b)) + '</button>').join('') + '</div>' : '') +
    f('trigger', '갈등의 계기', '어떤 일로 부딪치게 되나요? (쪽수)', 2) + f('clash', '부딪치는 지점', '서로 원하는 것이 어디서 정면으로 맞서나요?', 2) + f('grow', '갈등이 커지는 과정', '갈등은 어떻게 점점 커지나요?', 2) + '</div>' +
    '<div class="cf-box"><h4>가치의 부딪침</h4><div class="vs"><div class="vs-side"><b>주인공의 가치</b><p>' + (hero && hero.value ? esc(vLabel(hero.value)) : '<span class="muted small">프로필에서 가치 카드를 골라요</span>') + '</p></div><div class="vsx">VS</div><div class="vs-side"><b>대적자의 가치</b><p>' + (anti && anti.value ? esc(vLabel(anti.value)) : '<span class="muted small">프로필에서 가치 카드를 골라요</span>') + '</p></div></div>' +
    f('valueClash', '두 가치는 어떻게 부딪치나요?', '', 2) + '</div>' +
    '<div class="cf-box"><h4>내적 갈등 · 주인공 마음속 두 목소리</h4><div class="grid2">' + f('inA', '한쪽 마음', '가치를 지키려는 목소리', 2) + f('inB', '다른 쪽 마음', '욕망 · 두려움의 목소리', 2) + '</div>' +
    '<details' + (trimS(c.antiInA) || trimS(c.antiInB) ? ' open' : '') + '><summary class="small u-cur-pointer u-fw-700">대적자의 내적 갈등도 정리하기 (선택)</summary><div class="grid2 u-mt-8">' + f('antiInA', '대적자의 한쪽 마음', '', 2) + f('antiInB', '대적자의 다른 쪽 마음', '', 2) + '</div></details></div>' +
    '<div class="cf-box"><h4>선택의 순간</h4>' + f('choice', '선택의 순간', '주인공이 가장 크게 망설인 순간. ○○할까, △△할까? (쪽수)', 2) +
    '<div class="grid2">' + f('pick', '주인공이 고른 것', '', 2) + f('cost', '그 대가 (잃은 것)', '', 2) + '</div></div></div>';
}
export function refreshCF() { const w = $('#cfWrap'); if (w) { swapHtml(w, conflictCard()); autosizeAll($('#cfWrap')); } }

/* ───── 읽기 전용 보기와 글로 정리 (이전 활동 · 교사 화면 · 제미나이 · 문서) ───── */
export const CF_LABELS = [['oppType', '갈등 상대의 종류'], ['opp', '갈등 상대'], ['trigger', '갈등의 계기'], ['clash', '부딪치는 지점'], ['grow', '갈등이 커지는 과정'], ['valueClash', '가치의 부딪침'], ['inA', '내적 갈등 · 한쪽 마음'], ['inB', '내적 갈등 · 다른 쪽 마음'], ['antiInA', '대적자 내적 갈등 · 한쪽 마음'], ['antiInB', '대적자 내적 갈등 · 다른 쪽 마음'], ['choice', '선택의 순간'], ['pick', '주인공이 고른 것'], ['cost', '그 대가']];
export function lvName(k) { const l = LVS.filter(x => x[0] === k)[0]; return l ? l[1] : ''; }
export function profileRows(c, m) {
  const role = roleOf(c.role), detail = role.key || c.mode === 'detail', rows = [];
  const add = (l, v) => { if (trimS(v)) rows.push([l, trimS(v)]); };
  if (!detail) { add('역할', c.intro); add('특성', c.trait); return rows; }
  const cards = k => (c.cards && c.cards[k] || []).map(n => n + '유형 ' + LIT.ennea[n - 1].name).join(', ');
  add('한 줄 소개', c.intro);
  const ok = k => c.refOk && c.refOk[k] ? ' ✓ 내 말로 씀' : '';
  add('원하는 것', trimS(c.want) + (cards('want') ? ' (참고: ' + cards('want') + ok('want') + ')' : ''));
  add('마음과 버릇', trimS(c.heart) + (cards('heart') ? ' (참고: ' + cards('heart') + ok('heart') + ')' : ''));
  add('두려운 것', trimS(c.fear) + (cards('fear') ? ' (참고: ' + cards('fear') + ok('fear') + ')' : ''));
  add('중심 가치', vLabel(c.value, m) + (c.value ? ok('value') : '')); add('보조 가치', vLabel(c.value2, m) + (c.value2 ? ok('value2') : ''));
  add('가치가 드러나는 행동·선택', c.act); add('옳다고 믿는 이유', c.why);
  if (c.startLv || c.endLv || trimS(c.changeNote)) add('인물의 변화', (c.startLv || c.endLv ? lvName(c.startLv) + ' → ' + lvName(c.endLv) + ' ' : '') + trimS(c.changeNote));
  return rows;
}
export function relText(m, r) { return (WHEN_LABEL[r.when] ? '[' + WHEN_LABEL[r.when] + '] ' : '') + cmName(m, r.a) + ' ' + (r.dir === 'both' ? '↔' : r.dir === 'ab' ? '→' : '—') + ' ' + cmName(m, r.b) + ' : ' + r.type + (trimS(r.label) ? ' (' + trimS(r.label) + ')' : ''); }
export function hasPlot5(r) { const o = r.xo.plot5; return Object.keys(o).some(k => trimS(o[k])); }
export function hasPlot6(r) { return r.xo.plot6.some(s => trimS(s)); }
export function hasCF(r) { const c = r.xo.conflictMap; return Object.keys(c).some(k => typeof c[k] === 'string' && trimS(c[k])); }
export function litView(r, stageId) {
  if (!isLit(r) || !r.xo) return '';
  let h = '';
  if (stageId === 'fact') {
    if (hasPlot5(r)) h += '<div class="lv-block"><div class="lv-t">[선택] 5단 구성' + impBadge(r, 'plot5') + '</div>' + LIT.plot5.map(p => trimS(r.xo.plot5[p.key]) ? '<p><b>' + p.name + '</b> ' + esc(r.xo.plot5[p.key]) + '</p>' : '').join('') + '</div>';
    if (hasPlot6(r)) h += '<div class="lv-block"><div class="lv-t">[선택] 6줄 이야기' + impBadge(r, 'plot6') + '</div>' + LIT.plot6.map((l, i) => trimS(r.xo.plot6[i]) ? '<p><b>' + l[0] + '</b> ' + esc(r.xo.plot6[i]) + '</p>' : '').join('') + '</div>';
    const m = r.xo.charmap;
    if (m.chars.length) {
      h += '<div class="lv-block"><div class="lv-t">[선택] 인물 관계도' + impBadge(r, 'charmap') + '</div><div class="cm-board ro">' + cmSvg(m, false) + '</div>' +
        (m.rels.length ? '<ul class="lv-list">' + m.rels.map(x => '<li>' + esc(relText(m, x)) + '</li>').join('') + '</ul>' : '') +
        m.chars.map(c => {
          const rows = profileRows(c, m);
          return '<div class="lv-prof"><b>' + esc(trimS(c.name) || '(이름 없음)') + '</b> <span class="chip" data-css="background:' + roleOf(c.role).color + ';color:#fff">' + esc(c.role) + '</span>' +
            (rows.length ? '<dl>' + rows.map(x => '<dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd>').join('') + '</dl>' : '<span class="muted small"> 프로필 없음</span>') + '</div>';
        }).join('') + '</div>';
    }
  }
  if (stageId === 'infer' && hasCF(r)) {
    const c = r.xo.conflictMap;
    h += '<div class="lv-block"><div class="lv-t">[선택] 갈등 정리' + impBadge(r, 'conflictMap') + '</div><dl>' + CF_LABELS.map(l => trimS(c[l[0]]) ? '<dt>' + l[1] + '</dt><dd>' + esc(c[l[0]]) + '</dd>' : '').join('') + '</dl></div>';
  }
  return h;
}
export function litText(r, stageId) {
  if (!isLit(r) || !r.xo) return [];
  const L = [];
  if (stageId === 'fact') {
    if (hasPlot5(r)) { L.push('■ [선택 활동] 5단 구성'); LIT.plot5.forEach(p => { if (trimS(r.xo.plot5[p.key])) L.push(p.name + ': ' + trimS(r.xo.plot5[p.key])); }); L.push(''); }
    if (hasPlot6(r)) { L.push('■ [선택 활동] 6줄 이야기'); LIT.plot6.forEach((l, i) => { if (trimS(r.xo.plot6[i])) L.push(l[0] + ' ' + trimS(r.xo.plot6[i])); }); L.push(''); }
    const m = r.xo.charmap;
    if (m.chars.length) {
      L.push('■ [선택 활동] 인물 관계도');
      m.rels.forEach(x => { L.push('관계: ' + relText(m, x)); });
      m.chars.forEach(c => { const rows = profileRows(c, m); L.push('인물: ' + (trimS(c.name) || '(이름 없음)') + ' (' + c.role + ')' + (rows.length ? ' — ' + rows.map(x => x[0] + ': ' + x[1]).join(' / ') : '')); });
      L.push('');
    }
  }
  if (stageId === 'infer' && hasCF(r)) {
    const c = r.xo.conflictMap;
    L.push('■ [선택 활동] 갈등 정리');
    CF_LABELS.forEach(l => { if (trimS(c[l[0]])) L.push(l[1] + ': ' + trimS(c[l[0]])); });
    L.push('');
  }
  return L;
}
export function litDocHtml(r, png, td, th, tbl, h3) {
  if (!isLit(r) || !r.xo) return '';
  let h = '';
  const row2 = (a, b) => '<tr><td style="' + th + 'width:24%;">' + esc(a) + '</td><td style="' + td + '">' + esc(b).replace(/\n/g, '<br>') + '</td></tr>';
  if (hasPlot5(r)) h += '<h3 style="' + h3 + '">줄거리 · 5단 구성</h3><table style="' + tbl + '"><tbody>' + LIT.plot5.map(p => row2(p.name, trimS(r.xo.plot5[p.key]) || '-')).join('') + '</tbody></table>';
  if (hasPlot6(r)) h += '<h3 style="' + h3 + '">줄거리 · 6줄 이야기</h3><table style="' + tbl + '"><tbody>' + LIT.plot6.map((l, i) => row2(l[0], trimS(r.xo.plot6[i]) || '-')).join('') + '</tbody></table>';
  const m = r.xo.charmap;
  if (m.chars.length) {
    h += '<h3 style="' + h3 + '">인물 관계도</h3>' + (png ? '<p><img src="' + png + '" width="620" alt="인물 관계도"></p>' : '');
    if (m.rels.length) h += '<table style="' + tbl + '"><thead><tr><th style="' + th + '">시기</th><th style="' + th + '">인물</th><th style="' + th + '">방향</th><th style="' + th + '">인물</th><th style="' + th + '">관계 종류</th><th style="' + th + '">관계 이름</th></tr></thead><tbody>' +
      m.rels.map(x => '<tr><td style="' + td + '">' + (WHEN_LABEL[x.when] || '계속') + '</td><td style="' + td + '">' + esc(cmName(m, x.a)) + '</td><td style="' + td + 'text-align:center;">' + (x.dir === 'both' ? '↔' : x.dir === 'ab' ? '→' : '—') + '</td><td style="' + td + '">' + esc(cmName(m, x.b)) + '</td><td style="' + td + '">' + esc(x.type) + '</td><td style="' + td + '">' + esc(trimS(x.label) || '-') + '</td></tr>').join('') + '</tbody></table>';
    h += '<h3 style="' + h3 + '">인물 프로필</h3>';
    m.chars.forEach(c => {
      const rows = profileRows(c, m);
      h += '<table style="' + tbl + '"><tbody><tr><td style="' + th + 'width:24%;">' + esc(trimS(c.name) || '(이름 없음)') + '</td><td style="' + th + '">' + esc(c.role) + '</td></tr>' + rows.map(x => row2(x[0], x[1])).join('') + '</tbody></table>';
    });
  }
  if (hasCF(r)) {
    const c = r.xo.conflictMap;
    h += '<h3 style="' + h3 + '">갈등 정리</h3><table style="' + tbl + '"><tbody>' + CF_LABELS.filter(l => trimS(c[l[0]])).map(l => row2(l[1], c[l[0]])).join('') + '</tbody></table>';
  }
  return h ? '<h2 style="font-size:14pt;margin:18px 0 6px;color:#1f5c4d;">선택 활동</h2>' + h : '';
}

export const actions = {
  plotTab: function (el) { S.plotTab = S.plotTab === el.dataset.t ? null : el.dataset.t; flush(); redrawStage(); },
  cmView: function (el) { S.cmView = el.dataset.v; refreshCM(); },
  cmRefOk: function (el) { const c = cmChar(S.cmCur); if (!c) return; c.refOk = c.refOk || {}; c.refOk[el.dataset.k] = el.checked; markX('charmap'); },
  cmAddChar: function () { cmAddCharModal(); },
  cmSaveChar: function () {
    const name = trimS(($('#cmNewName') || {}).value), role = ($('#cmNewRole') || {}).value || '그 밖의 인물';
    if (!name) { toast('인물 이름을 써 주세요.', true); return; }
    const m = cmMap(), pos = cmPos(m, role), key = !!roleOf(role).key;
    const c = { id: 'c' + (++m.seq), name, role, x: pos[0], y: pos[1], mode: key ? 'detail' : 'role', cards: { want: [], heart: [], fear: [] } };
    m.chars.push(c); markX('charmap');
    if (key) { refreshCM(); openCmProfile(c.id); } else { cmClose(); toast('‘' + name + '’을(를) 더했어요. 이름 카드를 누르면 역할과 특성을 쓸 수 있어요.'); }
  },
  cmAddRel: function () { if (cmMap().chars.length >= 2) cmRelModal(); },
  relPick: function (el) { document.querySelectorAll('#relTypes .rel-type').forEach(b => { b.classList.toggle('on', b === el); }); },
  cmSaveRel: function (el) {
    const a = $('#relA').value, b = $('#relB').value;
    if (a === b) { toast('서로 다른 두 인물을 골라 주세요.', true); return; }
    const on = $('#relTypes .rel-type.on'), type = on ? on.dataset.t : LIT.rels[0].name;
    const dirEl = document.querySelector('input[name="relDir"]:checked');
    const whenEl = document.querySelector('input[name="relWhen"]:checked');
    const v = { a, b, type, label: trimS($('#relLabel').value), dir: dirEl ? dirEl.value : 'none', when: whenEl ? whenEl.value : 'all' };
    const m = cmMap(), id = el.dataset.id;
    if (id) { const r = m.rels.filter(x => x.id === id)[0]; if (r) Object.assign(r, v); }
    else { v.id = 'r' + (++m.seq); m.rels.push(v); }
    markX('charmap'); cmClose();
  },
  cmEditRel: function (el) { cmRelModal(el.dataset.id); },
  cmDelRel: function (el) { const m = cmMap(); m.rels = m.rels.filter(x => x.id !== el.dataset.id); markX('charmap'); cmClose(); },
  cmOpen: function (el) { openCmProfile(el.dataset.id); },
  cmClose: function () { cmClose(); },
  cmMode: function (el) { const c = cmChar(S.cmCur); if (!c) return; c.mode = el.dataset.m; markX('charmap'); openCmProfile(c.id); },
  cmDelChar: function () {
    const c = cmChar(S.cmCur); if (!c) return;
    confirmBox('‘' + esc(trimS(c.name) || c.role) + '’을(를) 관계도에서 뺄까요? 이 인물과 이은 관계선도 함께 지워져요.', '빼기', true).then(ok => {
      if (!ok) { openCmProfile(c.id); return; }
      const m = cmMap();
      m.chars = m.chars.filter(x => x.id !== c.id);
      m.rels = m.rels.filter(x => x.a !== c.id && x.b !== c.id);
      markX('charmap'); S.cmModal = false; refreshCM(); refreshCF();
    });
  },
  cmPickRef: function (el) { const c = cmChar(S.cmCur); if (!c) return; S.cmRefK = el.dataset.k; openModal(cmRefHtml(c, S.cmRefK), { mid: true }); },
  cmRefToggle: function (el) {
    const c = cmChar(S.cmCur), n = Number(el.dataset.n), arr = c.cards[S.cmRefK] = c.cards[S.cmRefK] || [];
    const i = arr.indexOf(n);
    if (i >= 0) arr.splice(i, 1);
    else if (arr.length >= 2) { toast('참고 카드는 2장까지 고를 수 있어요. 고른 카드를 한 번 더 누르면 빠져요.', true); return; }
    else arr.push(n);
    markX('charmap');
    redrawModal(cmRefHtml(c, S.cmRefK), { mid: true });
  },
  cmRefDone: function () { openCmProfile(S.cmCur); },
  cmPickVal: function (el) { const c = cmChar(S.cmCur); if (!c) return; S.cmValK = el.dataset.k; openModal(cmValHtml(c, S.cmValK), { mid: true }); },
  cmShowAnti: function () {
    S.cmShowAnti = true;
    redrawModal(cmValHtml(cmChar(S.cmCur), S.cmValK), { mid: true });
  },
  cmValSel: function (el) { const c = cmChar(S.cmCur); if (!c) return; c[S.cmValK] = el.dataset.v; markX('charmap'); openCmProfile(c.id); },
  cmValAdd: function () {
    const text = trimS(($('#cvText') || {}).value);
    if (!text) { toast('카드 이름을 써 주세요.', true); return; }
    const m = cmMap(), c = cmChar(S.cmCur), id = 'v' + (++m.seq);
    m.customValues.push({ id, text, desc: trimS(($('#cvDesc') || {}).value) });
    c[S.cmValK] = 'u:' + id; markX('charmap'); openCmProfile(c.id);
    toast('직접 만든 카드를 더하고 골랐어요. 다른 인물도 이 카드를 고를 수 있어요.');
  },
  cmPng: function () {
    cmPngData(d => {
      if (!d) { toast('그림을 만들지 못했어요.', true); return; }
      S.cmModal = true;
      openModal('<div class="modal-head"><h3>인물 관계도 그림</h3><button class="btn ghost sm" data-act="cmClose">닫기</button></div><div class="modal-body"><img src="' + d + '" alt="인물 관계도" id="cmPngImg" class="u-w-100pc u-bd-1-solid-line u-br-10">' +
        '<p class="muted small u-mt-8">내려받기가 되지 않으면 그림을 오른쪽 클릭(휴대폰은 길게 누르기)해서 저장하세요. ‘구글 문서에 붙여넣기’를 하면 이 그림과 관계 표가 함께 들어가요.</p></div>' +
        '<div class="modal-foot"><a class="btn primary" href="' + d + '" download="' + esc((S.review.book.title || '인물') + ' 관계도.png') + '">그림 내려받기</a></div>', { mid: true });
    });
  },
  cfType: function (el) { const c = S.review.xo.conflictMap; setX('conflictMap.oppType', c.oppType === el.dataset.t ? '' : el.dataset.t); refreshCF(); },
  cfCand: function (el) { setX('conflictMap.opp', el.dataset.v); refreshCF(); },
};

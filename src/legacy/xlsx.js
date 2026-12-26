// 구글 시트에서 내려받은 엑셀 파일(.xlsx) 읽기. 옛 자료 옮기기에만 씀
import { strFromU8, unzipSync } from 'fflate';

const p2 = (n) => String(n).padStart(2, '0');
const DATE_IDS = { 14: 'yyyy-mm-dd', 15: 'd-mmm-yy', 16: 'd-mmm', 17: 'mmm-yy', 18: 'h:mm AM/PM', 19: 'h:mm:ss AM/PM', 20: 'h:mm', 21: 'h:mm:ss', 22: 'yyyy-mm-dd h:mm', 45: 'mm:ss', 46: 'h:mm:ss', 47: 'mm:ss' };
const bare = (code) => code.split(';')[0].replace(/\[[^\]]*\]/g, '');
const isDate = (code) => /[ymdhs]/i.test(bare(code).replace(/"[^"]*"|\\./g, ''));

/** 엑셀 날짜 숫자 → '2026-11-02 09:30:00' (시트에 보이던 시각 그대로) */
export function isoOf(serial) {
  const d = new Date(Math.round((serial - 25569) * 86400) * 1000);
  return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())}`;
}
/** 시트에 보이던 모양으로 (예: 3-5). 모르는 표시 형식이면 isoOf 그대로 */
export function shown(serial, code) {
  const iso = isoOf(serial), [Y, M, D, h, m, s] = iso.split(/[- :]/), c = bare(code);
  if (/mmm|ddd|am\/pm|오전/i.test(c)) return iso;
  let hour = false;
  return c.replace(/"([^"]*)"|\\(.)|y+|m+|d+|h+|s+/gi, (t, quoted, escaped) => {
    if (quoted !== undefined) return quoted;
    if (escaped !== undefined) return escaped;
    const k = t[0].toLowerCase(), pick = (v) => (t.length > 1 ? v : String(Number(v)));
    if (k === 'y') return t.length > 2 ? Y : Y.slice(2);
    if (k === 'h') { hour = true; return pick(h); }
    if (k === 's') return pick(s);
    if (k === 'm' && hour) { hour = false; return pick(m); }
    return pick(k === 'm' ? M : D);
  });
}

const colNo = (ref) => [...ref.replace(/\d+/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
const unescape = (t) => t.replace(/_x([0-9A-Fa-f]{4})_/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
/** 글 조각(t)을 이음. 한자 읽는 법(rPh)은 뺌 */
const textOf = (el) => unescape([...el.getElementsByTagName('t')].filter((t) => t.parentNode.nodeName !== 'rPh').map((t) => t.textContent).join(''));

/**
 * 파일 내용 → Map(시트 이름 → 줄 목록). 줄: { no: 시트의 줄 번호, cells: [칸] }
 * 칸: { text } 또는 날짜로 저장된 칸 { text: 보이던 모양, iso }
 */
export function readXlsx(bytes) {
  let files;
  try { files = unzipSync(bytes, { filter: (f) => /\.(xml|rels)$/.test(f.name) }); } catch { throw new Error('엑셀 파일(.xlsx)이 아니에요. 구글 시트에서 [파일 → 다운로드 → Microsoft Excel(.xlsx)]로 받은 파일을 골라 주세요.'); }
  const xml = (name) => {
    if (!files[name]) return null;
    const doc = new DOMParser().parseFromString(strFromU8(files[name]), 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error(`파일의 일부(${name})를 읽지 못했어요. 다시 내려받아 주세요.`);
    return doc;
  };
  const all = (node, tag) => [...(node?.getElementsByTagName(tag) ?? [])];
  const book = xml('xl/workbook.xml');
  if (!book) throw new Error('엑셀 파일(.xlsx)이 아니에요.');
  const strings = all(xml('xl/sharedStrings.xml'), 'si').map(textOf);
  const styles = xml('xl/styles.xml'), codes = { ...DATE_IDS };
  all(styles, 'numFmt').forEach((f) => { codes[f.getAttribute('numFmtId')] = f.getAttribute('formatCode'); });
  const formats = all(all(styles, 'cellXfs')[0], 'xf').map((x) => codes[x.getAttribute('numFmtId')] ?? '');
  const paths = Object.fromEntries(all(xml('xl/_rels/workbook.xml.rels'), 'Relationship').map((r) => [r.getAttribute('Id'), r.getAttribute('Target').replace(/^\/?(xl\/)?/, 'xl/')]));

  const cell = (c) => {
    const type = c.getAttribute('t'), v = c.getElementsByTagName('v')[0]?.textContent ?? '';
    if (type === 's') return { text: strings[Number(v)] ?? '' };
    if (type === 'inlineStr') return { text: textOf(c) };
    if (type === 'b') return { text: v === '1' ? 'TRUE' : 'FALSE' };
    const code = formats[Number(c.getAttribute('s') ?? 0)] ?? '';
    return !type || type === 'n' ? (v !== '' && isDate(code) ? { text: shown(Number(v), code), iso: isoOf(Number(v)) } : { text: v }) : { text: unescape(v) };
  };
  return new Map(all(book, 'sheet').map((s) => [s.getAttribute('name'), all(xml(paths[s.getAttribute('r:id')]), 'row').map((r) => {
    const cells = [];
    all(r, 'c').forEach((c) => { cells[colNo(c.getAttribute('r'))] = cell(c); });
    return { no: Number(r.getAttribute('r')), cells };
  })]));
}

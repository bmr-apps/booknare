// 옛 시트의 줄 → DB 함수(import_legacy)가 받는 모양. 화면과 DB 를 쓰지 않는 계산만 있음
// 옮기지 못한 줄과 살펴볼 칸은 자르거나 버리지 않고 모두 목록으로 돌려줌. 목록에는 학생 글을 담지 않고 시트의 자리만 적음
import { BOOK_FIELDS, SETTING_KINDS, SLOT_ORDER } from '../content.js';
import { parseX, progressOf } from '../progress.js';

const DEMO = '[시범]', CELL_MAX = 32767; // 엑셀 한 칸에 담기는 글자 수
const X_KINDS = { plot5: 'object', plot6: 'array', charmap: 'object', conflictMap: 'object', myqs: 'array', chips: 'object', picks: 'array' };
const now = new Date().toISOString(); // 시각이 비어 있는 줄에 씀
const Q_KINDS = ['expect', 'discuss', 'keywords', 'free'];

/** 시트 이름과 칸: 우리 이름 → 시트 첫 줄의 머리글 */
const SHEETS = {
  teachers: ['교사', { email: '이메일', name: '이름', active: '사용(Y/N)' }],
  students: ['학생', { email: '이메일', cohort: '기수', classNo: '반', number: '번호', name: '이름', createdAt: '처음 등록', updatedAt: '정보 수정' }],
  rooms: ['수업방', { id: '방 ID', name: '방 이름', year: '학년도', code: '입장 코드', teacher: '담당 교사', createdAt: '만든 날', archived: '보관(Y)' }],
  members: ['방명단', { room: '방 ID', email: '학생 이메일', joinedAt: '들어온 날' }],
  reviews: ['서평', {
    id: '서평 ID', email: '학생 이메일', genre: '갈래', title: '제목', author: '지은이', publisher: '출판사', period: '읽은 기간', reason: '고른 이유', createdAt: '만든 날', updatedAt: '마지막 저장',
    ...Object.fromEntries(SLOT_ORDER.map((k) => [k, new RegExp(`·${k} `)])),
    advice: '현재 제미나이 조언', adviceAt: '조언 저장 시각', revisionNote: '고친 점', tfOverall: '교사 피드백(전체)', tfStages: '교사 피드백(단계별 JSON)', tfBy: '피드백 교사', tfAt: '피드백 시각', tfSeen: '학생 확인(Y)', deleted: '삭제(Y)',
    finalTitle: '서평 제목', finalReview: '완성한 서평', plot5: '[선택] 5단 구성(JSON)', plot6: '[선택] 6줄 이야기(JSON)', charmap: '[선택] 인물 관계도·프로필(JSON)', conflictMap: '[선택] 갈등 정리(JSON)',
    room: '수업방 ID', chips: '고른 감정 카드(JSON)', picks: '고른 활동(JSON)', myqs: '내가 만든 질문(JSON)', imported: '친구에게서 가져온 칸(JSON)', shared: '친구 공개(Y)', sharedAt: '공개 시각',
  }],
  log: ['조언기록', {}],
  settings: ['프롬프트·예시', { id: '설정 키', scope: '범위(default/방 ID)', kind: '종류', value: '내용', by: '고친 사람', at: '고친 시각' }],
  rounds: ['일지회차', { id: '회차 ID', room: '수업방 ID', no: '회차', date: '날짜', range: '읽을 범위', qKind: '오늘의 질문 종류', qText: '오늘의 질문', createdAt: '만든 시각', deleted: '삭제(Y)' }],
  journals: ['독서일지', {
    id: '일지 ID', review: '서평 ID', round: '회차 ID', pages: '읽은 쪽', summary: '오늘 읽은 내용', quote: '인상 깊은 문장', quotePage: '문장 쪽수', quoteWhy: '고른 이유', learn: '배운 점', feel: '느낀 점', wonder: '궁금한 점',
    qKind: '오늘의 질문 종류', qText: '오늘의 질문', qAnswer: '오늘의 질문 답(JSON)', createdAt: '만든 시각', updatedAt: '고친 시각', deleted: '삭제(Y)',
  }],
  comments: ['일지댓글', { id: '댓글 ID', journal: '일지 ID', author: '쓴 사람', text: '댓글', at: '시각', deleted: '삭제(Y)' }],
  groups: ['토의방', { id: '토의방 ID', room: '수업방 ID', no: '모둠 번호(교사 편성)', members: '참여 학생(JSON)', updatedAt: '고친 시각', kind: '종류(team/open)', name: '토의방 이름', code: '입장 코드', by: '연 사람', closed: '닫음(Y)', createdAt: '연 시각', deleted: '삭제(Y)' }],
  sessions: ['토의', { id: '토의 ID', group: '모둠 ID', title: '토의 이름', bookMode: '책(auto/same/diff)', advice: '제미나이 답', adviceBy: '붙여 넣은 학생', adviceAt: '붙여 넣은 시각', summary: '모둠 정리', summaryBy: '정리한 학생', summaryAt: '정리 시각', by: '만든 사람', createdAt: '만든 시각', deleted: '삭제(Y)' }],
  shares: ['토의공유', { id: '공유 ID', session: '토의 ID', email: '학생 이메일', kind: '종류(review/journal)', ref: '서평·일지 ID', topic: '내가 낸 논제', at: '시각' }],
  gifts: ['서평 보내기', {}],
  peer_feedback: ['친구 피드백', { id: '피드백 ID', review: '서평 ID', author: '피드백 쓴 학생', text: '피드백', at: '시각', deleted: '삭제(Y)' }],
  lines: ['토의기록', { id: '기록 ID', session: '토의 ID', author: '쓴 학생', text: '내용', at: '시각', deleted: '삭제(Y)' }],
  tails: ['꼬리질문', { id: '꼬리 질문 ID', review: '서평 ID', slot: '질문 칸', author: '질문한 학생', text: '꼬리 질문', at: '시각', reply: '답', replyAt: '답한 시각', deleted: '삭제(Y)' }],
};
export const KIND_LABEL = {
  teachers: '교사', students: '학생 정보', rooms: '수업방', members: '방 명단', settings: '프롬프트·예시', reviews: '서평', peer_feedback: '친구 피드백', rounds: '일지 회차', journals: '독서 일지', comments: '일지 댓글',
  groups: '토의방', sessions: '토의', shares: '토의에 공유한 글', lines: '토의 기록', tails: '꼬리 질문', log: '조언의 지난 기록', gifts: '서평 보내기 기록',
};

/** 옮기지 않는 줄. plan: 처음부터 옮기지 않기로 한 것(지운 글, 시범방 …) */
class Skip extends Error { constructor(why, plan = false) { super(why); this.plan = plan; } }
const byDesign = (why) => new Skip(why, true);

/** sheets: readXlsx 결과, adminEmail: 담당 교사를 알 수 없을 때 대신 적을 사람 */
export function convert(sheets, adminEmail) {
  const missing = Object.values(SHEETS).map(([name]) => name).filter((n) => !sheets.has(n));
  if (missing.length) throw new Error(`책나래 ver2 시트가 아니에요. 이 파일에 없는 시트: ${missing.join(', ')}`);

  const data = { people: [], imports: [] }, total = {}, skipped = {}, problems = [], checks = [], why = {};
  /** 시트 한 장을 줄마다 옮김. make 가 돌려준 것을 모으고, Skip 은 까닭과 함께 적어 둠 */
  function each(kind, make) {
    const [sheet, cols] = SHEETS[kind], [head, ...rows] = sheets.get(sheet);
    const titles = (head?.cells ?? []).map((c) => c?.text.trim() ?? '');
    const at = Object.fromEntries(Object.entries(cols).map(([k, t]) => [k, titles.findIndex((h) => (t instanceof RegExp ? t.test(h) : h === t))]));
    const lost = Object.keys(at).filter((k) => at[k] < 0);
    if (lost.length) throw new Error(`‘${sheet}’ 시트의 첫 줄에서 칸 이름을 찾지 못했어요: ${lost.map((k) => (cols[k] instanceof RegExp ? k : cols[k])).join(', ')}`);
    const out = [], seen = new Set();
    skipped[kind] = {}; why[kind] = new Map(); total[kind] = 0;
    rows.filter((r) => r.cells.some((c) => c?.text.trim())).forEach((r) => {
      total[kind]++;
      const where = (k) => ({ sheet, row: r.no, col: k ? titles[at[k]] : '' });
      const o = {
        where, note: (k, msg) => checks.push({ ...where(k), why: msg }),
        /** 글 칸 */
        text(k, max = Infinity) {
          const c = r.cells[at[k]], v = (c?.text ?? '').trim();
          if (c?.iso) o.note(k, `시트가 글을 날짜로 바꾸어 저장한 칸이에요. ‘${v}’(으)로 옮겨요.`);
          if (v.length >= CELL_MAX) o.note(k, '엑셀 한 칸에 담기는 길이를 꽉 채운 글이에요. 뒷부분이 잘렸는지 옛 시트와 견주어 보세요.');
          if (v.length > max) throw new Skip(`‘${titles[at[k]]}’ 칸이 ${v.length}자예요. 새 앱은 ${max}자까지 받아요.`);
          return v;
        },
        /** 그대로 비교하는 값(ID, Y 표시) */
        raw: (k) => (r.cells[at[k]]?.text ?? '').trim(),
        yes: (k) => o.raw(k) === 'Y',
        /** 시각 → 한국 시간. 비었거나 모르는 모양이면 null */
        time(k) {
          const m = /^(\d{4}-\d\d-\d\d)(?:[ T](\d\d?):(\d\d)(?::(\d\d))?)?/.exec(r.cells[at[k]]?.iso ?? o.raw(k));
          return m ? `${m[1]}T${(m[2] ?? '0').padStart(2, '0')}:${m[3] ?? '00'}:${m[4] ?? '00'}+09:00` : null;
        },
        /** JSON 칸. 깨졌으면 비우고 알림 */
        json(k, type) {
          const s = o.raw(k), empty = type === 'array' ? [] : {};
          if (!s) return empty;
          try { const v = JSON.parse(s); if (v && typeof v === 'object' && Array.isArray(v) === (type === 'array')) return v; } catch { /* 아래에서 알림 */ }
          o.note(k, '내용이 깨져 있어 이 칸만 비우고 옮겨요.');
          return empty;
        },
        who(k) { return person(o.raw(k)) ?? fail(`‘${titles[at[k]]}’ 칸이 학교 메일(@bmrschool.org)이 아니에요.`); },
      };
      const id = 'id' in cols ? o.raw('id') : '';
      try {
        if ('deleted' in cols && o.yes('deleted')) throw byDesign('지운 것');
        if ('id' in cols && !id) throw new Skip('ID 가 비어 있어요.');
        const x = make(o, id);
        if (seen.has(x.id)) throw new Skip('같은 ID 가 두 번 있어 첫 줄만 옮겨요.');
        seen.add(x.id);
        out.push(x);
      } catch (e) {
        if (!(e instanceof Skip)) throw e;
        if (id && !seen.has(id)) why[kind].set(id, e);
        if (e.plan) skipped[kind][e.message] = (skipped[kind][e.message] ?? 0) + 1; else problems.push({ kind, ...where(), why: e.message });
      }
    });
    data[kind] = out;
    return new Map(out.map((x) => [x.id, x]));
  }
  const fail = (msg) => { throw new Skip(msg); };
  function person(v) {
    const e = v.toLowerCase();
    return /^[^@\s]+@bmrschool\.org$/.test(e) ? e : null;
  }
  /** 딸린 자료: 부모가 옮겨지지 않으면 함께 옮기지 않음 */
  function parent(map, kind, id) {
    const p = map.get(id);
    if (p) return p;
    const e = why[kind].get(id);
    if (e?.plan) throw byDesign(e.message.startsWith('옮기지 않는') ? e.message : `옮기지 않는 ${KIND_LABEL[kind]}에 딸린 것`);
    throw new Skip(e ? `딸려 있는 ${KIND_LABEL[kind]}을(를) 옮기지 못해요.` : `딸려 있는 ${KIND_LABEL[kind]}이(가) 시트에 없어요.`);
  }

  /* ───────── 사람과 수업방 ───────── */
  const nameOf = new Map(); // 교사 이름 → 메일 (피드백에는 이름만 적혀 있음)
  each('teachers', (o) => {
    const id = o.who('email'), name = o.text('name') || id.split('@')[0];
    nameOf.set(name, nameOf.has(name) ? null : id);
    return { id, name, active: o.raw('active') !== 'N' };
  });
  const num = (o, k, max) => { const v = o.raw(k).replace(/\.0+$/, ''); return /^\d{1,4}$/.test(v) && Number(v) <= max ? Number(v) : null; };
  each('students', (o) => {
    const id = o.who('email'), demo = o.raw('classNo') === '시범', created = o.time('createdAt') ?? o.time('updatedAt') ?? now;
    const row = { id, cohort: num(o, 'cohort', 999) ?? (demo ? 0 : fail('기수가 숫자가 아니에요.')), class_no: o.text('classNo', 20) || fail('반이 비어 있어요.'), number: num(o, 'number', 999) ?? (demo ? 0 : fail('번호가 숫자가 아니에요.')), name: o.text('name', 40) || fail('이름이 비어 있어요.') };
    return { ...row, created_at: created, updated_at: o.time('updatedAt') ?? created };
  });
  const rooms = each('rooms', (o, id) => {
    const name = o.text('name', 100) || fail('방 이름이 비어 있어요.');
    if (name.startsWith(DEMO)) throw byDesign('[시범] 방');
    let teacher = person(o.raw('teacher'));
    if (!teacher) { o.note('teacher', '담당 교사의 학교 메일이 없어 지금 옮기는 관리자를 담당으로 적어요.'); teacher = person(adminEmail); }
    const year = num(o, 'year', 2999);
    return { id, name, school_year: year >= 2000 ? year : fail('학년도가 네 자리 숫자가 아니에요.'), code: o.raw('code'), teacher, archived: o.yes('archived'), created_at: o.time('createdAt') ?? now };
  });
  const joined = [];
  each('members', (o) => {
    const email = o.who('email'), at = o.time('joinedAt') ?? now, room = o.raw('room');
    joined.push({ room, email, at });
    parent(rooms, 'rooms', room);
    return { id: `${room}|${email}`, room, email, joined_at: at };
  });
  const memberIds = new Set(data.members.map((m) => m.id));
  /** 옛 앱과 같은 규칙: 서평에 방이 없으면 가장 나중에 들어간 방 */
  const lastRoom = (email) => joined.filter((m) => m.email === email).sort((a, b) => (a.at < b.at ? -1 : 1)).at(-1)?.room ?? '';

  each('settings', (o, id) => {
    const scope = o.raw('scope'), kind = o.raw('kind'), def = SETTING_KINDS.find((k) => k.kind === kind);
    if (!def) throw new Skip('새 앱에 없는 설정이에요.');
    if (scope !== 'default') parent(rooms, 'rooms', scope);
    const value = o.text('value', 45000) || fail('내용이 비어 있어요.');
    if (def.type === 'examples') { try { JSON.parse(value); } catch { throw new Skip('내용이 깨져 있어요.'); } }
    return { id, room: scope === 'default' ? null : scope, kind, value, by: person(o.raw('by')), at: o.time('at') ?? now };
  });

  /* ───────── 서평과 일지 ───────── */
  const reviews = each('reviews', (o, id) => {
    const email = o.who('email'), room = o.raw('room') || lastRoom(email);
    if (room) parent(rooms, 'rooms', room);
    let genre = o.raw('genre') || 'literary';
    if (!['literary', 'nonfiction'].includes(genre)) { o.note('genre', '갈래를 알 수 없어 문학으로 옮겨요.'); genre = 'literary'; }
    const book = Object.fromEntries([...BOOK_FIELDS.map((f) => f.key), 'publisher'].map((k) => [k, o.text(k)]));
    const answers = Object.fromEntries(SLOT_ORDER.map((k) => [k, o.text(k)]));
    const x = Object.fromEntries(Object.entries(X_KINDS).map(([k, type]) => { const v = o.json(k, type); return [k, Object.keys(v).length ? JSON.stringify(v) : '']; }));
    const final = { title: o.text('finalTitle'), text: o.text('finalReview') };
    Object.entries({ ...book, ...answers, finalReview: final.text }).forEach(([k, v]) => { if (v.length > 20000) o.note(k, '20,000자가 넘어요. 그대로 옮기지만, 새 앱에서 고치려면 글을 줄여야 해요.'); });
    if (o.raw('revisionNote')) skipped.reviews['‘고친 점’ 칸 (서평은 옮김)'] = (skipped.reviews['‘고친 점’ 칸 (서평은 옮김)'] ?? 0) + 1;
    const updated = o.time('updatedAt') ?? o.time('createdAt') ?? now;
    const stages = Object.fromEntries(Object.entries(o.json('tfStages', 'object')).filter(([, v]) => typeof v === 'string' && v.trim())), overall = o.text('tfOverall'), by = o.raw('tfBy');
    let fbBy = null;
    if (overall || Object.keys(stages).length) {
      fbBy = nameOf.get(by) ?? person(by) ?? (by === '관리자' ? person(adminEmail) : null);
      if (!fbBy) { fbBy = rooms.get(room)?.teacher ?? person(adminEmail); o.note('tfBy', '피드백을 쓴 교사를 찾지 못해 담당 교사가 쓴 것으로 옮겨요.'); }
    }
    marks(o, id);
    return {
      id, email, room: room || null, genre, ...Object.fromEntries(['title', 'author', 'publisher', 'period', 'reason'].map((k) => [k, book[k]])),
      work: Object.fromEntries(Object.entries({ ...answers, ...x }).filter(([, v]) => v)), final_title: final.title, final_text: final.text, ...progressOf(parseX({ genre, book, answers, x })),
      shared_at: o.yes('shared') && room ? o.time('sharedAt') ?? updated : null, advice: o.text('advice', 45000), advice_at: o.time('adviceAt') ?? updated,
      fb_overall: overall, fb_stages: stages, fb_by: fbBy, fb_at: o.time('tfAt') ?? updated, fb_seen: o.yes('tfSeen'), created_at: o.time('createdAt') ?? updated, updated_at: updated,
    };
  });
  /** 친구에게서 가져온 칸 표시. 일지 쪽에는 이름만 있어 같은 서평의 다른 칸에서 메일을 찾음 */
  function marks(o, review) {
    const list = Object.entries(o.json('imported', 'object')).filter(([, m]) => m && typeof m === 'object');
    const mail = new Map(list.filter(([, m]) => m.fromEmail).map(([, m]) => [m.from, m.fromEmail]));
    list.forEach(([key, m]) => {
      const from = person(String(m.fromEmail ?? mail.get(m.from) ?? ''));
      if (!from) { o.note('imported', '일지를 보낸 친구의 메일이 없어 ‘가져옴’ 표시 하나를 옮기지 못해요. (글은 옮김)'); return; }
      const at = /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(m.at) ? `${m.at.replace(' ', 'T')}+09:00` : now;
      data.imports.push({ id: `${review}|${key}`, review, key, journal: key.startsWith('j:') ? key.slice(2) : '', from, at });
    });
  }
  each('peer_feedback', (o, id) => {
    const review = parent(reviews, 'reviews', o.raw('review')).id, text = o.text('text', 1000);
    return { id, review, author: o.who('author'), text: text.length >= 2 ? text : fail('피드백이 비어 있어요.'), at: o.time('at') ?? now };
  });
  const rounds = each('rounds', (o, id) => {
    const room = parent(rooms, 'rooms', o.raw('room')).id, date = o.time('date')?.slice(0, 10) ?? null, no = num(o, 'no', 999);
    if (!date && o.raw('date')) o.note('date', '날짜를 읽지 못해 비우고 옮겨요.');
    return { id, room, no: no || fail('회차가 숫자가 아니에요.'), date, range: o.text('range', 200), q_kind: Q_KINDS.includes(o.raw('qKind')) ? o.raw('qKind') : 'free', q_text: o.text('qText', 1000), created_at: o.time('createdAt') ?? now };
  });
  const journals = each('journals', (o, id) => {
    const r = parent(reviews, 'reviews', o.raw('review')), updated = o.time('updatedAt') ?? o.time('createdAt') ?? now, round = rounds.get(o.raw('round'));
    return {
      id, review: r.id, round: round && round.room === r.room ? round.id : null, pages: o.text('pages'), summary: o.text('summary'), quote: o.text('quote'), quote_page: o.text('quotePage'), quote_why: o.text('quoteWhy'),
      learn: o.text('learn'), feel: o.text('feel'), wonder: o.text('wonder'), q_kind: o.raw('qKind'), q_text: o.text('qText'), q_answer: o.json('qAnswer', 'object'), created_at: o.time('createdAt') ?? updated, updated_at: updated,
    };
  });
  data.imports = data.imports.filter((m) => reviews.has(m.review) && (!m.journal || journals.has(m.journal)));
  each('comments', (o, id) => ({ id, journal: parent(journals, 'journals', o.raw('journal')).id, author: o.who('author'), text: o.text('text', 2000) || fail('댓글이 비어 있어요.'), at: o.time('at') ?? now }));

  /* ───────── 모둠 토의 ───────── */
  const talk = sheets.get('토의'), groupCol = talk[0]?.cells.findIndex((c) => c?.text === '모둠 ID');
  const talked = new Set(talk.slice(1).map((r) => r.cells[groupCol]?.text.trim())), nos = new Set();
  const groups = each('groups', (o, id) => {
    const room = parent(rooms, 'rooms', o.raw('room')), team = o.raw('kind') !== 'open', all = o.json('members', 'array').map((e) => person(String(e))).filter(Boolean);
    const members = [...new Set(all)].filter((e) => memberIds.has(`${room.id}|${e}`));
    if (team && !all.length && !talked.has(id)) throw byDesign('학생도 토의도 없는 모둠');
    let no = team ? num(o, 'no', 99) : null;
    const name = o.text('name', 60) || (no ? `${no}모둠` : '토의방');
    if (team && (!no || no > 10 || nos.has(`${room.id}|${no}`))) { o.note('no', '새 앱의 모둠 번호는 1~10이라, 이름이 같은 토의방으로 옮겨요.'); no = null; }
    nos.add(`${room.id}|${no}`);
    const created = o.time('createdAt') ?? o.time('updatedAt') ?? now;
    return { id, room: room.id, no, name, code: o.raw('code'), members, by: person(o.raw('by')) ?? room.teacher, closed: o.yes('closed'), created_at: created, updated_at: o.time('updatedAt') ?? created };
  });
  const sessions = each('sessions', (o, id) => {
    const g = parent(groups, 'groups', o.raw('group')), mode = o.raw('bookMode');
    const by = (k, text) => (text ? person(o.raw(k)) : null);
    const advice = o.text('advice', 45000), summary = o.text('summary', 20000);
    return {
      id, group: g.id, title: o.text('title', 100) || '토의', book_mode: ['same', 'diff'].includes(mode) ? mode : 'auto', advice, advice_by: by('adviceBy', advice), advice_at: advice ? o.time('adviceAt') : null,
      summary, summary_by: by('summaryBy', summary), summary_at: summary ? o.time('summaryAt') : null, by: person(o.raw('by')) ?? g.by, created_at: o.time('createdAt') ?? now,
    };
  });
  each('shares', (o) => {
    const s = parent(sessions, 'sessions', o.raw('session')), email = o.who('email'), journal = o.raw('kind') === 'journal';
    const ref = parent(journal ? journals : reviews, journal ? 'journals' : 'reviews', o.raw('ref'));
    if ((journal ? reviews.get(ref.review) : ref).email !== email) throw new Skip('다른 학생의 글이 공유되어 있어요.');
    if (!groups.get(s.group).members.includes(email)) throw byDesign('토의방에서 나간 학생이 공유한 것');
    return { id: `${s.id}|${email}`, session: s.id, email, review: journal ? null : ref.id, journal: journal ? ref.id : null, topic: o.text('topic', 1000), at: o.time('at') ?? now };
  });
  each('lines', (o, id) => ({ id, session: parent(sessions, 'sessions', o.raw('session')).id, author: o.who('author'), text: o.text('text', 3000) || fail('내용이 비어 있어요.'), at: o.time('at') ?? now }));
  each('tails', (o, id) => {
    const reply = o.text('reply', 2000);
    return { id, review: parent(reviews, 'reviews', o.raw('review')).id, slot: /^[ficerm][1-4]$/.test(o.raw('slot')) ? o.raw('slot') : fail('어느 질문에 단 것인지 알 수 없어요.'), author: o.who('author'), text: o.text('text', 1000) || fail('꼬리 질문이 비어 있어요.'), at: o.time('at') ?? now, reply, reply_at: reply ? o.time('replyAt') : null };
  });

  // 옮기지 않기로 한 시트는 줄 수만 셈
  each('log', () => { throw byDesign('옮기지 않기로 한 기록'); });
  each('gifts', () => { throw byDesign('옮기지 않기로 한 기록'); });
  delete data.log;
  delete data.gifts;
  // 옮기는 줄에 나오는 사람만 계정을 만듦
  const EMAIL_KEYS = ['email', 'teacher', 'author', 'by', 'advice_by', 'summary_by', 'fb_by', 'from'];
  data.people = [...new Set([...data.teachers, ...data.students].map((x) => x.id).concat(Object.values(data).flat().flatMap((x) => [...EMAIL_KEYS.map((k) => x[k]), ...(x.members ?? [])]).filter((v) => v && person(v))))]; // 서평의 author 는 책 지은이라 메일이 아니면 뺌
  return { data, total, skipped, problems, checks };
}

// 화면들이 함께 쓰는 상태. 로그인한 사람이 바뀌면 resetState() 로 처음 상태가 됩니다.
export const S = {};
const TIMERS = ['saveTimer', 'retryTimer', 'jTimer', 'jRetry', 'bkTimer', 'searchTimer', 'sessTimer'];

export function resetState() {
  TIMERS.forEach((t) => clearTimeout(S[t]));
  Object.keys(S).forEach((k) => delete S[k]);
  Object.assign(S, {
    me: null, view: '', session: Symbol('login'), // session: 늦게 온 응답이 다른 사람 화면에 섞이지 않게
    // 수업방
    myRooms: null, justJoined: null, rooms: null, giftAllowed: true, rosterId: null, roster: null, rsel: {}, teachers: null,
    roomFilter: { year: 'all', mine: false, archived: false },
    // 서평 편집기
    home: null, nr: null, review: null, stage: 0, tab: 'write', dirty: {}, inflight: false, jDirty: {}, drawer: false, adviceEdit: {}, exOpen: {}, cmView: 'all',
    peerOpen: {}, tailEdit: null, gift: null,
    // 모둠 토의
    groups: null, tgroups: null, rosterTeams: [], tgRoom: null, sess: null, sessId: null, sessFrom: '', sessSet: null, sessMine: null, sessDraft: null, sumEdit: false, sumDraft: null, sumBase: 0, sessAdvEdit: false,
    // 교사
    dash: null, dashFilter: 'all', dashSort: 'class', dashWait: false, search: '', ov: null, ovTab: 'reviews', tr: null, trTab: 'fb', settings: null, pScope: 'default', pKind: 'review',
    legacy: null, lg: null, stage3Open: false,
    // 일지 모음·친구들 서평·학부모
    feed: null, feedRoom: '', feedAssign: 'all', pubs: null, pub: null, children: null, childId: null, finals: null, final: null,
  });
}
resetState();

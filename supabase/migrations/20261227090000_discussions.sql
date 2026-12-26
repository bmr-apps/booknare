-- 책나래 3단계 (1/2): 모둠 토의 · 꼬리 질문
-- 규칙
--  * 표는 브라우저에서 바로 읽을 수 없습니다(정책과 권한을 주지 않음). 모두 아래 함수로만 읽고 씁니다.
--    친구에게는 공유한 글의 정해진 칸만 돌려주므로 제미나이 조언·교사 피드백·쓰는 중인 다른 서평이 새지 않습니다.
--  * 수업방 명단에서 빠지면 토의방에서, 토의방에서 빠지면 공유한 글에서도 저절로 빠집니다(트리거).
--  * 학부모는 people 표에 없어 my_id() 가 비므로 여기 함수로는 아무것도 볼 수 없습니다.

-- ───────────── 표 ─────────────
create table booknare.discuss_groups (
  id uuid primary key default gen_random_uuid(),
  legacy_id text unique,                          -- 옛 시트 자료 이전용
  room_id uuid not null references booknare.rooms(id),
  kind text not null check (kind in ('team', 'open')), -- team: 교사가 명단에서 짠 모둠, open: 코드·목록으로 들어오는 토의방
  no int check (no between 1 and 10),             -- team 만: 모둠 번호
  name text not null check (btrim(name) <> '' and length(name) <= 60),
  code text unique check (code ~ '^[A-Z2-9]{5}$'), -- open 만: 입장 코드
  created_by uuid not null references booknare.people(id),
  closed_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  check ((kind = 'team') = (no is not null))
);
create unique index on booknare.discuss_groups (room_id, no) where kind = 'team' and deleted_at is null;

create table booknare.discuss_members (
  group_id uuid not null references booknare.discuss_groups(id),
  person_id uuid not null references booknare.people(id),
  joined_at timestamptz not null default clock_timestamp(),
  primary key (group_id, person_id)
);
create index on booknare.discuss_members (person_id);

create table booknare.discuss_sessions (
  id uuid primary key default gen_random_uuid(),
  legacy_id text unique,
  group_id uuid not null references booknare.discuss_groups(id),
  title text not null check (length(title) between 1 and 100),
  book_mode text not null default 'auto' check (book_mode in ('auto', 'same', 'diff')),
  advice text not null default '' check (length(advice) <= 45000), -- 학생이 붙여 넣은 제미나이 답
  advice_by uuid references booknare.people(id),
  advice_at timestamptz,
  summary text not null default '' check (length(summary) <= 20000), -- 모둠 정리
  summary_by uuid references booknare.people(id),
  summary_at timestamptz,
  summary_rev int not null default 0,             -- 정리를 저장할 때마다 1씩: 둘이 동시에 고쳤는지 확인
  rev bigint not null default 0,                  -- 무엇이든 바뀌면 1씩: 화면이 새로 받을지 확인
  created_by uuid not null references booknare.people(id),
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);
create index on booknare.discuss_sessions (group_id);

create table booknare.discuss_shares (
  session_id uuid not null references booknare.discuss_sessions(id),
  person_id uuid not null references booknare.people(id),
  review_id uuid references booknare.reviews(id),
  journal_id uuid references booknare.journals(id),
  topic text not null default '' check (length(topic) <= 1000), -- 내가 낸 논제
  at timestamptz not null default now(),
  primary key (session_id, person_id),
  check (num_nonnulls(review_id, journal_id) = 1)
);
create index on booknare.discuss_shares (review_id);
create index on booknare.discuss_shares (person_id);

create table booknare.discuss_lines (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references booknare.discuss_sessions(id),
  author_id uuid not null references booknare.people(id),
  text text not null check (btrim(text) <> '' and length(text) <= 3000),
  at timestamptz not null default now()
);
create index on booknare.discuss_lines (session_id);
create index on booknare.discuss_lines (author_id);

create table booknare.tail_questions (
  id uuid primary key default gen_random_uuid(),
  legacy_id text unique,
  review_id uuid not null references booknare.reviews(id),
  slot text not null check (slot ~ '^[ficerm][1-4]$'),
  author_id uuid not null references booknare.people(id),
  text text not null check (btrim(text) <> '' and length(text) <= 1000),
  at timestamptz not null default now(),
  reply text not null default '' check (length(reply) <= 2000),
  replied_at timestamptz
);
create index on booknare.tail_questions (review_id);

alter table booknare.discuss_groups   enable row level security;
alter table booknare.discuss_members  enable row level security;
alter table booknare.discuss_sessions enable row level security;
alter table booknare.discuss_shares   enable row level security;
alter table booknare.discuss_lines    enable row level security;
alter table booknare.tail_questions   enable row level security;
revoke all on booknare.discuss_groups, booknare.discuss_members, booknare.discuss_sessions, booknare.discuss_shares,
              booknare.discuss_lines, booknare.tail_questions from anon, authenticated;

-- ───────────── 권한 확인 도우미 (밖에서는 부를 수 없음) ─────────────
create function booknare.in_group(p_group uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from booknare.discuss_members m join booknare.discuss_groups g on g.id = m.group_id
                  where m.group_id = p_group and m.person_id = booknare.my_id() and g.deleted_at is null)
$$;
create function booknare.edits_group(p_group uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from booknare.discuss_groups g where g.id = p_group and g.deleted_at is null and booknare.can_edit_room(g.room_id))
$$;
-- 닫힌 토의방과 보관한 수업방은 보기만
create function booknare.group_open(p_group uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from booknare.discuss_groups g join booknare.rooms r on r.id = g.room_id
                  where g.id = p_group and g.deleted_at is null and g.closed_at is null and not r.archived)
$$;
create function booknare.reads_session(p_session uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from booknare.discuss_sessions s join booknare.discuss_groups g on g.id = s.group_id
                  where s.id = p_session and s.deleted_at is null and g.deleted_at is null and (booknare.is_teacher() or booknare.in_group(g.id)))
$$;
-- 토의에 쓰기 전에 확인. 쓰는 동안 토의방에서 빠지지 않게 내 참여 줄을 잠그고, 판 번호를 올림
create function booknare.write_session(p_session uuid) returns booknare.discuss_sessions
language plpgsql security definer set search_path = '' as $$
declare s booknare.discuss_sessions;
begin
  select * into s from booknare.discuss_sessions where id = p_session and deleted_at is null;
  perform 1 from booknare.discuss_members where group_id = s.group_id and person_id = booknare.my_id() for share;
  if not found or not booknare.in_group(s.group_id) then raise exception '토의를 찾을 수 없습니다. 내가 들어간 토의방의 토의만 쓸 수 있어요.'; end if;
  if not booknare.group_open(s.group_id) then raise exception '닫힌 토의방이라 보기만 할 수 있어요.'; end if;
  update booknare.discuss_sessions set rev = rev + 1 where id = p_session and deleted_at is null returning * into s;
  if s.id is null then raise exception '토의를 찾을 수 없습니다.'; end if;
  return s;
end $$;
create function booknare.touch_group(p_group uuid) returns void
language sql security definer set search_path = '' as $$
  update booknare.discuss_sessions set rev = rev + 1 where group_id = p_group and deleted_at is null
$$;
-- 내가 들어간 토의방에 공유된 친구 서평인가? p_write: 열려 있는 토의방만
create function booknare.shared_with_me(p_review uuid, p_write boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from booknare.discuss_shares h
      join booknare.discuss_sessions s on s.id = h.session_id and s.deleted_at is null
      join booknare.discuss_members owner on owner.group_id = s.group_id and owner.person_id = h.person_id
      join booknare.reviews r on r.id = h.review_id and r.deleted_at is null
     where h.review_id = p_review and h.person_id <> booknare.my_id() and booknare.in_group(s.group_id)
       and (not p_write or booknare.group_open(s.group_id)))
$$;

-- ───────────── 빠지면 함께 사라지게 ─────────────
create function booknare.leave_groups() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from booknare.discuss_members m using booknare.discuss_groups g
   where g.id = m.group_id and g.room_id = old.room_id and m.person_id = old.person_id;
  return old;
end $$;
create trigger leave_groups after delete on booknare.members for each row execute function booknare.leave_groups();

create function booknare.drop_shares() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from booknare.discuss_shares h using booknare.discuss_sessions s
   where s.id = h.session_id and s.group_id = old.group_id and h.person_id = old.person_id;
  perform booknare.touch_group(old.group_id);
  return old;
end $$;
create trigger drop_shares after delete on booknare.discuss_members for each row execute function booknare.drop_shares();

-- ───────────── 토의방 목록 ─────────────
create function booknare.group_json(g booknare.discuss_groups, p_full boolean) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', g.id, 'roomId', g.room_id, 'kind', g.kind, 'no', g.no, 'name', g.name, 'closed', g.closed_at is not null,
      'createdBy', g.created_by, 'byTeacher', exists (select 1 from booknare.staff s where s.person_id = g.created_by), 'createdAt', g.created_at,
      'members', (select coalesce(jsonb_agg(m.person_id order by m.joined_at), '[]') from booknare.discuss_members m where m.group_id = g.id))
    || case when p_full then jsonb_build_object('code', g.code, 'sessions', (
        select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title, 'createdAt', s.created_at, 'by', s.created_by,
                 'hasAdvice', s.advice <> '', 'hasSummary', s.summary <> '') order by s.created_at desc), '[]')
          from booknare.discuss_sessions s where s.group_id = g.id and s.deleted_at is null)) else '{}' end
$$;
-- 학생: 내 토의방과, 내 수업방에서 들어갈 수 있는 토의방(이름과 참여 학생만)
create function booknare.my_groups() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'mine', (select coalesce(jsonb_agg(booknare.group_json(g, true) order by g.closed_at is not null, g.created_at desc), '[]')
               from booknare.discuss_groups g where booknare.in_group(g.id)),
    'open', (select coalesce(jsonb_agg(booknare.group_json(g, false) order by g.created_at desc), '[]')
               from booknare.discuss_groups g where g.kind = 'open' and booknare.group_open(g.id) and booknare.in_room(g.room_id) and not booknare.in_group(g.id)))
$$;
create function booknare.teacher_groups(p_room uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(booknare.group_json(g, true) order by g.kind desc, g.no, g.created_at desc), '[]')
    from booknare.discuss_groups g where g.room_id = p_room and g.deleted_at is null and booknare.is_teacher()
$$;

-- ───────────── 토의방 만들기 · 들어가기 · 고치기 ─────────────
-- 한 토의방은 6명까지 (학생 A~F). 동시에 들어와도 넘지 않게 토의방 줄을 잠금
create function booknare.add_to_group(p_group uuid, p_person uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare g booknare.discuss_groups;
begin
  select * into g from booknare.discuss_groups where id = p_group and deleted_at is null for update;
  if g.id is null then raise exception '토의방을 찾을 수 없습니다.'; end if;
  if exists (select 1 from booknare.discuss_members where group_id = p_group and person_id = p_person) then return; end if;
  perform 1 from booknare.members where room_id = g.room_id and person_id = p_person for key share;
  if not found then raise exception '같은 수업방 학생만 들어갈 수 있어요.'; end if;
  if (select count(*) from booknare.discuss_members where group_id = p_group) >= 6 then raise exception '토의방이 꽉 찼어요. 한 방에 6명까지 들어갈 수 있어요.'; end if;
  insert into booknare.discuss_members (group_id, person_id) values (p_group, p_person);
  perform booknare.touch_group(p_group);
end $$;

create function booknare.make_group_code() returns text
language plpgsql volatile security definer set search_path = '' as $$
declare a constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; c text;
begin
  for t in 1..50 loop
    select string_agg(substr(a, 1 + floor(random() * length(a))::int, 1), '') into c from generate_series(1, 5);
    if not exists (select 1 from booknare.discuss_groups where code = c) then return c; end if;
  end loop;
  raise exception '코드를 만들지 못했습니다. 다시 시도하세요.';
end $$;

-- p_people 이 없으면 학생이 여는 방(연 사람이 첫 참여자), 있으면 교사가 여는 방(빈 목록도 됨)
create function booknare.open_group(p_room uuid, p_name text, p_people uuid[] default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid; p uuid;
begin
  if p_people is null and not booknare.in_room(p_room) then raise exception '내가 들어간 수업방에서만 토의방을 열 수 있어요.'; end if;
  if p_people is not null and not booknare.can_edit_room(p_room) then raise exception '내가 만든 수업방에서만 토의방을 열 수 있습니다.'; end if;
  if exists (select 1 from booknare.rooms where id = p_room and archived) then raise exception '보관한 수업방에서는 토의방을 열 수 없어요.'; end if;
  if btrim(coalesce(p_name, '')) = '' then raise exception '토의방 이름을 써 주세요.'; end if;
  insert into booknare.discuss_groups (room_id, kind, name, code, created_by)
  values (p_room, 'open', left(btrim(p_name), 60), booknare.make_group_code(), booknare.my_id()) returning id into v;
  foreach p in array coalesce(p_people, array[booknare.my_id()]) loop perform booknare.add_to_group(v, p); end loop;
  return v;
end $$;

-- p_key: 입장 코드 또는 토의방 번호(목록에서 들어갈 때)
create function booknare.join_group(p_key text) returns text
language plpgsql security definer set search_path = '' as $$
declare g booknare.discuss_groups;
begin
  select * into g from booknare.discuss_groups where (code = upper(btrim(p_key)) or id::text = p_key) and kind = 'open' and deleted_at is null;
  if g.id is null or not booknare.in_room(g.room_id) then raise exception '토의방을 찾을 수 없어요. 코드와 수업방을 다시 확인해 주세요.'; end if;
  if not booknare.group_open(g.id) then raise exception '닫힌 토의방이에요.'; end if;
  perform booknare.add_to_group(g.id, booknare.my_id());
  return g.name;
end $$;

create function booknare.leave_group(p_group uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from booknare.discuss_groups where id = p_group and kind = 'team') then raise exception '선생님이 짠 모둠에서는 나갈 수 없어요. 선생님께 말씀드려 주세요.'; end if;
  delete from booknare.discuss_members where group_id = p_group and person_id = booknare.my_id();
  return found;
end $$;

-- 이름 바꾸기·닫기·지우기: 연 학생(지금 참여 중일 때), 담당 교사, 관리자. 교사가 짠 모둠은 교사만
create function booknare.manages_group(p_group uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select booknare.edits_group(p_group) or (booknare.in_group(p_group) and exists (
    select 1 from booknare.discuss_groups g where g.id = p_group and g.kind = 'open' and g.created_by = booknare.my_id()))
$$;
create function booknare.update_group(p_group uuid, p_name text default null, p_closed boolean default null) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not booknare.manages_group(p_group) then raise exception '토의방을 연 사람과 담당 선생님만 바꿀 수 있어요.'; end if;
  if p_name is not null and btrim(p_name) = '' then raise exception '토의방 이름을 써 주세요.'; end if;
  update booknare.discuss_groups set name = coalesce(left(btrim(p_name), 60), name),
    closed_at = case when p_closed is null then closed_at when p_closed then coalesce(closed_at, now()) end where id = p_group;
  perform booknare.touch_group(p_group);
  return true;
end $$;
create function booknare.delete_group(p_group uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not booknare.manages_group(p_group) then raise exception '토의방을 연 사람과 담당 선생님만 지울 수 있어요.'; end if;
  update booknare.discuss_groups set deleted_at = now() where id = p_group;
  return true;
end $$;

-- 교사: 참여 학생 한 명 넣기·빼기
create function booknare.set_group_member(p_group uuid, p_person uuid, p_on boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not booknare.edits_group(p_group) then raise exception '내가 만든 수업방의 토의방만 바꿀 수 있습니다.'; end if;
  if p_on then
    -- 명단 모둠은 한 학생이 하나만
    delete from booknare.discuss_members m using booknare.discuss_groups g, booknare.discuss_groups t
     where t.id = p_group and t.kind = 'team' and g.kind = 'team' and g.room_id = t.room_id and g.id <> t.id and g.deleted_at is null
       and m.group_id = g.id and m.person_id = p_person;
    perform booknare.add_to_group(p_group, p_person);
  else
    delete from booknare.discuss_members where group_id = p_group and person_id = p_person;
  end if;
  return true;
end $$;

-- 교사: 명단에서 모둠 짜기. p_map: {"학생 번호": 모둠 번호 또는 null}. 번호가 그대로인 학생의 토의 기록은 건드리지 않음
create function booknare.save_teams(p_room uuid, p_map jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare x record; v uuid; v_big int;
begin
  if not booknare.can_edit_room(p_room) then raise exception '내가 만든 수업방의 모둠만 짤 수 있습니다.'; end if;
  perform 1 from booknare.rooms where id = p_room for update; -- 두 번 눌러도 차례로
  select e.value::int into v_big from jsonb_each_text(p_map) e where e.value is not null group by e.value::int having count(*) > 6 limit 1;
  if v_big is not null then raise exception '%모둠이 6명을 넘어요. 한 모둠은 6명까지예요.', v_big; end if;
  delete from booknare.discuss_members m using booknare.discuss_groups g
   where g.id = m.group_id and g.room_id = p_room and g.kind = 'team' and g.deleted_at is null
     and p_map ? m.person_id::text and (p_map ->> m.person_id::text)::int is distinct from g.no;
  for x in select e.key::uuid as person, e.value::int as no from jsonb_each_text(p_map) e where e.value is not null loop
    select id into v from booknare.discuss_groups where room_id = p_room and kind = 'team' and no = x.no and deleted_at is null;
    if v is null then
      insert into booknare.discuss_groups (room_id, kind, no, name, created_by) values (p_room, 'team', x.no, x.no || '모둠', booknare.my_id()) returning id into v;
    end if;
    perform booknare.add_to_group(v, x.person);
  end loop;
  -- 아무도 없고 토의도 없는 모둠은 치움
  update booknare.discuss_groups g set deleted_at = now() where g.room_id = p_room and g.kind = 'team' and g.deleted_at is null
     and not exists (select 1 from booknare.discuss_members m where m.group_id = g.id)
     and not exists (select 1 from booknare.discuss_sessions s where s.group_id = g.id and s.deleted_at is null);
  return true;
end $$;

-- ───────────── 공유한 글: 친구에게 보여 줄 칸만 ─────────────
create function booknare.to_json(p text) returns jsonb
language plpgsql immutable set search_path = '' as $$
begin return p::jsonb; exception when others then return null; end $$;

create function booknare.tails_of(p_review uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'slot', t.slot, 'author', t.author_id, 'text', t.text, 'at', t.at, 'reply', t.reply, 'repliedAt', t.replied_at) order by t.at), '[]')
    from booknare.tail_questions t where t.review_id = p_review
$$;
-- 활동 답, 답까지 쓴 '내가 만든 질문', 서평 글, 꼬리 질문. (질문을 다듬을 때 받은 제미나이 조언은 뺌)
create function booknare.shared_review(r booknare.reviews) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('kind', 'review', 'refId', r.id, 'owner', r.person_id, 'genre', r.genre, 'title', r.title, 'author', r.author,
    'answers', (select coalesce(jsonb_object_agg(e.key, e.value), '{}') from jsonb_each_text(r.work) e where e.key ~ '^[ficerm][1-4]$' and btrim(e.value) <> ''),
    'myqs', (select coalesce(jsonb_agg(jsonb_build_object('q', q ->> 'final', 'a', q ->> 'answer')), '[]')
               from jsonb_array_elements(case when jsonb_typeof(booknare.to_json(r.work ->> 'myqs')) = 'array' then booknare.to_json(r.work ->> 'myqs') else '[]' end) q
              where btrim(coalesce(q ->> 'final', '')) <> '' and btrim(coalesce(q ->> 'answer', '')) <> ''),
    'finalTitle', r.final_title, 'finalText', r.final_text, 'tails', booknare.tails_of(r.id))
$$;
create function booknare.shared_journal(j booknare.journals) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('kind', 'journal', 'refId', j.id, 'owner', j.person_id, 'title', (select r.title from booknare.reviews r where r.id = j.review_id),
    'pages', j.pages, 'summary', j.summary, 'quote', j.quote, 'quotePage', j.quote_page, 'quoteWhy', j.quote_why, 'learn', j.learn, 'feel', j.feel, 'wonder', j.wonder,
    'qText', j.q_text, 'qAnswer', j.q_answer)
$$;
-- 토의에서 지금 볼 수 있는 공유 (참여 중인 학생의, 지우지 않은 글)
create function booknare.live_shares(p_session uuid) returns table (person_id uuid, topic text, at timestamptz, r booknare.reviews, j booknare.journals)
language sql stable security definer set search_path = '' as $$
  select h.person_id, h.topic, h.at, r, j from booknare.discuss_shares h
    join booknare.discuss_sessions s on s.id = h.session_id
    join booknare.discuss_members m on m.group_id = s.group_id and m.person_id = h.person_id
    left join booknare.reviews r on r.id = h.review_id and r.deleted_at is null
    left join booknare.journals j on j.id = h.journal_id and j.deleted_at is null
   where h.session_id = p_session and (r.id is not null or j.id is not null)
$$;

-- ───────────── 토의 ─────────────
create function booknare.create_session(p_group uuid, p_title text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if not booknare.in_group(p_group) then raise exception '내가 들어간 토의방에서만 토의를 시작할 수 있어요.'; end if;
  if not booknare.group_open(p_group) then raise exception '닫힌 토의방이라 보기만 할 수 있어요.'; end if;
  insert into booknare.discuss_sessions (group_id, title, created_by)
  values (p_group, coalesce(nullif(left(btrim(p_title), 100), ''), to_char(now() at time zone 'Asia/Seoul', 'MM/DD') || ' 토의'), booknare.my_id()) returning id into v;
  return v;
end $$;

-- 바뀌었는지 확인하는 표시. 공유한 글을 고치거나 지워도, 꼬리 질문이 달려도 달라짐
create function booknare.session_mark(p_session uuid) returns text
language sql stable security definer set search_path = '' as $$
  select concat_ws('.', (select s.rev from booknare.discuss_sessions s where s.id = p_session),
    (select concat_ws('.', count(*), extract(epoch from max(greatest((h.r).updated_at, (h.j).updated_at)))) from booknare.live_shares(p_session) h),
    (select concat_ws('.', count(*), extract(epoch from max(greatest(t.at, t.replied_at)))) from booknare.live_shares(p_session) h join booknare.tail_questions t on t.review_id = (h.r).id))
$$;
create function booknare.session_version(p_session uuid) returns text
language sql stable security definer set search_path = '' as $$
  select booknare.session_mark(p_session) where booknare.reads_session(p_session)
$$;

create function booknare.get_session(p_session uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', s.id, 'title', s.title, 'bookMode', s.book_mode, 'ver', booknare.session_mark(s.id),
      'groupId', g.id, 'groupName', g.name, 'kind', g.kind, 'closed', not booknare.group_open(g.id), 'room', jsonb_build_object('id', r.id, 'name', r.name, 'school_year', r.school_year),
      'canWrite', booknare.in_group(g.id) and booknare.group_open(g.id),
      'canDelete', booknare.edits_group(g.id) or (s.created_by = booknare.my_id() and booknare.in_group(g.id)), 'canModerate', booknare.edits_group(g.id),
      'advice', s.advice, 'adviceBy', s.advice_by, 'adviceAt', s.advice_at,
      'summary', s.summary, 'summaryBy', s.summary_by, 'summaryAt', s.summary_at, 'summaryRev', s.summary_rev,
      'members', (select coalesce(jsonb_agg(jsonb_build_object('id', m.person_id, 'share', (
                    select jsonb_build_object('topic', h.topic, 'at', h.at) || case when (h.r).id is not null then booknare.shared_review(h.r) else booknare.shared_journal(h.j) end
                      from booknare.live_shares(s.id) h where h.person_id = m.person_id)) order by m.joined_at), '[]')
                    from booknare.discuss_members m where m.group_id = g.id),
      'lines', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'author', l.author_id, 'text', l.text, 'at', l.at) order by l.at), '[]') from booknare.discuss_lines l where l.session_id = s.id))
    from booknare.discuss_sessions s join booknare.discuss_groups g on g.id = s.group_id join booknare.rooms r on r.id = g.room_id
   where s.id = p_session and booknare.reads_session(p_session)
$$;

create function booknare.delete_session(p_session uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update booknare.discuss_sessions s set deleted_at = now() where s.id = p_session and s.deleted_at is null
     and (booknare.edits_group(s.group_id) or (s.created_by = booknare.my_id() and booknare.in_group(s.group_id)));
  if not found then raise exception '토의를 시작한 학생과 담당 선생님만 지울 수 있어요.'; end if;
  return true;
end $$;

create function booknare.set_session_mode(p_session uuid, p_mode text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform booknare.write_session(p_session);
  update booknare.discuss_sessions set book_mode = p_mode where id = p_session;
  return true;
end $$;

create function booknare.share_to_session(p_session uuid, p_kind text, p_ref uuid, p_topic text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := booknare.my_id();
begin
  perform booknare.write_session(p_session);
  if not (case p_kind when 'review' then booknare.is_my_review(p_ref)
                      when 'journal' then exists (select 1 from booknare.journals where id = p_ref and person_id = v_me and deleted_at is null) else false end) then
    raise exception '내가 쓴 서평이나 일지만 공유할 수 있어요.';
  end if;
  insert into booknare.discuss_shares (session_id, person_id, review_id, journal_id, topic)
  values (p_session, v_me, case when p_kind = 'review' then p_ref end, case when p_kind = 'journal' then p_ref end, btrim(coalesce(p_topic, '')))
  on conflict (session_id, person_id) do update set review_id = excluded.review_id, journal_id = excluded.journal_id, topic = excluded.topic, at = now();
  return true;
end $$;
-- 공유 취소는 토의방이 닫힌 뒤에도 할 수 있음
create function booknare.unshare(p_session uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from booknare.discuss_shares where session_id = p_session and person_id = booknare.my_id();
  if not found then return false; end if;
  update booknare.discuss_sessions set rev = rev + 1 where id = p_session;
  return true;
end $$;

create function booknare.save_session_advice(p_session uuid, p_text text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if btrim(coalesce(p_text, '')) = '' then raise exception '붙여 넣은 답이 없어요.'; end if;
  if length(p_text) > 45000 then raise exception '붙여 넣은 글이 너무 길어요.'; end if;
  perform booknare.write_session(p_session);
  update booknare.discuss_sessions set advice = btrim(p_text), advice_by = booknare.my_id(), advice_at = now() where id = p_session;
  return true;
end $$;

-- p_base: 내가 고치기 시작했을 때의 정리 번호. 그사이 친구가 저장했으면 저장하지 않고 false (화면이 어느 쪽을 남길지 물음)
create function booknare.save_session_summary(p_session uuid, p_text text, p_base int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare s booknare.discuss_sessions;
begin
  if btrim(coalesce(p_text, '')) = '' then raise exception '정리할 내용을 써 주세요.'; end if;
  if length(p_text) > 20000 then raise exception '정리한 글이 너무 길어요. 조금 줄여 주세요.'; end if;
  s := booknare.write_session(p_session); -- 이 줄이 잠기므로 동시에 저장해도 차례로 확인함
  if s.summary_rev <> p_base and s.summary <> btrim(p_text) then return false; end if;
  update booknare.discuss_sessions set summary = btrim(p_text), summary_by = booknare.my_id(), summary_at = now(), summary_rev = summary_rev + 1 where id = p_session;
  return true;
end $$;

create function booknare.add_line(p_session uuid, p_text text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if btrim(coalesce(p_text, '')) = '' then raise exception '내용을 써 주세요.'; end if;
  if length(p_text) > 3000 then raise exception '한 번에 3,000자까지 남길 수 있어요.'; end if;
  perform booknare.write_session(p_session);
  insert into booknare.discuss_lines (session_id, author_id, text) values (p_session, booknare.my_id(), btrim(p_text));
  return true;
end $$;
-- 쓴 학생(열린 토의방)과 담당 교사가 지움
create function booknare.delete_line(p_line uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  delete from booknare.discuss_lines l using booknare.discuss_sessions s
   where l.id = p_line and s.id = l.session_id
     and (booknare.edits_group(s.group_id) or (l.author_id = booknare.my_id() and booknare.in_group(s.group_id) and booknare.group_open(s.group_id)))
  returning s.id into v;
  if v is null then raise exception '내가 쓴 기록만 지울 수 있어요.'; end if;
  update booknare.discuss_sessions set rev = rev + 1 where id = v;
  return true;
end $$;

-- ───────────── 꼬리 질문 ─────────────
-- 서평 편집기: 내 토의방 친구들이 공유한 서평. 서평 글(최종)은 빼고 활동 답만
create function booknare.my_peers() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg((booknare.shared_review(r) - 'finalTitle' - 'finalText' - 'myqs') order by r.updated_at desc), '[]')
    from booknare.reviews r
   where r.id in (select h.review_id from booknare.discuss_shares h join booknare.discuss_sessions s on s.id = h.session_id
                    join booknare.discuss_members m on m.group_id = s.group_id and m.person_id = booknare.my_id())
     and booknare.shared_with_me(r.id, false)
$$;
-- 서평 주인과 교사
create function booknare.review_tails(p_review uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select booknare.tails_of(p_review) where booknare.is_my_review(p_review) or booknare.teacher_reads_review(p_review)
$$;
create function booknare.add_tail(p_review uuid, p_slot text, p_text text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not booknare.shared_with_me(p_review, true) then raise exception '친구가 토의에 공유한 서평에만 꼬리 질문을 달 수 있어요.'; end if;
  if btrim(coalesce(p_text, '')) = '' then raise exception '꼬리 질문을 써 주세요.'; end if;
  if not exists (select 1 from booknare.reviews r where r.id = p_review and btrim(coalesce(r.work ->> p_slot, '')) <> '') then raise exception '친구가 답을 쓴 질문에만 달 수 있어요.'; end if;
  insert into booknare.tail_questions (review_id, slot, author_id, text) values (p_review, p_slot, booknare.my_id(), left(btrim(p_text), 1000));
  return true;
end $$;
create function booknare.reply_tail(p_tail uuid, p_text text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if btrim(coalesce(p_text, '')) = '' then raise exception '답을 써 주세요.'; end if;
  update booknare.tail_questions t set reply = left(btrim(p_text), 2000), replied_at = now() where t.id = p_tail and booknare.is_my_review(t.review_id);
  if not found then raise exception '내 서평에 달린 꼬리 질문에만 답할 수 있어요.'; end if;
  return true;
end $$;
-- 쓴 학생과 그 서평 수업방의 담당 교사가 지움
create function booknare.delete_tail(p_tail uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from booknare.tail_questions t where t.id = p_tail and (t.author_id = booknare.my_id() or booknare.edits_review_room(t.review_id));
  if not found then raise exception '내가 단 꼬리 질문만 지울 수 있어요.'; end if;
  return true;
end $$;

-- ───────────── 교사: 학생별 모아 보기 ─────────────
create function booknare.student_discussions(p_person uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title, 'group', g.name, 'room', r.name, 'at', s.created_at, 'summary', s.summary,
      'topic', (select h.topic from booknare.live_shares(s.id) h where h.person_id = p_person),
      'members', (select coalesce(jsonb_agg(m.person_id order by m.joined_at), '[]') from booknare.discuss_members m where m.group_id = g.id),
      'lines', (select coalesce(jsonb_agg(l.text order by l.at), '[]') from booknare.discuss_lines l where l.session_id = s.id and l.author_id = p_person)) order by s.created_at desc), '[]')
    from booknare.discuss_sessions s join booknare.discuss_groups g on g.id = s.group_id join booknare.rooms r on r.id = g.room_id
   where booknare.can_read_student(p_person) and s.deleted_at is null and g.deleted_at is null
     and (exists (select 1 from booknare.discuss_members m where m.group_id = g.id and m.person_id = p_person)
          or exists (select 1 from booknare.discuss_lines l where l.session_id = s.id and l.author_id = p_person))
$$;

-- ───────────── 함수 실행 권한 ─────────────
revoke execute on function
  booknare.in_group(uuid), booknare.edits_group(uuid), booknare.group_open(uuid), booknare.reads_session(uuid), booknare.write_session(uuid),
  booknare.touch_group(uuid), booknare.shared_with_me(uuid, boolean), booknare.leave_groups(), booknare.drop_shares(),
  booknare.group_json(booknare.discuss_groups, boolean), booknare.my_groups(), booknare.teacher_groups(uuid), booknare.add_to_group(uuid, uuid),
  booknare.make_group_code(), booknare.open_group(uuid, text, uuid[]), booknare.join_group(text), booknare.leave_group(uuid), booknare.manages_group(uuid),
  booknare.update_group(uuid, text, boolean), booknare.delete_group(uuid), booknare.set_group_member(uuid, uuid, boolean), booknare.save_teams(uuid, jsonb),
  booknare.to_json(text), booknare.tails_of(uuid), booknare.shared_review(booknare.reviews), booknare.shared_journal(booknare.journals), booknare.live_shares(uuid),
  booknare.create_session(uuid, text), booknare.session_mark(uuid), booknare.session_version(uuid), booknare.get_session(uuid), booknare.delete_session(uuid),
  booknare.set_session_mode(uuid, text), booknare.share_to_session(uuid, text, uuid, text), booknare.unshare(uuid), booknare.save_session_advice(uuid, text),
  booknare.save_session_summary(uuid, text, int), booknare.add_line(uuid, text), booknare.delete_line(uuid),
  booknare.my_peers(), booknare.review_tails(uuid), booknare.add_tail(uuid, text, text), booknare.reply_tail(uuid, text), booknare.delete_tail(uuid),
  booknare.student_discussions(uuid)
from public, anon, authenticated;
grant execute on function
  booknare.my_groups(), booknare.teacher_groups(uuid), booknare.open_group(uuid, text, uuid[]), booknare.join_group(text), booknare.leave_group(uuid),
  booknare.update_group(uuid, text, boolean), booknare.delete_group(uuid), booknare.set_group_member(uuid, uuid, boolean), booknare.save_teams(uuid, jsonb),
  booknare.create_session(uuid, text), booknare.session_version(uuid), booknare.get_session(uuid), booknare.delete_session(uuid),
  booknare.set_session_mode(uuid, text), booknare.share_to_session(uuid, text, uuid, text), booknare.unshare(uuid), booknare.save_session_advice(uuid, text),
  booknare.save_session_summary(uuid, text, int), booknare.add_line(uuid, text), booknare.delete_line(uuid),
  booknare.my_peers(), booknare.review_tails(uuid), booknare.add_tail(uuid, text, text), booknare.reply_tail(uuid, text), booknare.delete_tail(uuid),
  booknare.student_discussions(uuid)
to authenticated;

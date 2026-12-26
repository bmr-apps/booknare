-- 책나래 2단계 (1/2): 서평 · 독서 일지 · 피드백 · 프롬프트 설정
-- 규칙
--  * 쓰는 중인 글(reviews)과 완성본(review_finals)을 다른 표에 둡니다. 학부모에게는 완성본만 열리므로
--    쓰는 중인 글·일지·조언·교사 피드백이 새지 않습니다.
--  * 조언·교사 피드백은 친구에게 공개한 서평에서도 보이지 않게 따로 둡니다(RLS 는 줄 단위라서).
--  * 교사의 열람 범위는 can_read_student() 한 곳에서 정합니다. 좁히려면 이 함수(와 1단계 정책)만 바꿉니다.

create function booknare.can_read_student(p_person uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_person is not null and booknare.is_teacher()
$$;

-- ───────────── 표 ─────────────
create table booknare.reviews (
  id uuid primary key default gen_random_uuid(),
  legacy_id text unique,                          -- 옛 시트의 '서평 ID' (자료 이전용)
  person_id uuid not null references booknare.people(id),
  room_id uuid references booknare.rooms(id),
  genre text not null check (genre in ('literary', 'nonfiction')),
  title text not null default '',
  author text not null default '',
  publisher text not null default '',
  period text not null default '',
  reason text not null default '',
  work jsonb not null default '{}',               -- 활동 기록: 칸 이름(f1, i1, plot5 …) → 글
  final_title text not null default '',           -- 쓰는 중인 서평 (완성본은 review_finals)
  final_text text not null default '',
  progress int not null default 0 check (progress between 0 and 100),
  stage int not null default 0 check (stage between 0 and 9),
  extra int not null default 0 check (extra between 0 and 99),
  shared_at timestamptz,                          -- 친구에게 공개한 때
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on booknare.reviews (person_id);
create index on booknare.reviews (room_id);

create table booknare.review_finals (
  review_id uuid primary key references booknare.reviews(id),
  person_id uuid not null references booknare.people(id),
  genre text not null,
  title text not null,
  author text not null,
  final_title text not null,
  final_text text not null,
  completed_at timestamptz not null default now()
);
create index on booknare.review_finals (person_id);

create table booknare.review_advice (
  review_id uuid primary key references booknare.reviews(id),
  advice text not null check (length(advice) between 1 and 45000),
  updated_at timestamptz not null default now()
);

create table booknare.review_feedback (
  review_id uuid primary key references booknare.reviews(id),
  overall text not null default '',
  stages jsonb not null default '{}',
  by_id uuid not null references booknare.people(id),
  at timestamptz not null default now(),
  seen_at timestamptz
);

create table booknare.peer_feedback (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references booknare.reviews(id),
  author_id uuid not null default booknare.my_id() references booknare.people(id),
  text text not null check (length(btrim(text)) >= 2 and length(text) <= 1000),
  at timestamptz not null default now()
);
create index on booknare.peer_feedback (review_id);

create table booknare.journal_rounds (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references booknare.rooms(id),
  no int not null check (no between 1 and 999),
  date date,
  range text not null default '' check (length(range) <= 200),
  q_kind text not null default 'free' check (q_kind in ('expect', 'discuss', 'keywords', 'free')),
  q_text text not null default '' check (length(q_text) <= 1000),
  created_at timestamptz not null default now()
);
create index on booknare.journal_rounds (room_id);

create table booknare.journals (
  id uuid primary key,                            -- 화면에서 만들어 보냄 (저장을 다시 시도해도 두 번 생기지 않게)
  legacy_id text unique,
  review_id uuid not null references booknare.reviews(id),
  person_id uuid not null references booknare.people(id),
  room_id uuid references booknare.rooms(id),     -- 늘 서평의 수업방과 같음
  round_id uuid references booknare.journal_rounds(id) on delete set null,
  pages text not null default '',
  summary text not null default '',
  quote text not null default '',
  quote_page text not null default '',
  quote_why text not null default '',
  learn text not null default '',
  feel text not null default '',
  wonder text not null default '',
  q_kind text not null default '',                -- 회차의 질문을 옮겨 적음 (회차를 지워도 남게)
  q_text text not null default '',
  q_answer jsonb not null default '{}',
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on booknare.journals (review_id);
create index on booknare.journals (person_id);
create index on booknare.journals (room_id, updated_at desc);

create table booknare.journal_comments (
  id uuid primary key default gen_random_uuid(),
  journal_id uuid not null references booknare.journals(id),
  author_id uuid not null default booknare.my_id() references booknare.people(id),
  text text not null check (btrim(text) <> '' and length(text) <= 2000),
  at timestamptz not null default now()
);
create index on booknare.journal_comments (journal_id);

-- room_id 가 비면 모든 수업방의 기본값(관리자), 있으면 그 수업방만(담당 교사)
create table booknare.prompt_settings (
  id uuid primary key default gen_random_uuid(),
  room_id uuid references booknare.rooms(id),
  kind text not null check (kind in ('review', 'myq', 'discussSame', 'discussDiff', 'examples:literary', 'examples:nonfiction')),
  value text not null check (length(value) between 1 and 45000),
  updated_by uuid references booknare.people(id),
  updated_at timestamptz not null default now()
);
create unique index on booknare.prompt_settings (room_id, kind) where room_id is not null;
create unique index on booknare.prompt_settings (kind) where room_id is null;

-- ───────────── 권한 확인 도우미 ─────────────
create function booknare.is_my_review(p_review uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from booknare.reviews r where r.id = p_review and r.person_id = booknare.my_id() and r.deleted_at is null)
$$;
create function booknare.teacher_reads_review(p_review uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from booknare.reviews r where r.id = p_review and r.deleted_at is null and booknare.can_read_student(r.person_id))
$$;
-- 같은 수업방 친구가 공개한 서평인가? (내 서평은 빼고)
create function booknare.peer_reads_review(p_review uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from booknare.reviews r where r.id = p_review and r.deleted_at is null and r.shared_at is not null
                    and r.person_id <> booknare.my_id() and booknare.in_room(r.room_id))
$$;
create function booknare.edits_review_room(p_review uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from booknare.reviews r where r.id = p_review and booknare.can_edit_room(r.room_id))
$$;
create function booknare.can_comment(p_journal uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from booknare.journals j where j.id = p_journal and j.deleted_at is null
                    and (booknare.in_room(j.room_id) or booknare.can_read_student(j.person_id)))
$$;

-- ───────────── RLS ─────────────
alter table booknare.reviews          enable row level security;
alter table booknare.review_finals    enable row level security;
alter table booknare.review_advice    enable row level security;
alter table booknare.review_feedback  enable row level security;
alter table booknare.peer_feedback    enable row level security;
alter table booknare.journal_rounds   enable row level security;
alter table booknare.journals         enable row level security;
alter table booknare.journal_comments enable row level security;
alter table booknare.prompt_settings  enable row level security;

revoke all on booknare.reviews, booknare.review_finals, booknare.review_advice, booknare.review_feedback, booknare.peer_feedback,
              booknare.journal_rounds, booknare.journals, booknare.journal_comments, booknare.prompt_settings from anon, authenticated;
grant select on booknare.reviews, booknare.review_finals, booknare.review_advice, booknare.review_feedback, booknare.peer_feedback,
                booknare.journal_rounds, booknare.journals, booknare.journal_comments, booknare.prompt_settings to authenticated;

create policy "나·교사·공개하면 같은 방 친구" on booknare.reviews for select to authenticated
  using (deleted_at is null and (person_id = (select booknare.my_id()) or booknare.can_read_student(person_id)
         or (shared_at is not null and booknare.in_room(room_id))));

create policy "나와 교사" on booknare.review_finals for select to authenticated
  using (person_id = (select booknare.my_id()) or booknare.can_read_student(person_id));

create policy "나와 교사" on booknare.review_advice for select to authenticated
  using (booknare.is_my_review(review_id) or booknare.teacher_reads_review(review_id));
create policy "내 조언 넣기" on booknare.review_advice for insert to authenticated with check (booknare.is_my_review(review_id));
create policy "내 조언 고치기" on booknare.review_advice for update to authenticated
  using (booknare.is_my_review(review_id)) with check (booknare.is_my_review(review_id));
create policy "내 조언 지우기" on booknare.review_advice for delete to authenticated using (booknare.is_my_review(review_id));
grant insert (review_id, advice, updated_at), update (review_id, advice, updated_at), delete on booknare.review_advice to authenticated;

create policy "나와 교사" on booknare.review_feedback for select to authenticated
  using (booknare.is_my_review(review_id) or booknare.teacher_reads_review(review_id));

create policy "서평 주인·교사·읽을 수 있는 친구" on booknare.peer_feedback for select to authenticated
  using (booknare.is_my_review(review_id) or booknare.teacher_reads_review(review_id) or booknare.peer_reads_review(review_id));
create policy "공개한 친구 서평에 쓰기" on booknare.peer_feedback for insert to authenticated
  with check (author_id = (select booknare.my_id()) and booknare.peer_reads_review(review_id));
create policy "쓴 사람과 담당 교사가 지우기" on booknare.peer_feedback for delete to authenticated
  using (author_id = (select booknare.my_id()) or booknare.edits_review_room(review_id));
grant insert (review_id, text), delete on booknare.peer_feedback to authenticated;

create policy "같은 방과 교사" on booknare.journal_rounds for select to authenticated
  using ((select booknare.is_teacher()) or booknare.in_room(room_id));
create policy "담당 교사와 관리자가 넣기" on booknare.journal_rounds for insert to authenticated with check (booknare.can_edit_room(room_id));
create policy "담당 교사와 관리자가 고치기" on booknare.journal_rounds for update to authenticated
  using (booknare.can_edit_room(room_id)) with check (booknare.can_edit_room(room_id));
create policy "담당 교사와 관리자가 지우기" on booknare.journal_rounds for delete to authenticated using (booknare.can_edit_room(room_id));
grant insert (room_id, no, date, range, q_kind, q_text), update (no, date, range, q_kind, q_text), delete on booknare.journal_rounds to authenticated;

create policy "나·교사·같은 방 친구" on booknare.journals for select to authenticated
  using (deleted_at is null and (person_id = (select booknare.my_id()) or booknare.can_read_student(person_id) or booknare.in_room(room_id)));

create policy "일지를 볼 수 있는 사람" on booknare.journal_comments for select to authenticated
  using (exists (select 1 from booknare.journals j where j.id = journal_id)); -- journals 의 RLS 가 그대로 적용됨
create policy "같은 방 친구와 교사가 쓰기" on booknare.journal_comments for insert to authenticated
  with check (author_id = (select booknare.my_id()) and booknare.can_comment(journal_id));
create policy "쓴 사람과 교사가 지우기" on booknare.journal_comments for delete to authenticated
  using (author_id = (select booknare.my_id()) or (select booknare.is_teacher()));
grant insert (journal_id, text), delete on booknare.journal_comments to authenticated;

create policy "기본값·내 방·교사" on booknare.prompt_settings for select to authenticated
  using ((select booknare.is_teacher()) or (room_id is null and (select booknare.my_id()) is not null) or booknare.in_room(room_id));

-- ───────────── 학생: 서평 쓰기 ─────────────
create function booknare.create_review(p_genre text, p_room uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if not exists (select 1 from booknare.profiles where person_id = booknare.my_id()) then raise exception '먼저 내 정보를 등록하세요.'; end if;
  if p_room is not null and not booknare.in_room(p_room) then raise exception '내가 들어간 수업방만 고를 수 있습니다.'; end if;
  insert into booknare.reviews (person_id, room_id, genre) values (booknare.my_id(), p_room, p_genre) returning id into v;
  return v;
end $$;

-- 바뀐 칸만 받아 합칩니다. 모르는 칸 이름은 버립니다. 진행률은 화면에서 계산한 값
create function booknare.save_review(p_review uuid, p_patch jsonb, p_progress int, p_stage int, p_extra int) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare v_work jsonb; v_at timestamptz;
begin
  if exists (select 1 from jsonb_each_text(p_patch) e where length(e.value) > case when e.key in ('plot5', 'plot6', 'charmap', 'conflictMap', 'myqs') then 45000 else 20000 end) then
    raise exception '한 칸에 쓴 글이 너무 길어요. 조금 줄여 주세요.';
  end if;
  select coalesce(jsonb_object_agg(e.key, to_jsonb(e.value)), '{}') into v_work from jsonb_each_text(p_patch) e
   where e.value is not null and e.key = any (array['f1','f2','f3','i1','i2','i3','i4','c1','c2','c3','e1','e2','e3','r1','r2','r3','m1','m2',
                         'chips','picks','plot5','plot6','charmap','conflictMap','myqs']);
  update booknare.reviews r set
    title = coalesce(p_patch ->> 'title', r.title), author = coalesce(p_patch ->> 'author', r.author),
    publisher = coalesce(p_patch ->> 'publisher', r.publisher), period = coalesce(p_patch ->> 'period', r.period),
    reason = coalesce(p_patch ->> 'reason', r.reason),
    final_title = coalesce(p_patch ->> 'finalTitle', r.final_title), final_text = coalesce(p_patch ->> 'finalReview', r.final_text),
    work = r.work || v_work, progress = p_progress, stage = p_stage, extra = p_extra, updated_at = now()
   where r.id = p_review and r.person_id = booknare.my_id() and r.deleted_at is null
  returning r.updated_at into v_at;
  if v_at is null then raise exception '서평을 찾을 수 없습니다.'; end if;
  return v_at;
end $$;

-- 완성: 지금 글을 완성본으로 복사 (학부모는 이 완성본만 봄). 다시 부르면 새 글로 바뀜
create function booknare.complete_review(p_review uuid) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare r booknare.reviews;
begin
  select * into r from booknare.reviews where id = p_review and person_id = booknare.my_id() and deleted_at is null for update;
  if r.id is null then raise exception '서평을 찾을 수 없습니다.'; end if;
  if btrim(r.title) = '' then raise exception '먼저 책 제목을 써 주세요.'; end if;
  if length(btrim(r.final_text)) < 100 then raise exception '서평을 100자 이상 쓴 뒤에 완성할 수 있어요.'; end if;
  insert into booknare.review_finals (review_id, person_id, genre, title, author, final_title, final_text)
  values (r.id, r.person_id, r.genre, r.title, r.author, r.final_title, r.final_text)
  on conflict (review_id) do update set genre = excluded.genre, title = excluded.title, author = excluded.author,
    final_title = excluded.final_title, final_text = excluded.final_text, completed_at = now();
  return now();
end $$;

create function booknare.cancel_review(p_review uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not booknare.is_my_review(p_review) then raise exception '서평을 찾을 수 없습니다.'; end if;
  delete from booknare.review_finals where review_id = p_review;
  return found;
end $$;

create function booknare.share_review(p_review uuid, p_on boolean) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare r booknare.reviews; v timestamptz;
begin
  select * into r from booknare.reviews where id = p_review and person_id = booknare.my_id() and deleted_at is null for update;
  if r.id is null then raise exception '서평을 찾을 수 없습니다.'; end if;
  if p_on then
    if length(btrim(r.final_text)) < 100 then raise exception '서평 완성하기를 100자 이상 쓴 뒤에 공개할 수 있어요.'; end if;
    if r.room_id is null or not booknare.in_room(r.room_id) then raise exception '수업방에 들어간 뒤에 공개할 수 있어요.'; end if;
    v := now();
  end if;
  update booknare.reviews set shared_at = v where id = p_review;
  return v;
end $$;

create function booknare.delete_review(p_review uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not booknare.is_my_review(p_review) then raise exception '서평을 찾을 수 없습니다.'; end if;
  delete from booknare.review_finals where review_id = p_review;
  update booknare.journals set deleted_at = now() where review_id = p_review and deleted_at is null;
  update booknare.reviews set deleted_at = now(), shared_at = null where id = p_review;
  return true;
end $$;

-- ───────────── 학생: 독서 일지 ─────────────
create function booknare.save_journal(p_review uuid, p_journal uuid, p_entry jsonb) returns booknare.journals
language plpgsql security definer set search_path = '' as $$
declare v_room uuid; v_round booknare.journal_rounds; j booknare.journals;
begin
  if not booknare.is_my_review(p_review) then raise exception '서평을 찾을 수 없습니다.'; end if;
  if exists (select 1 from jsonb_each_text(p_entry) e where length(e.value) > 10000) then raise exception '한 칸에 쓴 글이 너무 길어요. 조금 줄여 주세요.'; end if;
  select room_id into v_room from booknare.reviews where id = p_review;
  -- 다른 방의 회차이거나 그사이 지워진 회차면 회차 없이 저장 (쓴 글을 잃지 않게)
  select * into v_round from booknare.journal_rounds where id = nullif(p_entry ->> 'round_id', '')::uuid and room_id = v_room;
  insert into booknare.journals as t (id, review_id, person_id, room_id, round_id, pages, summary, quote, quote_page, quote_why, learn, feel, wonder, q_kind, q_text, q_answer)
  values (p_journal, p_review, booknare.my_id(), v_room, v_round.id,
          coalesce(p_entry ->> 'pages', ''), coalesce(p_entry ->> 'summary', ''), coalesce(p_entry ->> 'quote', ''), coalesce(p_entry ->> 'quote_page', ''),
          coalesce(p_entry ->> 'quote_why', ''), coalesce(p_entry ->> 'learn', ''), coalesce(p_entry ->> 'feel', ''), coalesce(p_entry ->> 'wonder', ''),
          coalesce(v_round.q_kind, ''), coalesce(v_round.q_text, ''), coalesce(p_entry -> 'q_answer', '{}'))
  on conflict (id) do update set round_id = excluded.round_id, pages = excluded.pages, summary = excluded.summary, quote = excluded.quote,
    quote_page = excluded.quote_page, quote_why = excluded.quote_why, learn = excluded.learn, feel = excluded.feel, wonder = excluded.wonder,
    -- 회차가 지워졌어도 이미 답한 질문은 남김
    q_kind = case when excluded.round_id is null and t.q_kind <> '' and p_entry ->> 'q_kind' = t.q_kind then t.q_kind else excluded.q_kind end,
    q_text = case when excluded.round_id is null and t.q_kind <> '' and p_entry ->> 'q_kind' = t.q_kind then t.q_text else excluded.q_text end,
    q_answer = excluded.q_answer, updated_at = now()
   where t.person_id = excluded.person_id and t.review_id = excluded.review_id and t.deleted_at is null
  returning * into j;
  if j.id is null then raise exception '일지를 찾을 수 없습니다.'; end if;
  return j;
end $$;

create function booknare.delete_journal(p_journal uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update booknare.journals set deleted_at = now() where id = p_journal and person_id = booknare.my_id() and deleted_at is null;
  return found;
end $$;

-- 우리 반 일지에 보여 줄 책 제목 (친구 서평 자체는 공개하기 전까지 볼 수 없으므로 제목만)
create function booknare.room_book_titles(p_room uuid) returns table (review_id uuid, title text)
language sql stable security definer set search_path = '' as $$
  select r.id, r.title from booknare.reviews r
   where r.room_id = p_room and r.deleted_at is null and (booknare.in_room(p_room) or booknare.is_teacher())
     and exists (select 1 from booknare.journals j where j.review_id = r.id and j.deleted_at is null)
$$;

-- ───────────── 목록과 현황판 (줄 수 제한에 걸리지 않게 JSON 하나로) ─────────────
create function booknare.review_summary(r booknare.reviews) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', r.id, 'title', r.title, 'author', r.author, 'genre', r.genre, 'roomId', r.room_id,
    'progress', r.progress, 'stageReached', r.stage, 'extraCount', r.extra, 'shared', r.shared_at is not null,
    'finalLen', length(btrim(r.final_text)), 'createdAt', r.created_at, 'updatedAt', r.updated_at,
    'completedAt', (select f.completed_at from booknare.review_finals f where f.review_id = r.id),
    'hasAdvice', exists (select 1 from booknare.review_advice a where a.review_id = r.id),
    'feedback', coalesce((select case when b.seen_at is null then 'unseen' else 'seen' end from booknare.review_feedback b where b.review_id = r.id), 'none'),
    'journalCount', (select count(*) from booknare.journals j where j.review_id = r.id and j.deleted_at is null))
$$;

create function booknare.my_reviews() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(booknare.review_summary(r) order by r.updated_at desc), '[]')
    from booknare.reviews r where r.person_id = booknare.my_id() and r.deleted_at is null
$$;

-- p_room 을 비우면 볼 수 있는 모든 학생
create function booknare.dashboard(p_room uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.person_id, 'cohort', p.cohort, 'class_no', p.class_no, 'number', p.number, 'name', p.name,
      'demo', exists (select 1 from booknare.staff s where s.person_id = p.person_id),
      'rooms', (select coalesce(jsonb_agg(m.room_id), '[]') from booknare.members m where m.person_id = p.person_id),
      'reviews', (select coalesce(jsonb_agg(booknare.review_summary(r) order by r.created_at), '[]') from booknare.reviews r where r.person_id = p.person_id and r.deleted_at is null),
      'journals', (select count(*) from booknare.journals j where j.person_id = p.person_id and j.deleted_at is null),
      'last', greatest((select max(r.updated_at) from booknare.reviews r where r.person_id = p.person_id and r.deleted_at is null),
                       (select max(j.updated_at) from booknare.journals j where j.person_id = p.person_id and j.deleted_at is null)))), '[]')
    from booknare.profiles p
   where booknare.can_read_student(p.person_id)
     and (p_room is null or exists (select 1 from booknare.members m where m.room_id = p_room and m.person_id = p.person_id))
$$;

-- ───────────── 교사 피드백 ─────────────
create function booknare.save_feedback(p_review uuid, p_overall text, p_stages jsonb) returns timestamptz
language plpgsql security definer set search_path = '' as $$
begin
  if not booknare.teacher_reads_review(p_review) then raise exception '서평을 찾을 수 없습니다.'; end if;
  if length(p_overall) > 10000 or length(p_stages::text) > 45000 then raise exception '피드백이 너무 길어요. 조금 줄여 주세요.'; end if;
  if btrim(p_overall) = '' and p_stages = '{}' then
    delete from booknare.review_feedback where review_id = p_review;
  else
    insert into booknare.review_feedback (review_id, overall, stages, by_id) values (p_review, btrim(p_overall), p_stages, booknare.my_id())
    on conflict (review_id) do update set overall = excluded.overall, stages = excluded.stages, by_id = excluded.by_id, at = now(), seen_at = null;
  end if;
  return now();
end $$;

create function booknare.mark_feedback_seen(p_review uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not booknare.is_my_review(p_review) then return false; end if;
  update booknare.review_feedback set seen_at = now() where review_id = p_review and seen_at is null;
  return found;
end $$;

-- ───────────── 프롬프트·예시 설정: 비우면 지워서 위 단계(수업방 → 기본값 → 처음 값)를 따름 ─────────────
create function booknare.save_setting(p_room uuid, p_kind text, p_value text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if p_room is null then
    if not booknare.is_app_admin() then raise exception '기본값은 관리자만 고칠 수 있습니다.'; end if;
  elsif not booknare.can_edit_room(p_room) then raise exception '내가 만든 수업방의 프롬프트만 고칠 수 있습니다.'; end if;
  delete from booknare.prompt_settings where kind = p_kind and room_id is not distinct from p_room;
  if btrim(coalesce(p_value, '')) <> '' then
    insert into booknare.prompt_settings (room_id, kind, value, updated_by) values (p_room, p_kind, btrim(p_value), booknare.my_id());
  end if;
  return true;
end $$;

-- ───────────── 수업방 나가기 · 옮기기 · 교사 시범 ─────────────
-- 수업방에 들어오면, 수업방 없이 남아 있던 내 서평과 일지를 이 방에 이어 붙임
create function booknare.adopt_loose_work() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update booknare.reviews set room_id = new.room_id where person_id = new.person_id and room_id is null;
  update booknare.journals set room_id = new.room_id where person_id = new.person_id and room_id is null;
  return new;
end $$;
create trigger adopt after insert on booknare.members for each row execute function booknare.adopt_loose_work();

create function booknare.move_work(p_person uuid, p_from uuid, p_to uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  update booknare.reviews set room_id = p_to, shared_at = case when p_to is null then null else shared_at end
   where person_id = p_person and room_id = p_from and deleted_at is null;
  get diagnostics n = row_count;
  update booknare.journals set room_id = p_to, round_id = null where person_id = p_person and room_id = p_from;
  return n;
end $$;

-- 이 방에서 쓴 서평이 있고 다른 방에도 들어가 있으면 옮길 방을 골라야 함. 옮긴 서평 수를 돌려줌
create function booknare.leave_room(p_room uuid, p_to uuid default null) returns int
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := booknare.my_id(); n int;
begin
  if not booknare.in_room(p_room) then raise exception '들어가 있지 않은 수업방입니다.'; end if;
  if p_to is not null and (p_to = p_room or not booknare.in_room(p_to)) then raise exception '내가 들어간 다른 수업방으로만 옮길 수 있어요.'; end if;
  if p_to is null and exists (select 1 from booknare.reviews where person_id = v_me and room_id = p_room and deleted_at is null)
     and exists (select 1 from booknare.members m join booknare.rooms r on r.id = m.room_id where m.person_id = v_me and m.room_id <> p_room and not r.archived)
  then raise exception '이 방에서 쓴 서평을 옮길 수업방을 골라 주세요.'; end if;
  n := booknare.move_work(v_me, p_room, p_to);
  delete from booknare.members where room_id = p_room and person_id = v_me;
  return n;
end $$;

create function booknare.move_students(p_from uuid, p_to uuid, p_people uuid[], p_with_work boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid; n int := 0; w int := 0;
begin
  if not booknare.can_edit_room(p_from) then raise exception '내가 만든 수업방의 명단만 바꿀 수 있습니다.'; end if;
  if p_from = p_to then raise exception '같은 수업방으로는 옮길 수 없어요.'; end if;
  if not exists (select 1 from booknare.rooms where id = p_to and not archived) then raise exception '옮길 수업방이 없거나 보관된 수업방이에요.'; end if;
  for v in select m.person_id from booknare.members m where m.room_id = p_from and m.person_id = any (p_people) loop
    if p_with_work then w := w + booknare.move_work(v, p_from, p_to); end if;
    delete from booknare.members where room_id = p_from and person_id = v;
    insert into booknare.members (room_id, person_id) values (p_to, v) on conflict do nothing;
    n := n + 1;
  end loop;
  return jsonb_build_object('moved', n, 'works', w);
end $$;

-- 교사 시범: 학생 화면을 직접 해 볼 수 있게 내 정보와 수업방 입장을 준비. 방을 비우면 나만의 시범방
create function booknare.start_demo(p_room uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := booknare.my_id(); v_name text; v_room uuid := p_room;
begin
  if not booknare.is_teacher() then raise exception '이 기능을 쓸 권한이 없습니다.'; end if;
  select name into v_name from booknare.staff where person_id = v_me;
  if v_room is null then
    select id into v_room from booknare.rooms where teacher_id = v_me and name like '[시범] %' and not archived order by created_at limit 1;
    if v_room is null then v_room := booknare.create_room('[시범] ' || v_name || ' 시범방', extract(year from now())::int); end if;
  elsif not booknare.can_edit_room(v_room) then raise exception '내가 만든 수업방에서만 시범을 보일 수 있습니다.'; end if;
  insert into booknare.profiles (person_id, cohort, class_no, number, name) values (v_me, 0, '시범', 0, left(v_name, 40)) on conflict (person_id) do nothing;
  insert into booknare.members (room_id, person_id) values (v_room, v_me) on conflict do nothing;
  return v_room;
end $$;

-- ───────────── 함수 실행 권한 ─────────────
revoke execute on function
  booknare.can_read_student(uuid), booknare.is_my_review(uuid), booknare.teacher_reads_review(uuid), booknare.peer_reads_review(uuid),
  booknare.edits_review_room(uuid), booknare.can_comment(uuid),
  booknare.create_review(text, uuid), booknare.save_review(uuid, jsonb, int, int, int), booknare.complete_review(uuid), booknare.cancel_review(uuid),
  booknare.share_review(uuid, boolean), booknare.delete_review(uuid), booknare.save_journal(uuid, uuid, jsonb), booknare.delete_journal(uuid),
  booknare.room_book_titles(uuid), booknare.review_summary(booknare.reviews), booknare.my_reviews(), booknare.dashboard(uuid),
  booknare.save_feedback(uuid, text, jsonb), booknare.mark_feedback_seen(uuid), booknare.save_setting(uuid, text, text),
  booknare.adopt_loose_work(), booknare.move_work(uuid, uuid, uuid), booknare.leave_room(uuid, uuid),
  booknare.move_students(uuid, uuid, uuid[], boolean), booknare.start_demo(uuid)
from public, anon, authenticated;
grant execute on function
  booknare.can_read_student(uuid), booknare.is_my_review(uuid), booknare.teacher_reads_review(uuid), booknare.peer_reads_review(uuid),
  booknare.edits_review_room(uuid), booknare.can_comment(uuid),
  booknare.create_review(text, uuid), booknare.save_review(uuid, jsonb, int, int, int), booknare.complete_review(uuid), booknare.cancel_review(uuid),
  booknare.share_review(uuid, boolean), booknare.delete_review(uuid), booknare.save_journal(uuid, uuid, jsonb), booknare.delete_journal(uuid),
  booknare.room_book_titles(uuid), booknare.my_reviews(), booknare.dashboard(uuid),
  booknare.save_feedback(uuid, text, jsonb), booknare.mark_feedback_seen(uuid), booknare.save_setting(uuid, text, text),
  booknare.leave_room(uuid, uuid), booknare.move_students(uuid, uuid, uuid[], boolean), booknare.start_demo(uuid)
to authenticated;

-- 책나래 3단계 (2/2): 짝에게 보내기
--  * 모든 동작이 gift_on(수업방)을 확인합니다. 관리자나 담당 교사가 끄면 보내기·보기·가져오기가 모두 멈춥니다.
--  * 보낼 때의 글을 그대로 복사해 둡니다. 보낸 뒤에 고친 글은 친구에게 가지 않습니다.
--  * '서평 완성하기'에 쓴 글, 교사·친구·학부모 피드백은 담지 않습니다.

create table booknare.gifts (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references booknare.rooms(id),
  review_id uuid not null references booknare.reviews(id),
  from_id uuid not null references booknare.people(id),
  to_id uuid not null references booknare.people(id),
  genre text not null,
  body jsonb not null,                            -- {fields: {칸: 글}, chips, picks, journals: [일지]}
  sent_at timestamptz not null default now(),
  used_at timestamptz,
  hidden_at timestamptz,
  unique (review_id, to_id)                       -- 다시 보내면 새 글로 바뀜
);
create index on booknare.gifts (to_id);

-- 친구에게서 가져온 칸 표시. key: 칸 이름, 'advice', 일지는 'j:<일지 번호>'
create table booknare.review_imports (
  review_id uuid not null references booknare.reviews(id),
  key text not null,
  from_id uuid not null references booknare.people(id),
  hash text not null default '',                  -- 가져온 글의 md5: 그 뒤에 고쳤는지 확인
  at timestamptz not null default now(),
  primary key (review_id, key)
);

alter table booknare.gifts          enable row level security;
alter table booknare.review_imports enable row level security;
revoke all on booknare.gifts, booknare.review_imports from anon, authenticated; -- 아래 함수로만

-- 이 칸이 비었나? 활동 자료(JSON)는 껍데기만 있으면 빈 것으로 봄
create function booknare.gift_blank(p_key text, p_value text) returns boolean
language sql immutable set search_path = '' as $$
  select case
    when p_key not in ('plot5', 'plot6', 'charmap', 'conflictMap', 'myqs') then btrim(coalesce(p_value, '')) = ''
    when p_key = 'charmap' then not jsonb_path_exists(coalesce(booknare.to_json(p_value), '{}'), '$.chars[*]')
    when p_key = 'myqs' then not jsonb_path_exists(coalesce(booknare.to_json(p_value), '[]'), '$[*] ? (@.draft like_regex "\\S" || @.final like_regex "\\S")')
    else not jsonb_path_exists(coalesce(booknare.to_json(p_value), '{}'), '$.* ? (@ like_regex "\\S")') and not jsonb_path_exists(coalesce(booknare.to_json(p_value), '[]'), '$[*] ? (@ like_regex "\\S")')
  end
$$;

create function booknare.review_fields(r booknare.reviews) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('title', r.title, 'author', r.author, 'publisher', r.publisher, 'period', r.period, 'reason', r.reason,
           'advice', coalesce((select a.advice from booknare.review_advice a where a.review_id = r.id), '')) || (r.work - 'chips' - 'picks')
$$;

-- 내 서평을 보낼 수 있는 친구와, 전에 보낸 때
create function booknare.gift_targets(p_review uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', m.person_id, 'sentAt', (select g.sent_at from booknare.gifts g where g.review_id = r.id and g.to_id = m.person_id))), '[]')
    from booknare.reviews r join booknare.members m on m.room_id = r.room_id and m.person_id <> r.person_id
   where r.id = p_review and booknare.is_my_review(p_review) and booknare.in_room(r.room_id) and booknare.gift_on(r.room_id)
$$;

create function booknare.send_review(p_review uuid, p_to uuid[]) returns int
language plpgsql security definer set search_path = '' as $$
declare r booknare.reviews; v_body jsonb; n int;
begin
  select * into r from booknare.reviews where id = p_review and person_id = booknare.my_id() and deleted_at is null;
  if r.id is null then raise exception '서평을 찾을 수 없습니다.'; end if;
  if not booknare.gift_on(r.room_id) or not booknare.in_room(r.room_id) then raise exception '지금은 짝에게 보내기를 쓸 수 없는 수업방이에요.'; end if;
  if coalesce(cardinality(p_to), 0) = 0 then raise exception '보낼 친구를 골라 주세요.'; end if;
  if cardinality(p_to) > 6 then raise exception '한 번에 6명까지 보낼 수 있어요.'; end if;
  select jsonb_build_object('chips', coalesce(r.work ->> 'chips', ''), 'picks', coalesce(r.work ->> 'picks', ''),
    'fields', (select coalesce(jsonb_object_agg(e.key, e.value), '{}') from jsonb_each_text(booknare.review_fields(r)) e where not booknare.gift_blank(e.key, e.value)),
    'journals', (select coalesce(jsonb_agg(jsonb_build_object('id', j.id, 'round_id', j.round_id, 'created_at', j.created_at, 'pages', j.pages, 'summary', j.summary, 'quote', j.quote,
                   'quote_page', j.quote_page, 'quote_why', j.quote_why, 'learn', j.learn, 'feel', j.feel, 'wonder', j.wonder, 'q_kind', j.q_kind, 'q_text', j.q_text, 'q_answer', j.q_answer) order by j.created_at), '[]')
                   from booknare.journals j where j.review_id = r.id and j.deleted_at is null)) into v_body;
  if v_body -> 'fields' = '{}' and v_body -> 'journals' = '[]' then raise exception '아직 보낼 내용이 없어요. 먼저 서평을 써 주세요.'; end if;
  insert into booknare.gifts (room_id, review_id, from_id, to_id, genre, body)
  select r.room_id, r.id, r.person_id, m.person_id, r.genre, v_body from booknare.members m
   where m.room_id = r.room_id and m.person_id = any (p_to) and m.person_id <> r.person_id
  on conflict (review_id, to_id) do update set room_id = excluded.room_id, body = excluded.body, sent_at = now(), hidden_at = null;
  get diagnostics n = row_count;
  if n = 0 then raise exception '같은 수업방 친구에게만 보낼 수 있어요.'; end if;
  return n;
end $$;

-- 내가 받은 것 가운데 지금 볼 수 있는 것: 스위치가 켜져 있고, 둘 다 그 수업방에 있고, 원래 서평이 지워지지 않았을 때
create function booknare.my_gift(p_gift uuid) returns setof booknare.gifts
language sql stable security definer set search_path = '' as $$
  select g.* from booknare.gifts g join booknare.reviews r on r.id = g.review_id and r.deleted_at is null
   where (p_gift is null or g.id = p_gift) and g.to_id = booknare.my_id() and g.hidden_at is null
     and booknare.in_room(g.room_id) and booknare.gift_on(g.room_id)
     and exists (select 1 from booknare.members m where m.room_id = g.room_id and m.person_id = g.from_id)
$$;
create function booknare.my_gifts() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'from', g.from_id, 'genre', g.genre, 'title', coalesce(g.body -> 'fields' ->> 'title', ''), 'sentAt', g.sent_at, 'usedAt', g.used_at) order by g.sent_at desc), '[]')
    from booknare.my_gift(null) g
$$;
create function booknare.gift_preview(p_gift uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', g.id, 'from', g.from_id, 'genre', g.genre, 'sentAt', g.sent_at, 'roomId', g.room_id) || g.body from booknare.my_gift(p_gift) g
$$;
create function booknare.hide_gift(p_gift uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update booknare.gifts set hidden_at = now() where id = p_gift and to_id = booknare.my_id();
  return found;
end $$;

-- 고른 항목을 내 서평의 빈칸에만 채움. p_target 이 없으면 새 서평. 진행률·카드·고른 활동 목록은 화면이 이어서 저장함
create function booknare.import_gift(p_gift uuid, p_target uuid, p_keys text[], p_journals uuid[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  g booknare.gifts; r booknare.reviews; v_me uuid := booknare.my_id(); v_now jsonb; v_patch jsonb; v_keys text[];
  j jsonb; m booknare.journals; v_id uuid; v_round uuid; n_skip int; n_j int := 0;
begin
  if coalesce(cardinality(p_keys), 0) + coalesce(cardinality(p_journals), 0) = 0 then raise exception '가져올 항목을 골라 주세요.'; end if;
  select * into g from booknare.my_gift(p_gift);
  if g.id is null then raise exception '받은 서평을 찾을 수 없어요.'; end if;
  if p_target is null then v_id := booknare.create_review(g.genre, g.room_id); else v_id := p_target; end if;
  select * into r from booknare.reviews where id = v_id and person_id = v_me and deleted_at is null for update;
  if r.id is null then raise exception '서평을 찾을 수 없습니다.'; end if;
  if r.genre <> g.genre then raise exception '갈래(문학/비문학)가 같은 서평으로만 가져올 수 있어요.'; end if;

  v_now := booknare.review_fields(r);
  select coalesce(jsonb_object_agg(e.key, e.value), '{}') into v_patch from jsonb_each_text(g.body -> 'fields') e
   where e.key = any (p_keys) and booknare.gift_blank(e.key, v_now ->> e.key);
  select count(*) into n_skip from jsonb_object_keys(g.body -> 'fields') k where k = any (p_keys) and not v_patch ? k;
  v_keys := array(select jsonb_object_keys(v_patch));
  update booknare.reviews set title = coalesce(v_patch ->> 'title', title), author = coalesce(v_patch ->> 'author', author), publisher = coalesce(v_patch ->> 'publisher', publisher),
    period = coalesce(v_patch ->> 'period', period), reason = coalesce(v_patch ->> 'reason', reason),
    work = work || (v_patch - 'title' - 'author' - 'publisher' - 'period' - 'reason' - 'advice'), updated_at = now() where id = r.id;
  if v_patch ? 'advice' then insert into booknare.review_advice (review_id, advice) values (r.id, v_patch ->> 'advice'); end if;
  insert into booknare.review_imports (review_id, key, from_id, hash) select r.id, k, g.from_id, md5(v_patch ->> k) from unnest(v_keys) k
  on conflict (review_id, key) do update set from_id = excluded.from_id, hash = excluded.hash, at = now();

  for j in select x from jsonb_array_elements(g.body -> 'journals') x where (x ->> 'id')::uuid = any (p_journals) loop
    -- 같은 회차에 쓴 내 일지가 있으면 빈칸만 채우고, 없으면 새 일지
    m := null; v_round := null;
    select id into v_round from booknare.journal_rounds where id = (j ->> 'round_id')::uuid and room_id = r.room_id;
    if v_round is not null then
      select * into m from booknare.journals where review_id = r.id and round_id = v_round and deleted_at is null order by created_at limit 1;
    end if;
    if m.id is null then
      insert into booknare.journals (id, review_id, person_id, room_id, round_id, pages, summary, quote, quote_page, quote_why, learn, feel, wonder, q_kind, q_text, q_answer, created_at)
      values (gen_random_uuid(), r.id, v_me, r.room_id, v_round, j ->> 'pages', j ->> 'summary', j ->> 'quote', j ->> 'quote_page', j ->> 'quote_why', j ->> 'learn', j ->> 'feel', j ->> 'wonder',
              j ->> 'q_kind', j ->> 'q_text', j -> 'q_answer', (j ->> 'created_at')::timestamptz) returning * into m;
    else
      update booknare.journals t set pages = coalesce(nullif(t.pages, ''), j ->> 'pages'), summary = coalesce(nullif(t.summary, ''), j ->> 'summary'),
        -- 문장·쪽수·까닭은 한 묶음이라 문장이 비었을 때만
        quote = case when t.quote = '' then j ->> 'quote' else t.quote end, quote_page = case when t.quote = '' and t.quote_page = '' then j ->> 'quote_page' else t.quote_page end,
        quote_why = case when t.quote = '' and t.quote_why = '' then j ->> 'quote_why' else t.quote_why end,
        learn = coalesce(nullif(t.learn, ''), j ->> 'learn'), feel = coalesce(nullif(t.feel, ''), j ->> 'feel'), wonder = coalesce(nullif(t.wonder, ''), j ->> 'wonder'),
        q_answer = case when t.q_kind = j ->> 'q_kind' and not jsonb_path_exists(t.q_answer, '$.* ? (@ like_regex "\\S")') then j -> 'q_answer' else t.q_answer end
       where t.id = m.id;
      continue when m = (select t from booknare.journals t where t.id = m.id); -- 바뀐 칸이 없으면 세지 않음
      update booknare.journals set updated_at = now() where id = m.id;
    end if;
    insert into booknare.review_imports (review_id, key, from_id) values (r.id, 'j:' || m.id, g.from_id) on conflict (review_id, key) do update set from_id = excluded.from_id, at = now();
    n_j := n_j + 1;
  end loop;
  update booknare.gifts set used_at = now() where id = g.id;
  return jsonb_build_object('reviewId', r.id, 'filled', v_keys, 'skipped', n_skip, 'journals', n_j);
end $$;

-- 서평 주인과 교사: 가져온 칸과 그 뒤에 고쳤는지
create function booknare.import_marks(p_review uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(i.key, jsonb_build_object('from', i.from_id, 'at', i.at, 'edited', i.hash <> '' and i.hash <> md5(coalesce(booknare.review_fields(r) ->> i.key, '')))), '{}')
    from booknare.review_imports i join booknare.reviews r on r.id = i.review_id
   where i.review_id = p_review and (booknare.is_my_review(p_review) or booknare.teacher_reads_review(p_review))
$$;

revoke execute on function
  booknare.gift_blank(text, text), booknare.review_fields(booknare.reviews), booknare.my_gift(uuid), booknare.gift_targets(uuid), booknare.send_review(uuid, uuid[]),
  booknare.my_gifts(), booknare.gift_preview(uuid), booknare.hide_gift(uuid), booknare.import_gift(uuid, uuid, text[], uuid[]), booknare.import_marks(uuid)
from public, anon, authenticated;
grant execute on function
  booknare.gift_targets(uuid), booknare.send_review(uuid, uuid[]), booknare.my_gifts(), booknare.gift_preview(uuid), booknare.hide_gift(uuid),
  booknare.import_gift(uuid, uuid, text[], uuid[]), booknare.import_marks(uuid)
to authenticated;

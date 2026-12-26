-- 책나래 4단계: 옛 구글 시트 자료 옮기기 (앱 관리자가 '옛 자료 옮기기' 화면에서 한 번 씀)
--  * 학생 글은 관리자 브라우저에서 import_legacy 로 바로 들어옵니다. 저장소와 Actions 기록에는 남지 않습니다.
--  * 옮긴 줄은 legacy_rows 에 적어 둡니다. 다시 옮겨도 적힌 줄은 건너뛰므로, 두 번 생기거나
--    새 앱에서 고치고 지운 글이 옛 글로 되돌아가지 않습니다.

-- 3단계 화면(모둠 토의·꼬리 질문·짝에게 보내기)을 모두에게 보일지. 끄면 관리자에게만 보임
alter table booknare.app_settings add column stage3_open boolean not null default false;
grant update (stage3_open) on booknare.app_settings to authenticated;

create table booknare.legacy_rows (
  kind text not null,                             -- 자료 종류 (rooms, reviews …)
  legacy_id text not null,                        -- 옛 시트의 ID
  new_id uuid not null default gen_random_uuid(),
  at timestamptz not null default now(),
  primary key (kind, legacy_id)
);
alter table booknare.legacy_rows enable row level security;
revoke all on booknare.legacy_rows from anon, authenticated;
-- 옛 ID 는 위 표에 모아 두므로 비어 있던 칸은 없앰
alter table booknare.rooms drop column legacy_id;
alter table booknare.reviews drop column legacy_id;
alter table booknare.journals drop column legacy_id;

-- ───────────── 안에서만 쓰는 도우미 ─────────────
-- 처음 옮기는 줄이면 새 번호, 이미 옮긴 줄이면 null
create function booknare.legacy_new(p_kind text, p_id text) returns uuid
language sql volatile security definer set search_path = '' as $$
  insert into booknare.legacy_rows (kind, legacy_id) values (p_kind, p_id) on conflict do nothing returning new_id
$$;
create function booknare.legacy_find(p_kind text, p_id text) returns uuid
language sql stable security definer set search_path = '' as $$
  select new_id from booknare.legacy_rows where kind = p_kind and legacy_id = p_id
$$;
create function booknare.person_of(p_email text) returns uuid
language sql stable security definer set search_path = '' as $$ select id from booknare.people where email = p_email $$;
create function booknare.email_of(p_person uuid) returns text
language sql stable security definer set search_path = '' as $$ select email from booknare.people where id = p_person $$;

-- ───────────── 옮기기 ─────────────
-- p_data 의 모양은 src/legacy/convert.js 가 만듦. p_dry: 똑같이 옮겨 본 뒤 모두 되돌림
-- 종류별로 새로 옮긴 줄 수를 돌려줌. 한 줄이라도 안 되면 전부 취소
create function booknare.import_legacy(p_data jsonb, p_dry boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare x jsonb; v uuid; v_room uuid; v_no int; v_where text := ''; v_out jsonb;
begin
  if not booknare.is_app_admin() then raise exception '관리자만 옛 자료를 옮길 수 있습니다.'; end if;
  perform pg_advisory_xact_lock(hashtext('booknare.import_legacy'));
  begin
    v_where := '계정';
    insert into booknare.people (email) select distinct e from jsonb_array_elements_text(p_data -> 'people') e on conflict (email) do nothing;

    for x in select * from jsonb_array_elements(p_data -> 'teachers') loop
      v_where := '교사 ' || (x ->> 'id');
      insert into booknare.staff (person_id, name, active, invited_by) values (booknare.person_of(x ->> 'id'), x ->> 'name', (x ->> 'active')::boolean, booknare.my_id()) on conflict (person_id) do nothing;
      if found then perform booknare.legacy_new('teachers', x ->> 'id'); end if;
    end loop;

    for x in select * from jsonb_array_elements(p_data -> 'students') loop
      v_where := '학생 ' || (x ->> 'id');
      insert into booknare.profiles (person_id, cohort, class_no, number, name, created_at, updated_at)
      values (booknare.person_of(x ->> 'id'), (x ->> 'cohort')::int, x ->> 'class_no', (x ->> 'number')::int, x ->> 'name', (x ->> 'created_at')::timestamptz, (x ->> 'updated_at')::timestamptz)
      on conflict (person_id) do nothing;
      if found then perform booknare.legacy_new('students', x ->> 'id'); end if;
    end loop;

    for x in select * from jsonb_array_elements(p_data -> 'rooms') loop
      v_where := '수업방 ' || (x ->> 'id'); v := booknare.legacy_new('rooms', x ->> 'id'); continue when v is null;
      insert into booknare.rooms (id, name, school_year, teacher_id, archived, created_at)
      values (v, x ->> 'name', (x ->> 'school_year')::int, booknare.person_of(x ->> 'teacher'), (x ->> 'archived')::boolean, (x ->> 'created_at')::timestamptz);
      insert into booknare.room_codes (room_id, code)
      values (v, case when x ->> 'code' ~ '^[A-Z]{6}$' and not exists (select 1 from booknare.room_codes where code = x ->> 'code') then x ->> 'code' else booknare.make_code() end);
    end loop;

    for x in select * from jsonb_array_elements(p_data -> 'members') loop
      v_where := '방명단 ' || (x ->> 'id'); v := booknare.legacy_new('members', x ->> 'id'); continue when v is null;
      insert into booknare.members (room_id, person_id, joined_at)
      values (booknare.legacy_find('rooms', x ->> 'room'), booknare.person_of(x ->> 'email'), (x ->> 'joined_at')::timestamptz) on conflict do nothing;
    end loop;

    for x in select * from jsonb_array_elements(p_data -> 'settings') loop
      v_where := '프롬프트·예시 ' || (x ->> 'id');
      insert into booknare.prompt_settings (room_id, kind, value, updated_by, updated_at)
      values (booknare.legacy_find('rooms', x ->> 'room'), x ->> 'kind', x ->> 'value', booknare.person_of(x ->> 'by'), (x ->> 'at')::timestamptz) on conflict do nothing;
      if found then perform booknare.legacy_new('settings', x ->> 'id'); end if;
    end loop;

    for x in select * from jsonb_array_elements(p_data -> 'reviews') loop
      v_where := '서평 ' || (x ->> 'id'); v := booknare.legacy_new('reviews', x ->> 'id'); continue when v is null;
      insert into booknare.reviews (id, person_id, room_id, genre, title, author, publisher, period, reason, work, final_title, final_text, progress, stage, extra, shared_at, created_at, updated_at)
      values (v, booknare.person_of(x ->> 'email'), booknare.legacy_find('rooms', x ->> 'room'), x ->> 'genre', x ->> 'title', x ->> 'author', x ->> 'publisher', x ->> 'period', x ->> 'reason',
        x -> 'work', x ->> 'final_title', x ->> 'final_text', (x ->> 'progress')::int, (x ->> 'stage')::int, (x ->> 'extra')::int,
        (x ->> 'shared_at')::timestamptz, (x ->> 'created_at')::timestamptz, (x ->> 'updated_at')::timestamptz);
      if x ->> 'advice' <> '' then
        insert into booknare.review_advice (review_id, advice, updated_at) values (v, x ->> 'advice', (x ->> 'advice_at')::timestamptz);
      end if;
      if x ->> 'fb_overall' <> '' or x -> 'fb_stages' <> '{}' then
        insert into booknare.review_feedback (review_id, overall, stages, by_id, at, seen_at)
        values (v, x ->> 'fb_overall', x -> 'fb_stages', booknare.person_of(x ->> 'fb_by'), (x ->> 'fb_at')::timestamptz, case when (x ->> 'fb_seen')::boolean then (x ->> 'fb_at')::timestamptz end);
      end if;
    end loop;

    for x in select * from jsonb_array_elements(p_data -> 'peer_feedback') loop
      v_where := '친구 피드백 ' || (x ->> 'id'); v := booknare.legacy_new('peer_feedback', x ->> 'id'); continue when v is null;
      insert into booknare.peer_feedback (id, review_id, author_id, text, at)
      values (v, booknare.legacy_find('reviews', x ->> 'review'), booknare.person_of(x ->> 'author'), x ->> 'text', (x ->> 'at')::timestamptz);
    end loop;

    for x in select * from jsonb_array_elements(p_data -> 'rounds') loop
      v_where := '일지회차 ' || (x ->> 'id'); v := booknare.legacy_new('rounds', x ->> 'id'); continue when v is null;
      insert into booknare.journal_rounds (id, room_id, no, date, range, q_kind, q_text, created_at)
      values (v, booknare.legacy_find('rooms', x ->> 'room'), (x ->> 'no')::int, (x ->> 'date')::date, x ->> 'range', x ->> 'q_kind', x ->> 'q_text', (x ->> 'created_at')::timestamptz);
    end loop;

    for x in select * from jsonb_array_elements(p_data -> 'journals') loop
      v_where := '독서일지 ' || (x ->> 'id'); v := booknare.legacy_new('journals', x ->> 'id'); continue when v is null;
      insert into booknare.journals (id, review_id, person_id, room_id, round_id, pages, summary, quote, quote_page, quote_why, learn, feel, wonder, q_kind, q_text, q_answer, created_at, updated_at)
      select v, r.id, r.person_id, r.room_id, (select a.id from booknare.journal_rounds a where a.id = booknare.legacy_find('rounds', x ->> 'round') and a.room_id = r.room_id),
        x ->> 'pages', x ->> 'summary', x ->> 'quote', x ->> 'quote_page', x ->> 'quote_why', x ->> 'learn', x ->> 'feel', x ->> 'wonder',
        x ->> 'q_kind', x ->> 'q_text', x -> 'q_answer', (x ->> 'created_at')::timestamptz, (x ->> 'updated_at')::timestamptz
        from booknare.reviews r where r.id = booknare.legacy_find('reviews', x ->> 'review');
      if not found then raise exception '서평이 없습니다.'; end if;
    end loop;

    for x in select * from jsonb_array_elements(p_data -> 'comments') loop
      v_where := '일지댓글 ' || (x ->> 'id'); v := booknare.legacy_new('comments', x ->> 'id'); continue when v is null;
      insert into booknare.journal_comments (id, journal_id, author_id, text, at)
      values (v, booknare.legacy_find('journals', x ->> 'journal'), booknare.person_of(x ->> 'author'), x ->> 'text', (x ->> 'at')::timestamptz);
    end loop;

    -- 친구에게서 가져온 칸 표시. 옛 표시로는 '가져온 뒤 고쳤는지'를 알 수 없어 hash 를 비워 둠
    for x in select * from jsonb_array_elements(p_data -> 'imports') loop
      v_where := '가져온 칸 ' || (x ->> 'id'); v := booknare.legacy_new('imports', x ->> 'id'); continue when v is null;
      insert into booknare.review_imports (review_id, key, from_id, at)
      values (booknare.legacy_find('reviews', x ->> 'review'), case when x ->> 'journal' <> '' then 'j:' || booknare.legacy_find('journals', x ->> 'journal') else x ->> 'key' end, booknare.person_of(x ->> 'from'), (x ->> 'at')::timestamptz)
      on conflict do nothing;
    end loop;

    for x in select * from jsonb_array_elements(p_data -> 'groups') loop
      v_where := '토의방 ' || (x ->> 'id'); v := booknare.legacy_new('groups', x ->> 'id'); continue when v is null;
      v_room := booknare.legacy_find('rooms', x ->> 'room'); v_no := (x ->> 'no')::int;
      -- 그사이 새 앱에서 같은 번호 모둠을 만들었으면 이름이 같은 토의방으로 옮김
      if exists (select 1 from booknare.discuss_groups where room_id = v_room and no = v_no and deleted_at is null) then v_no := null; end if;
      insert into booknare.discuss_groups (id, room_id, kind, no, name, code, created_by, closed_at, created_at)
      values (v, v_room, case when v_no is null then 'open' else 'team' end, v_no, x ->> 'name',
        case when v_no is not null then null when x ->> 'code' ~ '^[A-Z2-9]{5}$' and not exists (select 1 from booknare.discuss_groups where code = x ->> 'code') then x ->> 'code' else booknare.make_group_code() end,
        booknare.person_of(x ->> 'by'), case when (x ->> 'closed')::boolean then (x ->> 'updated_at')::timestamptz end, (x ->> 'created_at')::timestamptz);
      insert into booknare.discuss_members (group_id, person_id, joined_at)
      select v, booknare.person_of(m.e), (x ->> 'created_at')::timestamptz + m.i * interval '1 millisecond' from jsonb_array_elements_text(x -> 'members') with ordinality m(e, i)
      where exists (select 1 from booknare.members b where b.room_id = v_room and b.person_id = booknare.person_of(m.e));
    end loop;

    for x in select * from jsonb_array_elements(p_data -> 'sessions') loop
      v_where := '토의 ' || (x ->> 'id'); v := booknare.legacy_new('sessions', x ->> 'id'); continue when v is null;
      insert into booknare.discuss_sessions (id, group_id, title, book_mode, advice, advice_by, advice_at, summary, summary_by, summary_at, summary_rev, created_by, created_at)
      values (v, booknare.legacy_find('groups', x ->> 'group'), x ->> 'title', x ->> 'book_mode', x ->> 'advice', booknare.person_of(x ->> 'advice_by'), (x ->> 'advice_at')::timestamptz,
        x ->> 'summary', booknare.person_of(x ->> 'summary_by'), (x ->> 'summary_at')::timestamptz, case when x ->> 'summary' = '' then 0 else 1 end, booknare.person_of(x ->> 'by'), (x ->> 'created_at')::timestamptz);
    end loop;

    for x in select * from jsonb_array_elements(p_data -> 'shares') loop
      v_where := '토의공유 ' || (x ->> 'id'); v := booknare.legacy_new('shares', x ->> 'id'); continue when v is null;
      insert into booknare.discuss_shares (session_id, person_id, review_id, journal_id, topic, at)
      values (booknare.legacy_find('sessions', x ->> 'session'), booknare.person_of(x ->> 'email'), booknare.legacy_find('reviews', x ->> 'review'), booknare.legacy_find('journals', x ->> 'journal'), x ->> 'topic', (x ->> 'at')::timestamptz)
      on conflict do nothing;
    end loop;

    for x in select * from jsonb_array_elements(p_data -> 'lines') loop
      v_where := '토의기록 ' || (x ->> 'id'); v := booknare.legacy_new('lines', x ->> 'id'); continue when v is null;
      insert into booknare.discuss_lines (id, session_id, author_id, text, at)
      values (v, booknare.legacy_find('sessions', x ->> 'session'), booknare.person_of(x ->> 'author'), x ->> 'text', (x ->> 'at')::timestamptz);
    end loop;

    for x in select * from jsonb_array_elements(p_data -> 'tails') loop
      v_where := '꼬리질문 ' || (x ->> 'id'); v := booknare.legacy_new('tails', x ->> 'id'); continue when v is null;
      insert into booknare.tail_questions (id, review_id, slot, author_id, text, at, reply, replied_at)
      values (v, booknare.legacy_find('reviews', x ->> 'review'), x ->> 'slot', booknare.person_of(x ->> 'author'), x ->> 'text', (x ->> 'at')::timestamptz, x ->> 'reply', (x ->> 'reply_at')::timestamptz);
    end loop;

    select coalesce(jsonb_object_agg(k.kind, k.n), '{}') into v_out from (select kind, count(*) n from booknare.legacy_rows where at = now() group by kind) k;
    if p_dry then raise exception using errcode = 'BN001'; end if;
  exception
    when sqlstate 'BN001' then null; -- 여기까지 넣은 것이 모두 되돌려짐
    when others then raise exception '옛 시트의 ‘%’ 줄에서 멈춰 아무것도 옮기지 않았습니다. (%)', v_where, sqlerrm;
  end;
  return v_out;
end $$;

-- ───────────── 대조: 보낸 자료와 저장된 자료를 칸마다 비교 ─────────────
-- state: same(같음) · edited(옮긴 뒤 새 앱에서 고침, 또는 새 앱에 먼저 있던 것을 둠) · gone(새 앱에서 지움) · diff(다름) · missing(없음)
create function booknare.legacy_check(p_data jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  if not booknare.is_app_admin() then raise exception '관리자만 대조할 수 있습니다.'; end if;
  with src as (
    select k.kind, x.value x, x.value ->> 'id' id, l.new_id, l.at
      from unnest(array['teachers','students','rooms','members','settings','reviews','peer_feedback','rounds','journals','comments','groups','sessions','shares','lines','tails']) k(kind)
      cross join lateral jsonb_array_elements(p_data -> k.kind) x
      left join booknare.legacy_rows l on l.kind = k.kind and l.legacy_id = x.value ->> 'id'
  ), now_ (kind, id, x, moved, edited, stored) as (
    select s.kind, s.id, s.x, s.new_id is not null, true, (select jsonb_build_object('name', t.name) from booknare.staff t where t.person_id = booknare.person_of(s.id)) from src s where s.kind = 'teachers'
    union all select s.kind, s.id, s.x, s.new_id is not null, true, (select jsonb_build_object('cohort', p.cohort, 'class_no', p.class_no, 'number', p.number, 'name', p.name) from booknare.profiles p where p.person_id = booknare.person_of(s.id)) from src s where s.kind = 'students'
    union all select s.kind, s.id, s.x, s.new_id is not null, false, (select jsonb_build_object('name', r.name, 'school_year', r.school_year, 'teacher', booknare.email_of(r.teacher_id)) from booknare.rooms r where r.id = s.new_id) from src s where s.kind = 'rooms'
    union all select s.kind, s.id, s.x, s.new_id is not null, false, (select jsonb_build_object('email', booknare.email_of(m.person_id)) from booknare.members m where m.room_id = booknare.legacy_find('rooms', s.x ->> 'room') and m.person_id = booknare.person_of(s.x ->> 'email')) from src s where s.kind = 'members'
    union all select s.kind, s.id, s.x, s.new_id is not null, true, (select jsonb_build_object('value', p.value) from booknare.prompt_settings p where p.kind = s.x ->> 'kind' and p.room_id is not distinct from booknare.legacy_find('rooms', s.x ->> 'room')) from src s where s.kind = 'settings'
    union all select s.kind, s.id, s.x, s.new_id is not null, r.updated_at > s.at, case when r.id is not null then jsonb_build_object('email', booknare.email_of(r.person_id), 'genre', r.genre, 'title', r.title, 'author', r.author, 'publisher', r.publisher, 'period', r.period, 'reason', r.reason,
        'work', r.work, 'final_title', r.final_title, 'final_text', r.final_text, 'advice', coalesce(a.advice, ''), 'fb_overall', coalesce(f.overall, ''), 'fb_stages', coalesce(f.stages, '{}')) end
      from src s left join booknare.reviews r on r.id = s.new_id and r.deleted_at is null left join booknare.review_advice a on a.review_id = r.id left join booknare.review_feedback f on f.review_id = r.id where s.kind = 'reviews'
    union all select s.kind, s.id, s.x, s.new_id is not null, false, (select jsonb_build_object('author', booknare.email_of(f.author_id), 'text', f.text) from booknare.peer_feedback f where f.id = s.new_id) from src s where s.kind = 'peer_feedback'
    union all select s.kind, s.id, s.x, s.new_id is not null, false, (select jsonb_build_object('no', a.no, 'date', a.date, 'range', a.range, 'q_kind', a.q_kind, 'q_text', a.q_text) from booknare.journal_rounds a where a.id = s.new_id) from src s where s.kind = 'rounds'
    union all select s.kind, s.id, s.x, s.new_id is not null, j.updated_at > s.at, case when j.id is not null then jsonb_build_object('pages', j.pages, 'summary', j.summary, 'quote', j.quote, 'quote_page', j.quote_page, 'quote_why', j.quote_why,
        'learn', j.learn, 'feel', j.feel, 'wonder', j.wonder, 'q_kind', j.q_kind, 'q_text', j.q_text, 'q_answer', j.q_answer) end
      from src s left join booknare.journals j on j.id = s.new_id and j.deleted_at is null where s.kind = 'journals'
    union all select s.kind, s.id, s.x, s.new_id is not null, false, (select jsonb_build_object('author', booknare.email_of(c.author_id), 'text', c.text) from booknare.journal_comments c where c.id = s.new_id) from src s where s.kind = 'comments'
    union all select s.kind, s.id, s.x, s.new_id is not null, false, (select jsonb_build_object('name', g.name, 'members', (select coalesce(jsonb_agg(booknare.email_of(m.person_id) order by m.joined_at), '[]') from booknare.discuss_members m where m.group_id = g.id))
        from booknare.discuss_groups g where g.id = s.new_id and g.deleted_at is null) from src s where s.kind = 'groups'
    union all select s.kind, s.id, s.x, s.new_id is not null, false, (select jsonb_build_object('title', d.title, 'advice', d.advice, 'summary', d.summary) from booknare.discuss_sessions d where d.id = s.new_id and d.deleted_at is null) from src s where s.kind = 'sessions'
    union all select s.kind, s.id, s.x, s.new_id is not null, false, (select jsonb_build_object('topic', h.topic) from booknare.discuss_shares h where h.session_id = booknare.legacy_find('sessions', s.x ->> 'session') and h.person_id = booknare.person_of(s.x ->> 'email')) from src s where s.kind = 'shares'
    union all select s.kind, s.id, s.x, s.new_id is not null, false, (select jsonb_build_object('author', booknare.email_of(l.author_id), 'text', l.text) from booknare.discuss_lines l where l.id = s.new_id) from src s where s.kind = 'lines'
    union all select s.kind, s.id, s.x, s.new_id is not null, false, (select jsonb_build_object('author', booknare.email_of(t.author_id), 'slot', t.slot, 'text', t.text, 'reply', t.reply) from booknare.tail_questions t where t.id = s.new_id) from src s where s.kind = 'tails'
  )
  select jsonb_agg(jsonb_build_array(n.kind, n.id, case when n.stored is null then case when n.moved then 'gone' else 'missing' end
      when n.stored = (select jsonb_object_agg(k, n.x -> k) from jsonb_object_keys(n.stored) k) then 'same' when n.edited then 'edited' else 'diff' end)) into v from now_ n;
  return coalesce(v, '[]');
end $$;

revoke execute on function booknare.legacy_new(text, text), booknare.legacy_find(text, text), booknare.person_of(text), booknare.email_of(uuid),
  booknare.import_legacy(jsonb, boolean), booknare.legacy_check(jsonb) from public, anon, authenticated;
grant execute on function booknare.import_legacy(jsonb, boolean), booknare.legacy_check(jsonb) to authenticated;

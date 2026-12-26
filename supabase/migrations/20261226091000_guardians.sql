-- 책나래 2단계 (2/2): 학부모
-- 규칙
--  * 학부모는 학교 밖 구글 계정으로 들어옵니다. 학교 메일 제한(is_school, my_id, people)은 그대로 두고 따로 관리합니다.
--  * 학부모에게 열리는 것은 자녀 이름, 자녀의 완성본(review_finals), 자기가 쓴 피드백뿐입니다.
--  * 연결은 담당 교사가 만든 코드로만 합니다: 한 번만, 7일 동안, 학생 한 명에 두 명까지.
--  * 모으는 학부모 정보는 메일 주소뿐이고, 마지막 연결을 끊으면 함께 지웁니다.

create table booknare.guardians (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique,                   -- 로그인 계정 (bmr.uid())
  email text not null,
  created_at timestamptz not null default now()
);

create table booknare.guardian_links (
  guardian_id uuid not null references booknare.guardians(id) on delete cascade,
  person_id uuid not null references booknare.people(id),
  created_at timestamptz not null default now(),
  primary key (guardian_id, person_id)
);
create index on booknare.guardian_links (person_id);

create table booknare.guardian_codes (
  code text primary key check (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  person_id uuid not null references booknare.people(id),
  created_by uuid not null references booknare.people(id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days'
);
create index on booknare.guardian_codes (person_id);

-- 코드를 마구 넣어 보는 것 막기: 한 계정이 한 시간에 10번 틀리면 잠시 막음 (메일은 저장하지 않음)
create table booknare.guardian_tries (
  user_id uuid primary key,
  n int not null default 0,
  since timestamptz not null default now()
);

create table booknare.guardian_feedback (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references booknare.reviews(id),
  person_id uuid not null references booknare.people(id),
  guardian_id uuid references booknare.guardians(id) on delete set null,
  text text not null check (length(btrim(text)) >= 2 and length(text) <= 2000),
  hidden_at timestamptz,                          -- 교사가 숨김: 학생에게 보이지 않음
  at timestamptz not null default now()
);
create index on booknare.guardian_feedback (review_id);

-- ───────────── 권한 확인 도우미 ─────────────
create function booknare.is_outside_google() returns boolean
language sql stable security definer set search_path = '' as $$
  select bmr.uid() is not null and coalesce(bmr.email(), '') <> '' and lower(bmr.email()) not like '%@bmrschool.org'
     and coalesce(bmr.jwt()::jsonb -> 'amr' @> '[{"method":"oauth"}]'::jsonb, false)
$$;
create function booknare.my_guardian_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select g.id from booknare.guardians g where booknare.is_outside_google() and g.user_id = bmr.uid()
$$;
create function booknare.guardian_of(p_person uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from booknare.guardian_links l where l.person_id = p_person and l.guardian_id = booknare.my_guardian_id())
$$;
-- 그 학생이 있는 수업방의 담당 교사와 관리자
create function booknare.manages_student(p_person uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select booknare.is_app_admin() or (booknare.is_teacher() and exists (
    select 1 from booknare.members m join booknare.rooms r on r.id = m.room_id where m.person_id = p_person and r.teacher_id = booknare.my_id()))
$$;
create function booknare.manages_guardian(p_guardian uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from booknare.guardian_links l where l.guardian_id = p_guardian and booknare.manages_student(l.person_id))
$$;

-- ───────────── RLS ─────────────
alter table booknare.guardians         enable row level security;
alter table booknare.guardian_links    enable row level security;
alter table booknare.guardian_codes    enable row level security;
alter table booknare.guardian_tries    enable row level security; -- 정책 없음: 함수만 씀
alter table booknare.guardian_feedback enable row level security;
revoke all on booknare.guardians, booknare.guardian_links, booknare.guardian_codes, booknare.guardian_tries, booknare.guardian_feedback from anon, authenticated;
grant select on booknare.guardians, booknare.guardian_links, booknare.guardian_codes, booknare.guardian_feedback to authenticated;

create policy "담당 교사와 관리자" on booknare.guardians for select to authenticated using (booknare.manages_guardian(id));
create policy "담당 교사와 관리자" on booknare.guardian_links for select to authenticated using (booknare.manages_student(person_id));
create policy "담당 교사와 관리자" on booknare.guardian_codes for select to authenticated using (booknare.manages_student(person_id));
create policy "담당 교사와 관리자가 코드 지우기" on booknare.guardian_codes for delete to authenticated using (booknare.manages_student(person_id));
grant delete on booknare.guardian_codes to authenticated;

create policy "연결된 학부모" on booknare.review_finals for select to authenticated using (booknare.guardian_of(person_id));

create policy "쓴 학부모·그 학생·교사" on booknare.guardian_feedback for select to authenticated
  using ((guardian_id = (select booknare.my_guardian_id()) and booknare.guardian_of(person_id))
         or (person_id = (select booknare.my_id()) and hidden_at is null) or booknare.can_read_student(person_id));
create policy "쓴 학부모가 지우기" on booknare.guardian_feedback for delete to authenticated
  using (guardian_id = (select booknare.my_guardian_id()));
grant delete on booknare.guardian_feedback to authenticated;

-- ───────────── 교사 ─────────────
create function booknare.create_guardian_code(p_person uuid) returns booknare.guardian_codes
language plpgsql security definer set search_path = '' as $$
declare a constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; b bytea; v text := ''; r booknare.guardian_codes;
begin
  if not booknare.manages_student(p_person) then raise exception '내 수업방 학생의 학부모 코드만 만들 수 있습니다.'; end if;
  if not exists (select 1 from booknare.profiles where person_id = p_person) or exists (select 1 from booknare.staff where person_id = p_person) then
    raise exception '내 정보를 등록한 학생만 학부모와 연결할 수 있습니다.'; end if;
  delete from booknare.guardian_codes where person_id = p_person and expires_at < now();
  if (select count(*) from booknare.guardian_links where person_id = p_person) >= 2 then raise exception '이미 학부모 두 명이 연결되어 있어요.'; end if;
  if (select count(*) from booknare.guardian_codes where person_id = p_person) >= 2 then raise exception '아직 쓰지 않은 코드가 두 개 있어요. 쓰지 않을 코드를 지우고 다시 만드세요.'; end if;
  -- random() 은 짐작할 수 있어 안전한 난수(uuid)를 씀. 32글자라 한 바이트에 고르게 나뉨. 6·8번째 바이트는 고정된 비트가 있어 건너뜀
  b := uuid_send(gen_random_uuid());
  for i in 9..15 loop v := v || substr(a, get_byte(b, i) % 32 + 1, 1); end loop;
  v := v || substr(a, get_byte(b, 0) % 32 + 1, 1);
  insert into booknare.guardian_codes (code, person_id, created_by) values (v, p_person, booknare.my_id()) returning * into r;
  return r;
end $$;

create function booknare.unlink_guardian(p_guardian uuid, p_person uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not booknare.manages_student(p_person) then raise exception '내 수업방 학생의 연결만 끊을 수 있습니다.'; end if;
  delete from booknare.guardian_links where guardian_id = p_guardian and person_id = p_person;
  delete from booknare.guardians g where g.id = p_guardian and not exists (select 1 from booknare.guardian_links l where l.guardian_id = g.id);
  return true;
end $$;

create function booknare.hide_guardian_feedback(p_id uuid, p_hide boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update booknare.guardian_feedback set hidden_at = case when p_hide then now() end where id = p_id and booknare.manages_student(person_id);
  if not found then raise exception '내 수업방 학생의 피드백만 바꿀 수 있습니다.'; end if;
  return true;
end $$;

-- 학생: 연결된 학부모가 몇 명인지만 (메일은 보이지 않음)
create function booknare.my_guardian_count() returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from booknare.guardian_links where person_id = booknare.my_id()
$$;

-- ───────────── 학부모 ─────────────
-- 코드 확인과 연결. 틀린 횟수가 남아야 하므로 오류를 던지지 않고 결과(status)로 돌려줌
--   ok: 확인만(p_link = false), linked: 연결함, bad: 코드가 틀리거나 끝남, locked: 너무 많이 틀림, full: 두 명이 이미 연결됨
create function booknare.use_guardian_code(p_code text, p_link boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := bmr.uid(); c booknare.guardian_codes; t booknare.guardian_tries; v_name text; v_g uuid;
begin
  if not booknare.is_outside_google() then raise exception '학부모는 학교 메일이 아닌 구글 계정으로 로그인해 주세요.'; end if;
  insert into booknare.guardian_tries (user_id) values (v_uid) on conflict do nothing;
  select * into t from booknare.guardian_tries where user_id = v_uid for update;
  if t.since < now() - interval '1 hour' then
    update booknare.guardian_tries set n = 0, since = now() where user_id = v_uid; t.n := 0;
  end if;
  if t.n >= 10 then return jsonb_build_object('status', 'locked'); end if;
  select * into c from booknare.guardian_codes where code = upper(regexp_replace(p_code, '[\s-]', '', 'g')) and expires_at > now() for update;
  if c.code is null then
    update booknare.guardian_tries set n = n + 1 where user_id = v_uid;
    return jsonb_build_object('status', 'bad');
  end if;
  select name into v_name from booknare.profiles where person_id = c.person_id;
  if not p_link then return jsonb_build_object('status', 'ok', 'name', left(v_name, 1) || repeat('○', greatest(length(v_name) - 1, 1))); end if;

  perform 1 from booknare.people where id = c.person_id for update; -- 두 사람이 한꺼번에 연결해도 두 명을 넘지 않게
  v_g := booknare.my_guardian_id();
  if v_g is null or not exists (select 1 from booknare.guardian_links where guardian_id = v_g and person_id = c.person_id) then
    if (select count(*) from booknare.guardian_links where person_id = c.person_id) >= 2 then return jsonb_build_object('status', 'full'); end if;
    if v_g is null then insert into booknare.guardians (user_id, email) values (v_uid, lower(bmr.email())) returning id into v_g; end if;
    insert into booknare.guardian_links (guardian_id, person_id) values (v_g, c.person_id);
  end if;
  delete from booknare.guardian_codes where code = c.code; -- 한 번만
  delete from booknare.guardian_tries where user_id = v_uid;
  return jsonb_build_object('status', 'linked');
end $$;

create function booknare.my_children() returns table (person_id uuid, name text)
language sql stable security definer set search_path = '' as $$
  select l.person_id, p.name from booknare.guardian_links l join booknare.profiles p on p.person_id = l.person_id
   where l.guardian_id = booknare.my_guardian_id() order by l.created_at
$$;

create function booknare.add_guardian_feedback(p_review uuid, p_text text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_person uuid; v uuid;
begin
  select person_id into v_person from booknare.review_finals where review_id = p_review and booknare.guardian_of(person_id);
  if v_person is null then raise exception '서평을 찾을 수 없습니다. 학생이 완성을 취소했을 수 있어요.'; end if;
  if length(btrim(coalesce(p_text, ''))) < 2 then raise exception '피드백을 써 주세요.'; end if;
  insert into booknare.guardian_feedback (review_id, person_id, guardian_id, text) values (p_review, v_person, booknare.my_guardian_id(), btrim(p_text)) returning id into v;
  return v;
end $$;

-- ───────────── 함수 실행 권한 ─────────────
revoke execute on function
  booknare.is_outside_google(), booknare.my_guardian_id(), booknare.guardian_of(uuid), booknare.manages_student(uuid), booknare.manages_guardian(uuid),
  booknare.create_guardian_code(uuid), booknare.unlink_guardian(uuid, uuid), booknare.hide_guardian_feedback(uuid, boolean),
  booknare.my_guardian_count(), booknare.use_guardian_code(text, boolean), booknare.my_children(), booknare.add_guardian_feedback(uuid, text)
from public, anon, authenticated;
grant execute on function
  booknare.is_outside_google(), booknare.my_guardian_id(), booknare.guardian_of(uuid), booknare.manages_student(uuid), booknare.manages_guardian(uuid),
  booknare.create_guardian_code(uuid), booknare.unlink_guardian(uuid, uuid), booknare.hide_guardian_feedback(uuid, boolean),
  booknare.my_guardian_count(), booknare.use_guardian_code(text, boolean), booknare.my_children(), booknare.add_guardian_feedback(uuid, text)
to authenticated;

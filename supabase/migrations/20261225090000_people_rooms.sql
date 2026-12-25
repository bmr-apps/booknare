-- 책나래 1단계: 사람 · 교사 명단 · 학생 정보 · 수업방 · 기능 스위치
-- 규칙
--  * '로그인했다'만으로는 아무것도 볼 수 없습니다. 학교 메일 + 구글 로그인이어야 합니다.
--  * 교사 판별은 booknare.staff 표로만 합니다. bmr.is_staff() 는 쓰지 않습니다
--    (학생도 @bmrschool.org 메일이라 허브에서는 '개발자(staff)'가 될 수 있음).
--  * 교사는 모든 학생의 자료를 볼 수 있고, 고치는 것은 자기 수업방만(관리자는 모두).

-- ───────────── 표 ─────────────
create table booknare.people (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(btrim(email)) and email like '%@bmrschool.org'),
  created_at timestamptz not null default now()
);

create table booknare.staff (
  person_id uuid primary key references booknare.people(id),
  name text not null check (btrim(name) <> ''),
  role text not null default 'teacher' check (role in ('teacher', 'admin')),
  active boolean not null default true,
  invited_by uuid references booknare.people(id),
  invited_at timestamptz not null default now()
);

create table booknare.profiles (
  person_id uuid primary key references booknare.people(id),
  cohort int not null check (cohort between 0 and 999),
  class_no text not null check (btrim(class_no) <> '' and length(class_no) <= 20),
  number int not null check (number between 0 and 999),
  name text not null check (btrim(name) <> '' and length(name) <= 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table booknare.rooms (
  id uuid primary key default gen_random_uuid(),
  legacy_id text unique,                          -- 옛 시트의 '방 ID' (자료 이전용)
  name text not null check (btrim(name) <> '' and length(name) <= 100),
  school_year int not null check (school_year between 2000 and 2999),
  teacher_id uuid not null references booknare.people(id),
  archived boolean not null default false,
  gift_enabled boolean not null default false,    -- 짝에게 보내기: 이 수업방에서 켜기
  created_at timestamptz not null default now()
);
create index on booknare.rooms (teacher_id);

-- 입장 코드는 교사만 볼 수 있게 따로 둡니다
create table booknare.room_codes (
  room_id uuid primary key references booknare.rooms(id) on delete cascade,
  code text not null unique check (code ~ '^[A-Z]{6}$')
);

create table booknare.members (
  room_id uuid not null references booknare.rooms(id),
  person_id uuid not null references booknare.people(id),
  joined_at timestamptz not null default now(),
  primary key (room_id, person_id)
);
create index on booknare.members (person_id);

-- 학교 전체 스위치 (관리자)
create table booknare.app_settings (
  id boolean primary key default true check (id),
  gift_allowed boolean not null default true,     -- 끄면 모든 수업방에서 짝에게 보내기가 멈춤
  updated_at timestamptz not null default now()
);
insert into booknare.app_settings default values;

-- ───────────── 권한 확인 도우미 (참/거짓 또는 내 id 만 돌려줌) ─────────────
-- 학교 메일 + '구글로 로그인한 세션'만 인정합니다.
-- 이메일·비밀번호 가입은 메일 주인인지 확인되지 않을 수 있어, 남의 메일로 가입하는 것을 막습니다.
create function booknare.is_school() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(lower(bmr.email()) like '%@bmrschool.org', false)
     and coalesce(bmr.jwt()::jsonb -> 'amr' @> '[{"method":"oauth"}]'::jsonb, false)
$$;

create function booknare.my_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.id from booknare.people p
   where booknare.is_school() and p.email = lower(bmr.email())
$$;

create function booknare.is_teacher() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from booknare.staff s where s.person_id = booknare.my_id() and s.active)
$$;

create function booknare.is_app_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from booknare.staff s where s.person_id = booknare.my_id() and s.active and s.role = 'admin')
$$;

create function booknare.in_room(p_room uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from booknare.members m where m.room_id = p_room and m.person_id = booknare.my_id())
$$;

create function booknare.shares_room(p_person uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from booknare.members a join booknare.members b on b.room_id = a.room_id
     where a.person_id = booknare.my_id() and b.person_id = p_person)
$$;

create function booknare.can_edit_room(p_room uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select booknare.is_app_admin() or (booknare.is_teacher() and exists (
    select 1 from booknare.rooms r where r.id = p_room and r.teacher_id = booknare.my_id()))
$$;

-- 짝에게 보내기를 지금 이 방에서 쓸 수 있나? (보내기·받기 기능은 모두 이 함수로 확인)
create function booknare.gift_on(p_room uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select s.gift_allowed from booknare.app_settings s), false)
     and exists (select 1 from booknare.rooms r where r.id = p_room and r.gift_enabled and not r.archived)
     and (booknare.in_room(p_room) or booknare.is_teacher())
$$;

-- ───────────── RLS ─────────────
alter table booknare.people       enable row level security;
alter table booknare.staff        enable row level security;
alter table booknare.profiles     enable row level security;
alter table booknare.rooms        enable row level security;
alter table booknare.room_codes   enable row level security;
alter table booknare.members      enable row level security;
alter table booknare.app_settings enable row level security;

revoke all on booknare.people, booknare.staff, booknare.profiles, booknare.rooms,
              booknare.room_codes, booknare.members, booknare.app_settings from anon, authenticated;
grant select on booknare.people, booknare.staff, booknare.profiles, booknare.rooms,
                booknare.room_codes, booknare.members, booknare.app_settings to authenticated;

create policy "내 계정과 교사" on booknare.people for select to authenticated
  using (id = (select booknare.my_id()) or (select booknare.is_teacher()));

create policy "학교 사람은 교사 이름 보기" on booknare.staff for select to authenticated
  using ((select booknare.my_id()) is not null);

create policy "나·같은 방 친구·교사" on booknare.profiles for select to authenticated
  using (person_id = (select booknare.my_id()) or (select booknare.is_teacher()) or booknare.shares_room(person_id));
create policy "내 정보 쓰기" on booknare.profiles for insert to authenticated
  with check (person_id = (select booknare.my_id()));
create policy "내 정보 고치기" on booknare.profiles for update to authenticated
  using (person_id = (select booknare.my_id())) with check (person_id = (select booknare.my_id()));
grant insert (person_id, cohort, class_no, number, name) on booknare.profiles to authenticated;
grant update (cohort, class_no, number, name) on booknare.profiles to authenticated;

create policy "내가 들어간 방과 교사" on booknare.rooms for select to authenticated
  using ((select booknare.is_teacher()) or booknare.in_room(id));
create policy "담당 교사와 관리자가 고치기" on booknare.rooms for update to authenticated
  using (booknare.can_edit_room(id)) with check (booknare.can_edit_room(id));
grant update (name, school_year, archived, gift_enabled) on booknare.rooms to authenticated;

create policy "교사만 코드 보기" on booknare.room_codes for select to authenticated
  using ((select booknare.is_teacher()));

create policy "같은 방 명단과 교사" on booknare.members for select to authenticated
  using ((select booknare.is_teacher()) or booknare.in_room(room_id));
create policy "담당 교사와 관리자가 내보내기" on booknare.members for delete to authenticated
  using (booknare.can_edit_room(room_id));
grant delete on booknare.members to authenticated;

create policy "학교 사람은 스위치 보기" on booknare.app_settings for select to authenticated
  using ((select booknare.my_id()) is not null);
create policy "관리자가 스위치 바꾸기" on booknare.app_settings for update to authenticated
  using ((select booknare.is_app_admin())) with check ((select booknare.is_app_admin()));
grant update (gift_allowed) on booknare.app_settings to authenticated;

create function booknare.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
create trigger touch before update on booknare.profiles for each row execute function booknare.touch_updated_at();
create trigger touch before update on booknare.app_settings for each row execute function booknare.touch_updated_at();

-- ───────────── 동작 (RLS 로 표현하기 어려운 것만. 안에서 권한을 직접 확인) ─────────────
-- 로그인 직후 한 번 부름: 처음 온 학교 사람을 등록. 학교 사람이 아니면 false
create function booknare.ensure_me() returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_email text := lower(bmr.email()); v_id uuid;
begin
  if not booknare.is_school() then return false; end if;
  insert into booknare.people (email) values (v_email) on conflict (email) do nothing;
  select id into v_id from booknare.people where email = v_email;
  -- 첫 관리자: 공개 저장소에 메일을 적지 않으려고 해시로 비교. 관리자가 이미 있으면 아무 일도 하지 않음
  if encode(sha256(convert_to(v_email, 'UTF8')), 'hex') = '952157c19d663f91ea6226071313e4f825a4af3058acc3d605c105bc61b58b66'
     and not exists (select 1 from booknare.staff where role = 'admin') then
    insert into booknare.staff (person_id, name, role) values (v_id, '관리자', 'admin')
    on conflict (person_id) do update set role = 'admin', active = true;
  end if;
  return true;
end $$;

create function booknare.make_code() returns text
language plpgsql volatile set search_path = '' as $$
declare a constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ'; c text;
begin
  for t in 1..50 loop
    select string_agg(substr(a, 1 + floor(random() * length(a))::int, 1), '') into c from generate_series(1, 6);
    if not exists (select 1 from booknare.room_codes where code = c) then return c; end if;
  end loop;
  raise exception '코드를 만들지 못했습니다. 다시 시도하세요.';
end $$;

create function booknare.create_room(p_name text, p_year int) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if not booknare.is_teacher() then raise exception '이 기능을 쓸 권한이 없습니다.'; end if;
  insert into booknare.rooms (name, school_year, teacher_id) values (btrim(p_name), p_year, booknare.my_id()) returning id into v;
  insert into booknare.room_codes (room_id, code) values (v, booknare.make_code());
  return v;
end $$;

create function booknare.renew_room_code(p_room uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not booknare.can_edit_room(p_room) then raise exception '내가 만든 수업방만 바꿀 수 있습니다.'; end if;
  update booknare.room_codes set code = booknare.make_code() where room_id = p_room;
  return found;
end $$;

-- 들어가기 전에 어느 방인지 확인 (코드를 아는 사람에게 방 이름·교사 이름만 보여 줌)
create function booknare.preview_room(p_code text)
returns table (room_id uuid, name text, school_year int, teacher text, already boolean)
language sql stable security definer set search_path = '' as $$
  select r.id, r.name, r.school_year, s.name, booknare.in_room(r.id)
    from booknare.room_codes c
    join booknare.rooms r on r.id = c.room_id and not r.archived
    left join booknare.staff s on s.person_id = r.teacher_id
   where booknare.my_id() is not null and c.code = upper(regexp_replace(p_code, '\s', '', 'g'))
$$;

create function booknare.join_room(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := booknare.my_id(); v_room uuid;
begin
  if not exists (select 1 from booknare.profiles where person_id = v_me) then raise exception '먼저 내 정보를 등록하세요.'; end if;
  select p.room_id into v_room from booknare.preview_room(p_code) p;
  if v_room is null then raise exception '입장 코드가 맞지 않거나 보관된 수업방입니다. 코드를 다시 확인해 주세요.'; end if;
  insert into booknare.members (room_id, person_id) values (v_room, v_me) on conflict do nothing;
  return v_room;
end $$;

create function booknare.invite_teacher(p_email text, p_name text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_email text := lower(btrim(p_email)); v_id uuid;
begin
  if not booknare.is_app_admin() then raise exception '관리자만 초대할 수 있습니다.'; end if;
  if v_email !~ '^[^@\s]+@bmrschool\.org$' then raise exception '학교 메일(@bmrschool.org)만 초대할 수 있습니다.'; end if;
  insert into booknare.people (email) values (v_email) on conflict (email) do nothing;
  select id into v_id from booknare.people where email = v_email;
  if exists (select 1 from booknare.staff where person_id = v_id and role = 'admin') then raise exception '이미 관리자입니다.'; end if;
  insert into booknare.staff (person_id, name, invited_by) values (v_id, btrim(p_name), booknare.my_id())
  on conflict (person_id) do update set name = excluded.name, active = true;
  return true;
end $$;

create function booknare.set_teacher_active(p_person uuid, p_active boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not booknare.is_app_admin() then raise exception '관리자만 바꿀 수 있습니다.'; end if;
  update booknare.staff set active = p_active where person_id = p_person and role = 'teacher';
  return found;
end $$;

-- ───────────── 함수 실행 권한: 로그인한 사람만 ─────────────
revoke execute on function
  booknare.is_school(), booknare.my_id(), booknare.is_teacher(), booknare.is_app_admin(),
  booknare.in_room(uuid), booknare.shares_room(uuid), booknare.can_edit_room(uuid), booknare.gift_on(uuid),
  booknare.ensure_me(), booknare.create_room(text, int), booknare.renew_room_code(uuid),
  booknare.preview_room(text), booknare.join_room(text),
  booknare.invite_teacher(text, text), booknare.set_teacher_active(uuid, boolean),
  booknare.make_code(), booknare.touch_updated_at()
from public, anon, authenticated;
grant execute on function
  booknare.is_school(), booknare.my_id(), booknare.is_teacher(), booknare.is_app_admin(),
  booknare.in_room(uuid), booknare.shares_room(uuid), booknare.can_edit_room(uuid), booknare.gift_on(uuid),
  booknare.ensure_me(), booknare.create_room(text, int), booknare.renew_room_code(uuid),
  booknare.preview_room(text), booknare.join_room(text),
  booknare.invite_teacher(text, text), booknare.set_teacher_active(uuid, boolean)
to authenticated;

-- 시작용 documents 표는 '누구나 읽기'라서 책나래에서는 쓰지 않습니다. 실수로 학생 글이 공개되지 않게 막습니다.
revoke all on booknare.documents from anon, authenticated;
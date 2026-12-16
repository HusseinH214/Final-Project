-- Live Class Q&A: database schema for Supabase (Postgres).
-- Run this once in a new project: Supabase dashboard → SQL Editor → paste → Run.
-- See docs/data-design.md for what each table and field is for.
--
-- How access works:
--   * The website uses the public "anon" key, so anyone can call the database.
--   * Row Level Security lets the public only READ sessions and visible questions.
--   * Every write goes through a function below. Teacher functions check the
--     passcode on the server, so the passcode can't be bypassed from the browser.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------- tables

-- One session per course code: CS267 is the same board all semester.
create table sessions (
  id             uuid primary key default gen_random_uuid(),
  join_code      text not null unique             -- the course code, standard form: CS267
                 check (join_code ~ '^[A-Z0-9]{2,20}$'),
  course_title   text,                            -- optional, e.g. Intro to HCI
  date           date not null default current_date,  -- when the board was first opened
  confused_count integer not null default 0
);

create table questions (
  id          uuid primary key default gen_random_uuid(),
  session_id  uuid not null references sessions (id) on delete cascade,
  text        text not null check (char_length(text) between 1 and 500),
  created_at  timestamptz not null default now(),
  status      text not null default 'open' check (status in ('open', 'resolved')),
  resolved_at timestamptz,
  answer      text,
  upvotes     integer not null default 0,
  hidden      boolean not null default false
);

create index questions_session_status on questions (session_id, status);

-- One row per student per question, so nobody can upvote twice.
create table upvotes (
  question_id uuid not null references questions (id) on delete cascade,
  student_id  text not null,
  primary key (question_id, student_id)
);

-- One row per "I'm confused" press, with its time, so the professor's view can count
-- the presses in the last few minutes and the server can limit each student to one
-- press a minute. sessions.confused_count keeps the running total.
create table confused_presses (
  id          bigint generated always as identity primary key,
  session_id  uuid not null references sessions (id) on delete cascade,
  student_id  text not null,
  pressed_at  timestamptz not null default now()
);

create index confused_presses_session_time on confused_presses (session_id, pressed_at);

-- Exactly one row: the shared teacher passcode, stored as a bcrypt hash.
create table settings (
  id               boolean primary key default true check (id),
  teacher_passcode text not null
);

-- Default teacher passcode. Change it from the site: Settings → Change passcode.
insert into settings (teacher_passcode)
values (extensions.crypt('teacher123', extensions.gen_salt('bf')));

-- ---------------------------------------------------------------- access rules

alter table sessions  enable row level security;
alter table questions enable row level security;
alter table upvotes   enable row level security;
alter table settings  enable row level security;
alter table confused_presses enable row level security;

create policy "anyone can read sessions"
  on sessions for select using (true);

create policy "anyone can read questions that are not hidden"
  on questions for select using (not hidden);

-- upvotes, settings and confused_presses have no policies: only the functions below
-- can touch them.

-- Newer Supabase projects don't give the website any table access by default,
-- so grant exactly what it needs: read sessions and questions, nothing else.
grant usage on schema public to anon, authenticated;
grant select on sessions, questions to anon, authenticated;

-- ---------------------------------------------------------------- passcode helpers

create or replace function check_passcode(p_passcode text)
returns boolean
language sql stable security definer
set search_path = public, extensions
as $$
  select exists (
    select 1 from settings
    where teacher_passcode = crypt(coalesce(p_passcode, ''), teacher_passcode)
  );
$$;

create or replace function assert_teacher(p_passcode text)
returns void
language plpgsql stable security definer
set search_path = public, extensions
as $$
begin
  if not check_passcode(p_passcode) then
    raise exception 'Wrong passcode';
  end if;
end;
$$;

revoke execute on function assert_teacher(text) from public, anon, authenticated;

-- ---------------------------------------------------------------- student actions

create or replace function ask_question(p_session_id uuid, p_text text)
returns uuid
language plpgsql security definer
set search_path = public, extensions
as $$
declare
  new_id uuid;
begin
  p_text := trim(coalesce(p_text, ''));
  if p_text = '' then
    raise exception 'Question is empty';
  end if;
  if char_length(p_text) > 500 then
    raise exception 'Question is too long (500 characters max)';
  end if;
  if not exists (select 1 from sessions where id = p_session_id) then
    raise exception 'Class session not found';
  end if;

  insert into questions (session_id, text)
  values (p_session_id, p_text)
  returning id into new_id;
  return new_id;
end;
$$;

-- Returns the question's new upvote count. Upvoting twice does nothing.
create or replace function upvote_question(p_question_id uuid, p_student_id text)
returns integer
language plpgsql security definer
set search_path = public, extensions
as $$
declare
  added integer;
begin
  if p_student_id is null or char_length(p_student_id) < 8 then
    raise exception 'Missing student ID';
  end if;
  if not exists (
    select 1 from questions
    where id = p_question_id and status = 'open' and not hidden
  ) then
    raise exception 'That question is no longer open';
  end if;

  insert into upvotes (question_id, student_id)
  values (p_question_id, p_student_id)
  on conflict do nothing;
  get diagnostics added = row_count;

  if added > 0 then
    update questions set upvotes = upvotes + 1 where id = p_question_id;
  end if;

  return (select upvotes from questions where id = p_question_id);
end;
$$;

-- Takes back this student's upvote. Returns the question's new count.
-- Only while the question is open, same as upvoting.
create or replace function remove_upvote(p_question_id uuid, p_student_id text)
returns integer
language plpgsql security definer
set search_path = public, extensions
as $$
declare
  removed integer;
begin
  if p_student_id is null or char_length(p_student_id) < 8 then
    raise exception 'Missing student ID';
  end if;
  if not exists (
    select 1 from questions
    where id = p_question_id and status = 'open' and not hidden
  ) then
    raise exception 'That question is no longer open';
  end if;

  delete from upvotes
  where question_id = p_question_id and student_id = p_student_id;
  get diagnostics removed = row_count;

  if removed > 0 then
    update questions set upvotes = greatest(upvotes - 1, 0) where id = p_question_id;
  end if;

  return (select upvotes from questions where id = p_question_id);
end;
$$;

-- "I'm confused" button. Returns the session's new total.
-- Each student can press it once a minute; the limit is checked here, not just in the browser.
create or replace function press_confused(p_session_id uuid, p_student_id text)
returns integer
language plpgsql security definer
set search_path = public, extensions
as $$
declare
  new_count integer;
begin
  if p_student_id is null or char_length(p_student_id) < 8 then
    raise exception 'Missing student ID';
  end if;
  if not exists (select 1 from sessions where id = p_session_id) then
    raise exception 'Class session not found';
  end if;

  -- One press at a time per student, so two quick taps can't both get through.
  perform pg_advisory_xact_lock(hashtext(p_session_id::text || ':' || p_student_id));
  if exists (
    select 1 from confused_presses
    where session_id = p_session_id
      and student_id = p_student_id
      and pressed_at > now() - interval '1 minute'
  ) then
    raise exception 'You already pressed it. You can press it again in a minute.';
  end if;

  insert into confused_presses (session_id, student_id) values (p_session_id, p_student_id);

  update sessions
  set confused_count = confused_count + 1
  where id = p_session_id
  returning confused_count into new_count;
  return new_count;
end;
$$;

-- For the professor's confusion indicator: presses in the last few minutes, and the
-- session total. Returns no row if the session has been deleted.
create or replace function confusion_stats(p_session_id uuid, p_window_minutes integer default 5)
returns table (recent integer, total integer)
language sql stable security definer
set search_path = public, extensions
as $$
  select
    (select count(*)::integer from confused_presses p
      where p.session_id = s.id
        and p.pressed_at > now() - make_interval(mins => least(greatest(coalesce(p_window_minutes, 5), 1), 60))),
    s.confused_count
  from sessions s
  where s.id = p_session_id;
$$;

-- ---------------------------------------------------------------- teacher actions

-- Course codes are compared without case, spaces or punctuation:
-- 'CS-267', 'cs267' and 'cs 267' are all 'CS267'.
create or replace function normalize_course_code(p_code text)
returns text
language sql immutable
as $$
  select upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
$$;

-- Open the board for a course code, creating it the first time.
-- A title, if given, is saved (or replaces the old one); a blank title keeps the old one.
create or replace function open_session(p_passcode text, p_course_code text, p_course_title text default null)
returns sessions
language plpgsql security definer
set search_path = public, extensions
as $$
declare
  code    text := normalize_course_code(p_course_code);
  title   text := nullif(trim(coalesce(p_course_title, '')), '');
  row_out sessions;
begin
  perform assert_teacher(p_passcode);

  if char_length(code) < 2 or char_length(code) > 20 then
    raise exception 'Enter a course code of 2 to 20 letters and numbers, like CS267';
  end if;
  if char_length(title) > 80 then
    raise exception 'Course title is too long (80 characters max)';
  end if;

  insert into sessions (join_code, course_title)
  values (code, title)
  on conflict (join_code) do update
    set course_title = coalesce(excluded.course_title, sessions.course_title)
  returning * into row_out;
  return row_out;
end;
$$;

create or replace function resolve_question(p_passcode text, p_question_id uuid, p_answer text default null)
returns void
language plpgsql security definer
set search_path = public, extensions
as $$
begin
  perform assert_teacher(p_passcode);
  update questions
  set status = 'resolved',
      resolved_at = now(),
      answer = nullif(trim(coalesce(p_answer, '')), '')
  where id = p_question_id;
end;
$$;

-- Hide (or unhide) a question: it leaves the live board but stays in history.
create or replace function set_question_hidden(p_passcode text, p_question_id uuid, p_hidden boolean)
returns void
language plpgsql security definer
set search_path = public, extensions
as $$
begin
  perform assert_teacher(p_passcode);
  update questions set hidden = p_hidden where id = p_question_id;
end;
$$;

-- Delete a question for good (its upvotes go with it).
create or replace function delete_question(p_passcode text, p_question_id uuid)
returns void
language plpgsql security definer
set search_path = public, extensions
as $$
begin
  perform assert_teacher(p_passcode);
  delete from questions where id = p_question_id;
end;
$$;

create or replace function change_passcode(p_old_passcode text, p_new_passcode text)
returns void
language plpgsql security definer
set search_path = public, extensions
as $$
begin
  perform assert_teacher(p_old_passcode);
  if char_length(coalesce(p_new_passcode, '')) < 4 then
    raise exception 'New passcode must be at least 4 characters';
  end if;
  update settings set teacher_passcode = crypt(p_new_passcode, gen_salt('bf'));
end;
$$;

-- Delete a whole session for good: its questions and upvotes go with it.
create or replace function delete_session(p_passcode text, p_session_id uuid)
returns void
language plpgsql security definer
set search_path = public, extensions
as $$
begin
  perform assert_teacher(p_passcode);
  delete from sessions where id = p_session_id;
end;
$$;

-- Every question that was not deleted, hidden ones included, with its session.
create or replace function teacher_history(p_passcode text)
returns table (
  id           uuid,
  session_id   uuid,
  join_code    text,
  course_title text,
  session_date date,
  text         text,
  created_at   timestamptz,
  status       text,
  resolved_at  timestamptz,
  answer       text,
  upvotes      integer,
  hidden       boolean
)
language plpgsql stable security definer
set search_path = public, extensions
as $$
begin
  perform assert_teacher(p_passcode);
  return query
    select q.id, q.session_id, s.join_code, s.course_title, s.date,
           q.text, q.created_at, q.status, q.resolved_at, q.answer, q.upvotes, q.hidden
    from questions q
    join sessions s on s.id = q.session_id
    order by s.date desc, s.join_code, q.created_at;
end;
$$;

-- ---------------------------------------------------------------- function access

-- Let the website call these functions (newer projects don't allow it by default).
grant execute on function
  check_passcode(text),
  ask_question(uuid, text),
  upvote_question(uuid, text),
  remove_upvote(uuid, text),
  press_confused(uuid, text),
  confusion_stats(uuid, integer),
  open_session(text, text, text),
  resolve_question(text, uuid, text),
  set_question_hidden(text, uuid, boolean),
  delete_question(text, uuid),
  delete_session(text, uuid),
  change_passcode(text, text),
  teacher_history(text)
to anon, authenticated;

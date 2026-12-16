-- One-time update for a database set up with the old schema.sql
-- (random join codes like CS267-S8 and a required course name).
-- Run once: Supabase → SQL Editor → New query → paste this file → Run.
-- A brand-new project doesn't need this: just run db/schema.sql.
--
-- After this:
--   * The class code is the course code (CS267), one board per code.
--   * Codes are stored without case, spaces or punctuation, so students can type
--     CS-267, cs267 or cs 267.
--   * The course name becomes an optional course title.
--
-- Existing sessions keep their old codes, minus the dash (CS267-S8 → CS267S8).
-- Delete old test sessions from the teacher page if you don't need them.

begin;

-- ---- sessions table
alter table sessions rename column course_name to course_title;
alter table sessions alter column course_title drop not null;

update sessions set join_code = upper(regexp_replace(join_code, '[^A-Za-z0-9]', '', 'g'));

alter table sessions
  add constraint sessions_join_code_format check (join_code ~ '^[A-Z0-9]{2,20}$');

-- ---- old function that made random codes
drop function create_session(text, text);

-- ---- new functions (same as in schema.sql)

create or replace function normalize_course_code(p_code text)
returns text
language sql immutable
as $$
  select upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
$$;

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

-- teacher_history returns course_title now, so it has to be dropped and remade.
drop function teacher_history(text);

create function teacher_history(p_passcode text)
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

grant execute on function
  open_session(text, text, text),
  teacher_history(text)
to anon, authenticated;

commit;

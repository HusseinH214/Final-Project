-- Update for an EXISTING Live Class Q&A database: confusion indicator fix.
-- Run once: Supabase dashboard → SQL Editor → paste this whole file → Run.
-- (New projects don't need it: db/schema.sql already includes these changes.)
--
-- What it does:
--   * Adds confused_presses: one row per "I'm confused" press, with its time.
--   * press_confused now takes the student's ID and allows one press per student a minute.
--   * Adds confusion_stats: presses in the last few minutes plus the session total,
--     so the professor's indicator is right after a reload or on another device.
-- Existing totals in sessions.confused_count are kept.

begin;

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

alter table confused_presses enable row level security;
-- No policies: only the functions below can read or write it.

-- The old one-argument version had no per-student limit; remove it so it can't be called.
drop function if exists press_confused(uuid);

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

grant execute on function
  press_confused(uuid, text),
  confusion_stats(uuid, integer)
to anon, authenticated;

commit;

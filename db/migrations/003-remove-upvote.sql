-- Update for an EXISTING Live Class Q&A database: students can take back an upvote.
-- Run once: Supabase dashboard → SQL Editor → New query → paste this whole file → Run.
-- (New projects don't need it: db/schema.sql already includes it.)

begin;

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

grant execute on function remove_upvote(uuid, text) to anon, authenticated;

commit;

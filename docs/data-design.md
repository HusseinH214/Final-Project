# Data design

## Tables

### `sessions` (one per lecture)

| Field        | Type      | Notes                                   |
|--------------|-----------|-----------------------------------------|
| id           | uuid / pk |                                         |
| join_code    | text      | Short and unique, e.g. `CS101-A7`       |
| course_name  | text      |                                         |
| date         | date      |                                         |
| passcode     | text      | Teacher passcode; store a hash, not plain text |

### `questions`

| Field        | Type      | Notes                                   |
|--------------|-----------|-----------------------------------------|
| id           | uuid / pk |                                         |
| session_id   | fk → sessions.id |                                  |
| text         | text      |                                         |
| created_at   | timestamp |                                         |
| status       | text      | `open` or `resolved`                    |
| resolved_at  | timestamp | Null until resolved                     |
| answer       | text      | Optional                                |
| upvotes      | integer   | Default 0                               |

## Features as queries

| Feature     | Query |
|-------------|-------|
| Live board  | questions where `session_id = current` and `status = 'open'` |
| Resolve     | set `status = 'resolved'`, `resolved_at = now()` (never deleted) |
| Delete      | professor only; for spam or inappropriate questions |
| History     | all questions, grouped by session or date |
| I'm lost    | counter that starts at 0 for each new session |

## Open questions

- **Where does the "I'm lost" count live?** It is not in either table yet. Options: a
  `confused_count` column on `sessions` (simple, resets per session), or a third
  `confusion` table of (session_id, student_id, time) so it can decay over time and
  each student counts once.
- **Upvoting more than once:** with only a count, one student can upvote many times.
  An `upvotes(question_id, student_id)` table would stop that.
- **Delete vs. keep history:** a hard delete removes the question from history. A
  `deleted` status would hide it and still keep a record.
- **Passcode:** per session (as above) or per teacher/course? "Change passcode" in
  settings suggests one passcode that is reused.

# Data design

## Tables

### `sessions` (one per lecture)

| Field          | Type      | Notes                                         |
|----------------|-----------|-----------------------------------------------|
| id             | uuid / pk |                                               |
| join_code      | text      | Short and unique, e.g. `CS101-A7`; goes in the QR code / link |
| course_name    | text      |                                               |
| date           | date      |                                               |
| confused_count | integer   | "I'm lost" presses; starts at 0, so it resets with each new session |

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
| upvotes      | integer   | Default 0; kept in step with the `upvotes` table |
| hidden       | boolean   | Default false; hidden questions leave the board but stay in history |

### `upvotes` (one row per student per question)

| Field        | Type      | Notes                                   |
|--------------|-----------|-----------------------------------------|
| question_id  | fk → questions.id |                                 |
| student_id   | text      | The random ID from the student's browser |

Primary key is (`question_id`, `student_id`), so a student can upvote a question only once.

### `confused_presses` (one row per "I'm confused" press)

| Field        | Type      | Notes                                   |
|--------------|-----------|-----------------------------------------|
| id           | bigint / pk |                                       |
| session_id   | fk → sessions.id |                                  |
| student_id   | text      | The random ID from the student's browser |
| pressed_at   | timestamp | Used to count presses in the last few minutes and to allow one press per student a minute |

### `settings` (a single row)

| Field             | Type | Notes                                            |
|-------------------|------|--------------------------------------------------|
| teacher_passcode  | text | Starts as a default passcode; the teacher can change it in Settings. Store a hash, not plain text. |

## Who needs what

- **Students:** no passcode. They open the QR code or link (it contains the join
  code), choose **Student**, and land on the board with a random anonymous ID.
- **Teachers:** choose **Teacher** and enter the passcode. It starts as the site's
  default and can be changed under Settings → Change passcode. There is one
  passcode for the whole site, shared by all teachers (fine for a class project).

## Features as queries

| Feature     | Query |
|-------------|-------|
| Live board  | questions where `session_id = current`, `status = 'open'` and `hidden = false` |
| Resolve     | set `status = 'resolved'`, `resolved_at = now()` |
| Hide        | set `hidden = true`; off the board, still visible in history |
| Delete      | remove the question (and its upvotes) for good; it is not in history |
| Delete session | remove the session and all its questions and upvotes for good |
| Upvote      | insert into `upvotes`; if the row already exists, do nothing; otherwise add 1 to `questions.upvotes` |
| I'm lost    | refuse if this student pressed in the last minute; otherwise insert into `confused_presses` and add 1 to `sessions.confused_count` |
| Confusion indicator | count `confused_presses` for the session in the last 5 minutes, plus `sessions.confused_count` |
| History     | all questions not deleted, grouped by session or date |
| Change passcode | update `settings.teacher_passcode` |

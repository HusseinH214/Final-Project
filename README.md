# Live Class Q&A

A static website where students post anonymous questions during lecture and the
professor sees them live. The data is stored in a hosted database.

## Users and flow

See [docs/wireframes/sketch.pdf](docs/wireframes/sketch.pdf).

- **Student:** opens the QR code or link, chooses Student (no passcode), gets a random anonymous ID, posts
  and upvotes questions (clicking again takes the upvote back), and can press **I'm confused**.
- **Teacher:** enters the teacher passcode (a site default they can change), sees open questions with upvote counts, resolves, hides
  or deletes them, watches the confusion indicator, and can view history or change
  the passcode in settings.

## Structure

```
index.html          Login / join: pick Student or Teacher
student.html        Student board: questions, I'm confused, ask box
teacher-login.html  Teacher passcode screen
teacher.html        Professor view: questions, resolve/hide/delete, settings, confusion
history.html        Every question, grouped by session or date
css/styles.css      Shared styles
js/                 One script per page, plus shared ones:
  config.js           Supabase URL/key and timing settings
  db.js               Every database call
  common.js           Page helpers and the teacher login
  student-id.js       Random anonymous student ID
db/schema.sql       Tables, access rules and database functions
db/migrations/      One-time updates for a database made from an older schema.sql
docs/               Data design and wireframes
```

## Stack

- Plain HTML, CSS and JavaScript (no build step), hosted on GitHub Pages or a
  similar host.
- Database: Supabase (Postgres), called from the browser with supabase-js.
- Pages check for new questions every 3 seconds (`POLL_MS` in `js/config.js`).

## Setup
Log in as a teacher with the default passcode **`teacher123`**, then change it under
   Settings → Change passcode.

Already set up with an older version? Run any files in `db/migrations/` you haven't run
yet, in number order, in the SQL Editor. A fresh project only needs `db/schema.sql`.

## How security works

The browser never writes to the tables directly. Row Level Security only allows
reading sessions and questions that are not hidden. Every change goes through a
database function: students can ask, upvote (once each, and take it back) and press "I'm confused";
teacher functions (start session, resolve, hide, delete, history, change passcode)
check the passcode on the server first. The passcode is stored as a bcrypt hash.

## Confusion indicator

The professor view shows how many "I'm confused" presses came in during the last
5 minutes, and the total for the session. It turns yellow at 1–2 recent presses and
red at 3 or more. A student can press it once a minute.

## Updating the live site

Browsers keep CSS and JS files for up to 10 minutes, so after an update a page can
mix new and old files. Every page links them with a version number, like
`css/styles.css?v=2`. When you change any CSS or JS file, raise that number on all
pages (find and replace `?v=2` with `?v=3`) so browsers download the new files.

## Data

See [docs/data-design.md](docs/data-design.md).

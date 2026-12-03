# Live Class Q&A

A static website where students post anonymous questions during lecture and the
professor sees them live. The data is stored in a hosted database.

## Users and flow

See [docs/wireframes/sketch.pdf](docs/wireframes/sketch.pdf).

- **Student:** opens the QR code or link, chooses Student (no passcode), gets a random anonymous ID, posts
  and upvotes questions, and can press **I'm confused**.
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
docs/               Data design and wireframes
```

## Stack

- Plain HTML, CSS and JavaScript (no build step), hosted on GitHub Pages or a
  similar host.
- Database: Supabase (Postgres), called from the browser with supabase-js.
- Pages check for new questions every 3 seconds (`POLL_MS` in `js/config.js`).

## Setup

1. Create a free project at [supabase.com](https://supabase.com).
2. In the dashboard, open **SQL Editor**, paste all of [db/schema.sql](db/schema.sql)
   and click **Run**. Do this once.
3. Open **Project Settings → API** and copy the **Project URL** and the **anon public**
   key into [js/config.js](js/config.js). The anon key is meant to be public: the
   database rules only let the site read questions and call the functions in the
   schema. Never put the `service_role` key in the site.
4. Open `index.html` in a browser to try it. For students to join from their phones,
   the site has to be online: push the repo to GitHub and turn on **GitHub Pages**
   (Settings → Pages → deploy from `main`). The QR code uses whatever address the
   teacher page is opened from.
5. Log in as a teacher with the default passcode **`teacher123`**, then change it under
   Settings → Change passcode.

## How security works

The browser never writes to the tables directly. Row Level Security only allows
reading sessions and questions that are not hidden. Every change goes through a
database function: students can ask, upvote (once each) and press "I'm confused";
teacher functions (start session, resolve, hide, delete, history, change passcode)
check the passcode on the server first. The passcode is stored as a bcrypt hash.

## Confusion indicator

The professor view shows how many "I'm confused" presses came in during the last
5 minutes, and the total for the session. It turns yellow at 1–2 recent presses and
red at 3 or more. A student can press it once a minute.

## Data

See [docs/data-design.md](docs/data-design.md).

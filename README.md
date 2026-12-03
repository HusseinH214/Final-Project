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
js/                 One script per page, plus db.js, config.js, student-id.js
db/schema.sql       Table definitions
docs/               Data design and wireframes
```

## Stack

- Plain HTML, CSS and JavaScript (no build step), hosted on GitHub Pages or a
  similar host.
- Database: Supabase (Postgres) is the planned choice. Its JS client works from a
  static page and supports live updates.

## Data

See [docs/data-design.md](docs/data-design.md).

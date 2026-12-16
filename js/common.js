// Small helpers shared by every page.

function getParam(name) {
  return new URLSearchParams(location.search).get(name);
}

// Build an element. Text always goes in as textContent, never as HTML,
// so a question can't inject markup into the page.
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === "class") el.className = value;
    else if (key.startsWith("on")) el.addEventListener(key.slice(2), value);
    else if (key in el) el[key] = value;
    else el.setAttribute(key, value);
  }
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return el;
}

// The "Answer: …" line under an answered question, shared by the student and teacher boards.
function fillAnswer(el, q) {
  if (q.answer) {
    el.replaceChildren(h("strong", {}, "Answer: "), q.answer);
    el.classList.remove("none");
  } else {
    el.textContent = "Answered in class.";
    el.classList.add("none");
  }
}

// "CS267 · Intro to HCI", or just "CS267" when there's no title.
function courseLabel(session) {
  return session.course_title ? `${session.join_code} · ${session.course_title}` : session.join_code;
}

// Fill a heading with the course code and, next to it, the title if there is one.
function showCourseHeading(el, session) {
  el.replaceChildren(
    session.join_code,
    session.course_title ? h("span", { class: "course-title" }, session.course_title) : null
  );
}

function showMessage(el, text, kind = "error") {
  el.textContent = text || "";
  el.className = `message ${kind}`;
  el.hidden = !text;
}

function formatTime(iso) {
  return new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

// "2026-12-03" → "Thu, Dec 3, 2026" (parsed as a local date, not UTC).
function formatDate(value) {
  const [y, m, d] = String(value).slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString([], {
    weekday: "short", month: "short", day: "numeric", year: "numeric",
  });
}

// Keeps a list's elements in step with fresh data without rebuilding it, so
// open menus and half-typed answers survive each refresh.
//   create(item) → a new <li>;  update(li, item) → refresh what changed.
function keyedList(container, create, update) {
  const nodes = new Map();
  return {
    render(items) {
      const ids = new Set(items.map((item) => item.id));
      for (const [id, node] of nodes) {
        if (!ids.has(id)) {
          node.remove();
          nodes.delete(id);
        }
      }
      items.forEach((item, i) => {
        let node = nodes.get(item.id);
        if (!node) {
          node = create(item);
          nodes.set(item.id, node);
        }
        update(node, item);
        const current = container.children[i];
        if (current !== node) container.insertBefore(node, current || null);
      });
    },
  };
}

// ---- teacher login, kept for this browser tab only

const PASSCODE_KEY = "qa.passcode";

const getPasscode = () => sessionStorage.getItem(PASSCODE_KEY);
const setPasscode = (passcode) => sessionStorage.setItem(PASSCODE_KEY, passcode);
const clearPasscode = () => sessionStorage.removeItem(PASSCODE_KEY);

// On teacher pages: returns the passcode, or sends the user to log in.
function requireTeacher() {
  const passcode = getPasscode();
  if (!passcode) location.replace("teacher-login.html");
  return passcode;
}

// If the passcode stopped working (changed elsewhere), log out; otherwise show the error.
function handleTeacherError(err, messageEl) {
  if (/wrong passcode/i.test(err.message)) {
    clearPasscode();
    location.replace("teacher-login.html");
    return;
  }
  showMessage(messageEl, err.message);
}

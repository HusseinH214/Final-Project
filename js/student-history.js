// student-history.html?code=CS101-A7: every past session of the same course, with its
// questions and answers. Read-only; hidden questions never appear (the database
// doesn't return them to students).

(async function () {
  const code = (getParam("code") || "").trim().toUpperCase();
  if (!code) {
    location.replace("index.html");
    return;
  }

  const els = {
    title: document.getElementById("title"),
    back: document.getElementById("back-link"),
    search: document.getElementById("search"),
    answeredOnly: document.getElementById("answered-only"),
    groups: document.getElementById("groups"),
    empty: document.getElementById("empty"),
    message: document.getElementById("message"),
  };
  els.back.href = `student.html?code=${encodeURIComponent(code)}`;

  let sessions = [];
  let questions = [];
  let currentId = null;

  try {
    const current = await db.findSessionByCode(code);
    if (!current) {
      els.message.replaceChildren(
        `There is no class with the code ${code}. `,
        h("a", { href: "index.html" }, "Try another code")
      );
      els.message.className = "message error";
      els.message.hidden = false;
      return;
    }
    currentId = current.id;
    els.title.textContent = `${current.course_name}: past questions`;
    document.title = `${current.course_name}: Past questions`;

    sessions = await db.courseSessions(current);
    questions = sessions.length ? await db.questionsForSessions(sessions.map((s) => s.id)) : [];
    render();
  } catch (err) {
    showMessage(els.message, err.message);
  }

  function render() {
    const term = els.search.value.trim().toLowerCase();
    const matches = (q) =>
      (!els.answeredOnly.checked || q.status === "resolved") &&
      (!term || q.text.toLowerCase().includes(term) || (q.answer || "").toLowerCase().includes(term));

    const groups = sessions
      .map((s) => ({ session: s, items: questions.filter((q) => q.session_id === s.id && matches(q)) }))
      .filter((g) => g.items.length > 0);

    els.empty.textContent = term || els.answeredOnly.checked ? "No questions match." : "No questions yet.";
    els.empty.hidden = groups.length > 0;

    els.groups.replaceChildren(
      ...groups.map(({ session, items }) => {
        const answered = items.filter((q) => q.status === "resolved").length;
        const isCurrent = session.id === currentId;
        return h(
          "section",
          { class: "history-group" },
          h("h2", {}, formatDate(session.date), isCurrent && h("span", { class: "tag open current-tag" }, "This class")),
          h("p", { class: "muted small" }, `${session.join_code} · ${items.length} question${items.length === 1 ? "" : "s"}, ${answered} answered`),
          h("ul", { class: "question-list" }, items.map(historyItem))
        );
      })
    );
  }

  function historyItem(q) {
    const answered = q.status === "resolved";
    const answer = answered && h("p", { class: "answer" });
    if (answer) fillAnswer(answer, q);
    return h(
      "li",
      { class: `card${answered ? " is-answered" : ""}` },
      h("p", { class: "q-text" }, q.text),
      h(
        "div",
        { class: "q-side" },
        h("span", { class: `tag ${answered ? "resolved" : "open"}` }, answered ? "Answered" : "Not answered"),
        h("span", { class: "upvotes" }, `▲ ${q.upvotes}`)
      ),
      h("p", { class: "q-meta muted small" }, `Asked ${formatTime(q.created_at)}`),
      answer
    );
  }

  els.search.addEventListener("input", render);
  els.answeredOnly.addEventListener("change", render);
})();

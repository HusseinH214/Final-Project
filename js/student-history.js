// student-history.html?code=CS267: every question asked in the course this semester,
// with the professor's answers, grouped by the day it was asked. Read-only; hidden questions never appear (the database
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

  let questions = [];

  try {
    const current = await db.findSessionByCode(code);
    // No such class (deleted, or a mistyped link): back to the sign-in page,
    // which shows the message.
    if (!current) {
      location.replace(`index.html?missing=${encodeURIComponent(code)}`);
      return;
    }
    els.title.textContent = `${courseLabel(current)}: past questions`;
    document.title = `${courseLabel(current)}: Past questions`;

    questions = await db.sessionQuestions(current.id);
    render();
  } catch (err) {
    showMessage(els.message, err.message);
  }

  function render() {
    const term = els.search.value.trim().toLowerCase();
    const matches = (q) =>
      (!els.answeredOnly.checked || q.status === "resolved") &&
      (!term || q.text.toLowerCase().includes(term) || (q.answer || "").toLowerCase().includes(term));

    // One group per day a question was asked (local time), newest day first.
    const dayOf = (q) => new Date(q.created_at).toLocaleDateString("en-CA");  // YYYY-MM-DD
    const today = new Date().toLocaleDateString("en-CA");
    const byDay = new Map();
    for (const q of questions.filter(matches)) {
      if (!byDay.has(dayOf(q))) byDay.set(dayOf(q), []);
      byDay.get(dayOf(q)).push(q);
    }
    const groups = [...byDay.entries()]
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([day, items]) => ({ day, items }));

    els.empty.textContent = term || els.answeredOnly.checked ? "No questions match." : "No questions yet.";
    els.empty.hidden = groups.length > 0;

    els.groups.replaceChildren(
      ...groups.map(({ day, items }) => {
        const answered = items.filter((q) => q.status === "resolved").length;
        return h(
          "section",
          { class: "history-group" },
          h("h2", {}, formatDate(day), day === today && h("span", { class: "tag open current-tag" }, "Today")),
          h("p", { class: "muted small" }, `${items.length} question${items.length === 1 ? "" : "s"}, ${answered} answered`),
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

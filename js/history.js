// history.html: every question (open, resolved and hidden), grouped by session or by date.

(async function () {
  const passcode = requireTeacher();
  if (!passcode) return;

  const groupBy = document.getElementById("group-by");
  const showHidden = document.getElementById("show-hidden");
  const groupsEl = document.getElementById("groups");
  const empty = document.getElementById("empty");
  const message = document.getElementById("message");

  // Go back to the session the professor came from, if there was one.
  if (document.referrer && new URL(document.referrer).pathname.endsWith("teacher.html")) {
    document.getElementById("back-link").href = document.referrer;
  }

  let questions = [];

  async function load() {
    try {
      questions = await db.history(passcode);
      render();
    } catch (err) {
      handleTeacherError(err, message);
    }
  }

  function render() {
    const visible = questions.filter((q) => showHidden.checked || !q.hidden);
    empty.hidden = visible.length > 0;

    const bySession = groupBy.value === "session";
    const groups = new Map();
    for (const q of visible) {
      const localDay = new Date(q.created_at).toLocaleDateString("en-CA");  // YYYY-MM-DD, local time
      const key = bySession ? q.session_id : localDay;
      if (!groups.has(key)) {
        groups.set(key, {
          title: bySession ? courseLabel(q) : formatDate(localDay),
          subtitle: bySession ? `Since ${formatDate(q.session_date)}` : "",
          items: [],
        });
      }
      groups.get(key).items.push(q);
    }

    // Newest group first.
    const ordered = [...groups.values()];
    if (!bySession) ordered.sort((a, b) => b.items[0].created_at.localeCompare(a.items[0].created_at));

    groupsEl.replaceChildren(
      ...ordered.map((g) => {
        const resolved = g.items.filter((q) => q.status === "resolved").length;
        return h(
          "section",
          { class: "history-group" },
          h("h2", {}, g.title),
          h("p", { class: "muted small" },
            [g.subtitle, `${g.items.length} questions, ${resolved} resolved`].filter(Boolean).join(" · ")),
          h("ul", { class: "question-list" }, g.items.map((q) => historyItem(q, !bySession)))
        );
      })
    );
  }

  function historyItem(q, showCourse) {
    const tags = [
      h("span", { class: `tag ${q.status}` }, q.status === "resolved" ? "Resolved" : "Open"),
      q.hidden && h("span", { class: "tag hidden-tag" }, "Hidden"),
    ];
    const meta = [
      showCourse ? courseLabel(q) : formatDate(new Date(q.created_at).toLocaleDateString("en-CA")),
      `asked ${formatTime(q.created_at)}`,
      q.resolved_at && `resolved ${formatTime(q.resolved_at)}`,
      `▲ ${q.upvotes}`,
    ].filter(Boolean).join(" · ");

    return h(
      "li",
      { class: `card${q.hidden ? " is-hidden" : ""}` },
      h("p", { class: "q-text" }, q.text),
      h("div", { class: "q-side" }, tags),
      h("p", { class: "q-meta muted small" }, meta),
      q.answer && h("p", { class: "answer" }, h("strong", {}, "Answer: "), q.answer),
      q.hidden &&
        h("button", { type: "button", class: "secondary small-btn", onclick: () => unhide(q) }, "Unhide")
    );
  }

  async function unhide(q) {
    try {
      await db.setHidden(passcode, q.id, false);
      q.hidden = false;
      render();
    } catch (err) {
      handleTeacherError(err, message);
    }
  }

  groupBy.addEventListener("change", render);
  showHidden.addEventListener("change", render);
  load();
})();

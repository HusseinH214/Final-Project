// student.html: the live board, posting questions, upvoting, and "I'm confused".

(async function () {
  const code = (getParam("code") || "").trim().toUpperCase();
  if (!code) {
    location.replace("index.html");
    return;
  }

  const els = {
    course: document.getElementById("course"),
    message: document.getElementById("message"),
    list: document.getElementById("questions"),
    empty: document.getElementById("empty"),
    confusedBtn: document.getElementById("confused-btn"),
    confusedNote: document.getElementById("confused-note"),
    form: document.getElementById("ask-form"),
    input: document.getElementById("ask-input"),
    askBtn: document.getElementById("ask-btn"),
  };

  let session;
  try {
    session = await db.findSessionByCode(code);
  } catch (err) {
    els.course.textContent = "Can't connect";
    showMessage(els.message, err.message);
    return;
  }
  // Board, "I'm confused" and the question bar only appear for a real, open session.
  const setLiveUiVisible = (visible) =>
    document.querySelectorAll(".live-only").forEach((el) => (el.hidden = !visible));

  // No such session (deleted, or a mistyped link): back to the sign-in page,
  // which shows the message. replace() so Back doesn't return here.
  if (!session) {
    location.replace(`index.html?missing=${encodeURIComponent(code)}`);
    return;
  }

  showCourseHeading(els.course, session);
  const historyLink = document.getElementById("history-link");
  historyLink.href = `student-history.html?code=${encodeURIComponent(session.join_code)}`;
  historyLink.hidden = false;
  document.title = `${courseLabel(session)}: Class Q&A`;
  els.input.disabled = els.askBtn.disabled = false;
  setLiveUiVisible(true);

  const studentId = getStudentId();

  // ---- live board: open questions first, answered ones stay below them

  const list = keyedList(
    els.list,
    (q) => {
      const button = h("button", {
        class: "upvote",
        type: "button",
        onclick: () => toggleUpvote(q.id, button),
      });
      return h(
        "li",
        { class: "card" },
        h("p", { class: "q-text" }, q.text),
        h("div", { class: "q-side" }, h("span", { class: "tag resolved" }, "Answered"), button),
        h("p", { class: "answer" })
      );
    },
    (li, q) => {
      const answered = q.status === "resolved";
      const button = li.querySelector(".upvote");
      const voted = getUpvoted().has(q.id);
      li.classList.toggle("is-answered", answered);
      li.querySelector(".tag").hidden = !answered;
      li.querySelector(".answer").hidden = !answered;
      if (answered) fillAnswer(li.querySelector(".answer"), q);

      // Click once to upvote, again to take it back. Answered questions can't be
      // changed any more; the button just shows the count.
      if (button.classList.contains("busy")) return;  // a click is still being saved
      button.textContent = `▲ ${q.upvotes}`;
      button.disabled = answered;
      button.classList.toggle("voted", voted);
      button.setAttribute("aria-pressed", String(voted));
      button.title = answered ? "" : voted ? "Remove your upvote" : "Upvote";
      button.setAttribute(
        "aria-label",
        answered
          ? `${q.upvotes} upvotes`
          : voted
            ? `You upvoted this (${q.upvotes}). Click to remove your upvote`
            : `Upvote (${q.upvotes})`
      );
    }
  );

  async function refresh() {
    try {
      const [questions, stillExists] = await Promise.all([
        db.boardQuestions(session.id),
        db.getConfusedCount(session.id).then((count) => count !== null),
      ]);
      if (!stillExists) return endSession();
      list.render(questions);
      els.empty.hidden = questions.length > 0;
      if (els.message.classList.contains("error")) showMessage(els.message, "");
    } catch (err) {
      showMessage(els.message, `Lost connection: ${err.message}`);
    }
  }

  async function toggleUpvote(questionId, button) {
    const removing = getUpvoted().has(questionId);
    button.disabled = true;
    button.classList.add("busy");
    try {
      const count = removing
        ? await db.removeUpvote(questionId, studentId)
        : await db.upvote(questionId, studentId);
      markUpvoted(questionId, !removing);
      button.textContent = `▲ ${count}`;
    } catch (err) {
      showMessage(els.message, err.message);
    }
    button.classList.remove("busy");
    button.disabled = false;
    refresh();
  }

  // The professor deleted this session while the student was on it.
  function endSession() {
    clearInterval(timer);
    location.replace(`index.html?ended=${encodeURIComponent(session.join_code)}`);
  }

  refresh();
  const timer = setInterval(refresh, CONFIG.POLL_MS);

  // ---- asking

  els.form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = els.input.value.trim();
    if (!text) return;
    els.askBtn.disabled = true;
    try {
      await db.askQuestion(session.id, text);
      els.input.value = "";
      showMessage(els.message, "");
      await refresh();
    } catch (err) {
      showMessage(els.message, err.message);
    } finally {
      els.askBtn.disabled = false;
      els.input.focus();
    }
  });

  // ---- "I'm confused" (one press per student per cooldown period)

  const confusedKey = `qa.confused.${session.id}`;

  function updateConfusedButton() {
    const last = Number(localStorage.getItem(confusedKey) || 0);
    const wait = last + CONFIG.CONFUSED_COOLDOWN_MS - Date.now();
    els.confusedBtn.disabled = wait > 0;
    if (wait > 0) {
      els.confusedNote.textContent = "Your professor has been told. You can press it again in a minute.";
      setTimeout(updateConfusedButton, wait);
    } else {
      els.confusedNote.textContent = "";
    }
  }

  els.confusedBtn.addEventListener("click", async () => {
    els.confusedBtn.disabled = true;
    try {
      await db.pressConfused(session.id, studentId);
      localStorage.setItem(confusedKey, String(Date.now()));
    } catch (err) {
      // The server limits each student to one press a minute. If it says we already
      // pressed (e.g. from another tab), start the cooldown here too.
      if (/already pressed/i.test(err.message)) localStorage.setItem(confusedKey, String(Date.now()));
      showMessage(els.message, err.message);
    }
    updateConfusedButton();
  });

  updateConfusedButton();
})();

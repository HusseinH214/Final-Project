// student.html: the live board, posting questions, upvoting, and "I'm confused".

(async function () {
  const code = (getParam("code") || "").trim().toUpperCase();
  if (!code) {
    location.replace("index.html");
    return;
  }

  const els = {
    course: document.getElementById("course"),
    code: document.getElementById("code"),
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
  if (!session) {
    els.course.textContent = "Class not found";
    els.message.replaceChildren(
      `There is no class with the code ${code}. `,
      h("a", { href: "index.html" }, "Try another code")
    );
    els.message.className = "message error";
    els.message.hidden = false;
    return;
  }

  els.course.textContent = session.course_name;
  els.code.textContent = `Class code ${session.join_code}`;
  const historyLink = document.getElementById("history-link");
  historyLink.href = `student-history.html?code=${encodeURIComponent(session.join_code)}`;
  historyLink.hidden = false;
  document.title = `${session.course_name}: Class Q&A`;
  els.input.disabled = els.askBtn.disabled = false;

  const studentId = getStudentId();

  // ---- live board: open questions first, answered ones stay below them

  const list = keyedList(
    els.list,
    (q) => {
      const button = h("button", {
        class: "upvote",
        type: "button",
        onclick: () => upvote(q.id, button),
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

      // Answered questions can't be upvoted any more; the button just shows the count.
      button.textContent = `▲ ${q.upvotes}`;
      button.disabled = voted || answered;
      button.classList.toggle("voted", voted);
      button.setAttribute(
        "aria-label",
        answered ? `${q.upvotes} upvotes` : voted ? `You upvoted this (${q.upvotes})` : `Upvote (${q.upvotes})`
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

  async function upvote(questionId, button) {
    button.disabled = true;
    try {
      const count = await db.upvote(questionId, studentId);
      markUpvoted(questionId);
      button.textContent = `▲ ${count}`;
      button.classList.add("voted");
    } catch (err) {
      button.disabled = false;
      showMessage(els.message, err.message);
    }
    refresh();
  }

  // The professor deleted this session: stop and say so.
  function endSession() {
    clearInterval(timer);
    list.render([]);
    els.empty.hidden = true;
    els.input.disabled = els.askBtn.disabled = els.confusedBtn.disabled = true;
    els.message.replaceChildren(
      "This class session has ended. ",
      h("a", { href: "index.html" }, "Join another class")
    );
    els.message.className = "message error";
    els.message.hidden = false;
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
      await db.pressConfused(session.id);
      localStorage.setItem(confusedKey, String(Date.now()));
    } catch (err) {
      showMessage(els.message, err.message);
    }
    updateConfusedButton();
  });

  updateConfusedButton();
})();

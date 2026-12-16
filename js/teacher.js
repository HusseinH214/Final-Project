// teacher.html: the professor's view.
//   No ?code= in the URL → open a class by course code, or pick one from the list.
//   teacher.html?code=CS267 → live board, resolve / hide / delete, settings,
//   join QR code, and the confusion indicator.

(async function () {
  const passcode = requireTeacher();
  if (!passcode) return;

  const code = db.normalizeCode(getParam("code"));
  if (code) {
    openBoard(code);
  } else {
    showPicker();
  }

  // ================================================================ session picker

  async function showPicker() {
    const picker = document.getElementById("picker");
    const message = document.getElementById("picker-message");
    const recent = document.getElementById("recent-sessions");
    picker.hidden = false;

    document.getElementById("picker-logout").addEventListener("click", logOut);

    document.getElementById("new-session-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const button = e.target.querySelector("button");
      button.disabled = true;
      try {
        const session = await db.openSession(
          passcode,
          document.getElementById("course-code").value,
          document.getElementById("course-title").value
        );
        location.href = `teacher.html?code=${encodeURIComponent(session.join_code)}&new=1`;
      } catch (err) {
        handleTeacherError(err, message);
        button.disabled = false;
      }
    });

    async function loadRecent() {
      try {
        const sessions = await db.listSessions();
        document.getElementById("no-sessions").hidden = sessions.length > 0;
        recent.replaceChildren(
          ...sessions.map((s) =>
            h(
              "li",
              {},
              h(
                "a",
                { href: `teacher.html?code=${encodeURIComponent(s.join_code)}` },
                h("strong", {}, s.join_code),
                s.course_title && ` · ${s.course_title}`,
                h("span", { class: "muted small" }, ` · since ${formatDate(s.date)}`)
              ),
              h(
                "button",
                {
                  type: "button",
                  class: "secondary danger small-btn",
                  "aria-label": `Delete class ${s.join_code}`,
                  onclick: async () => {
                    if (await deleteSession(s, message)) loadRecent();
                  },
                },
                "Delete"
              )
            )
          )
        );
      } catch (err) {
        handleTeacherError(err, message);
      }
    }

    loadRecent();
  }

  // Asks first, then deletes. Returns true if the session was deleted.
  async function deleteSession(session, messageEl) {
    const ok = confirm(
      `Delete the class ${courseLabel(session)} for good?\n\n` +
        "Its board and every question from the whole semester are deleted too, and will not appear in history. " +
        "Students using its code can't join until you open it again."
    );
    if (!ok) return false;
    try {
      await db.deleteSession(passcode, session.id);
      return true;
    } catch (err) {
      handleTeacherError(err, messageEl);
      return false;
    }
  }

  // ================================================================ board

  async function openBoard(joinCode) {
    const els = {
      view: document.getElementById("board-view"),
      course: document.getElementById("course"),
      message: document.getElementById("message"),
      list: document.getElementById("questions"),
      empty: document.getElementById("empty"),
      settingsBtn: document.getElementById("settings-btn"),
      settingsMenu: document.getElementById("settings-menu"),
      joinPanel: document.getElementById("join-panel"),
      passPanel: document.getElementById("passcode-panel"),
      passForm: document.getElementById("passcode-form"),
      confusion: document.getElementById("confusion"),
      confusionRecent: document.getElementById("confusion-recent"),
      confusionDetail: document.getElementById("confusion-detail"),
    };
    els.view.hidden = false;

    let session;
    try {
      session = await db.findSessionByCode(joinCode);
    } catch (err) {
      return handleTeacherError(err, els.message);
    }
    if (!session) {
      els.course.textContent = "Class not found";
      els.message.replaceChildren(
        `No class has the code ${joinCode}. `,
        h("a", { href: "teacher.html" }, "Pick another class")
      );
      els.message.className = "message error";
      els.message.hidden = false;
      return;
    }

    showCourseHeading(els.course, session);
    document.title = `${courseLabel(session)}: Professor`;

    setUpSettings(els);
    setUpJoinPanel(els, session);

    document.getElementById("delete-session-btn").addEventListener("click", async () => {
      closeMenus();
      if (await deleteSession(session, els.message)) location.href = "teacher.html";
    });
    if (getParam("new")) els.joinPanel.hidden = false;  // just started: show the QR code

    // ---- questions

    const list = keyedList(els.list, createCard, updateCard);

    function createCard(q) {
      const menu = h(
        "div",
        { class: "menu", hidden: true },
        h("button", { type: "button", class: "resolve-btn", onclick: () => startResolve(li) }, "Resolve"),
        h("button", { type: "button", onclick: () => act(() => db.setHidden(passcode, q.id, true)) }, "Hide"),
        h("button", { type: "button", class: "danger", onclick: () => remove(q) }, "Delete")
      );
      const moreBtn = h(
        "button",
        {
          type: "button",
          class: "more",
          "aria-label": "Question actions",
          "aria-haspopup": "true",
          onclick: (e) => {
            e.stopPropagation();
            toggleMenu(menu, moreBtn);
          },
        },
        "⋯"
      );
      const answerInput = h("input", { placeholder: "Answer (optional)", maxLength: 1000, "aria-label": "Answer (optional)" });
      const resolveForm = h(
        "form",
        {
          class: "resolve-form row",
          hidden: true,
          onsubmit: async (e) => {
            e.preventDefault();
            if (await act(() => db.resolveQuestion(passcode, q.id, answerInput.value))) {
              resolveForm.hidden = true;
            }
          },
        },
        answerInput,
        h("button", {}, "Mark resolved"),
        h("button", { type: "button", class: "secondary", onclick: () => (resolveForm.hidden = true) }, "Cancel")
      );

      const li = h(
        "li",
        { class: "card" },
        h("p", { class: "q-text" }, q.text),
        h(
          "div",
          { class: "q-side" },
          h("span", { class: "tag resolved" }, "Answered"),
          h("div", { class: "menu-wrap" }, moreBtn, menu),
          h("span", { class: "upvotes" })
        ),
        h("p", { class: "q-meta muted small" }),
        h("p", { class: "answer" }),
        resolveForm
      );
      return li;
    }

    // Answered questions stay on the board with their answer; "Resolve" becomes "Edit answer".
    function updateCard(li, q) {
      const answered = q.status === "resolved";
      li.classList.toggle("is-answered", answered);
      li.querySelector(".tag").hidden = !answered;
      li.querySelector(".answer").hidden = !answered;
      if (answered) fillAnswer(li.querySelector(".answer"), q);
      li.dataset.answer = q.answer || "";
      li.querySelector(".resolve-btn").textContent = answered ? "Edit answer" : "Resolve";
      li.querySelector(".upvotes").textContent = `▲ ${q.upvotes}`;
      li.querySelector(".q-meta").textContent = answered && q.resolved_at
        ? `Asked ${formatTime(q.created_at)} · answered ${formatTime(q.resolved_at)}`
        : `Asked ${formatTime(q.created_at)}`;
    }

    function startResolve(li) {
      closeMenus();
      const form = li.querySelector(".resolve-form");
      const input = form.querySelector("input");
      const answered = li.classList.contains("is-answered");
      form.querySelector("button").textContent = answered ? "Save answer" : "Mark resolved";
      if (answered) input.value = li.dataset.answer;
      form.hidden = false;
      input.focus();
    }

    function remove(q) {
      closeMenus();
      const ok = confirm(
        `Delete this question for good?\n\n"${q.text}"\n\nIt will not appear in history. Use Hide to keep a record instead.`
      );
      if (ok) act(() => db.deleteQuestion(passcode, q.id));
    }

    // Runs a teacher action, then refreshes. Returns true if it worked.
    async function act(action) {
      closeMenus();
      try {
        await action();
        await refresh(true);
        return true;
      } catch (err) {
        handleTeacherError(err, els.message);
        return false;
      }
    }

    // ---- confusion indicator: presses in the last few minutes

    const samples = [];  // { t, count } readings since this page opened

    function updateConfusion(count) {
      const now = Date.now();
      samples.push({ t: now, count });
      while (samples.length > 1 && samples[1].t <= now - CONFIG.CONFUSION_WINDOW_MS) samples.shift();
      const recent = count - samples[0].count;
      const minutes = Math.round(CONFIG.CONFUSION_WINDOW_MS / 60000);

      els.confusionRecent.textContent = recent;
      els.confusionDetail.textContent = `in the last ${minutes} min · ${count} total`;
      els.confusion.classList.toggle("calm", recent === 0);
      els.confusion.classList.toggle("some", recent > 0 && recent < 3);
      els.confusion.classList.toggle("high", recent >= 3);
    }

    // ---- refresh loop

    async function refresh(force = false) {
      // Don't move cards around while the professor is typing an answer or using a menu.
      if (!force && els.list.querySelector(".resolve-form:not([hidden]), .menu:not([hidden])")) return;
      try {
        const [questions, confused] = await Promise.all([
          db.boardQuestions(session.id),
          db.getConfusedCount(session.id),
        ]);
        if (confused === null) {
          // Deleted, e.g. from another tab.
          clearInterval(timer);
          els.message.replaceChildren("This class was deleted. ", h("a", { href: "teacher.html" }, "Pick another class"));
          els.message.className = "message error";
          els.message.hidden = false;
          list.render([]);
          return;
        }
        list.render(questions);
        els.empty.hidden = questions.length > 0;
        updateConfusion(confused);
      } catch (err) {
        handleTeacherError(err, els.message);
      }
    }

    refresh(true);
    const timer = setInterval(refresh, CONFIG.POLL_MS);
  }

  // ================================================================ menus and panels

  function toggleMenu(menu, button) {
    const opening = menu.hidden;
    closeMenus();
    menu.hidden = !opening;
    button.setAttribute("aria-expanded", String(opening));
  }

  function closeMenus() {
    document.querySelectorAll(".menu").forEach((m) => (m.hidden = true));
    document.querySelectorAll("[aria-expanded]").forEach((b) => b.setAttribute("aria-expanded", "false"));
  }

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".menu-wrap")) closeMenus();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeMenus();
  });

  function setUpSettings(els) {
    els.settingsBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleMenu(els.settingsMenu, els.settingsBtn);
    });

    document.getElementById("show-join-btn").addEventListener("click", () => {
      closeMenus();
      els.joinPanel.hidden = false;
    });

    document.getElementById("logout-btn").addEventListener("click", logOut);

    document.getElementById("change-pass-btn").addEventListener("click", () => {
      closeMenus();
      els.passPanel.hidden = false;
      document.getElementById("old-pass").focus();
    });
    document.getElementById("cancel-pass-btn").addEventListener("click", () => {
      els.passForm.reset();
      els.passPanel.hidden = true;
    });

    els.passForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const oldPass = document.getElementById("old-pass").value;
      const newPass = document.getElementById("new-pass").value;
      if (newPass !== document.getElementById("confirm-pass").value) {
        showMessage(els.message, "The two new passcodes don't match.");
        return;
      }
      try {
        await db.changePasscode(oldPass, newPass);
        setPasscode(newPass);
        els.passForm.reset();
        els.passPanel.hidden = true;
        showMessage(els.message, "Passcode changed.", "success");
      } catch (err) {
        // A wrong *current* passcode here shouldn't log the teacher out.
        showMessage(els.message, /wrong passcode/i.test(err.message) ? "Current passcode is not right." : err.message);
      }
    });
  }

  function setUpJoinPanel(els, session) {
    const url = new URL(`index.html?code=${encodeURIComponent(session.join_code)}`, location.href).href;
    const link = document.getElementById("join-link");
    link.href = url;
    link.textContent = url;

    const qrBox = document.getElementById("qr");
    if (window.qrcode) {
      const qr = qrcode(0, "M");
      qr.addData(url);
      qr.make();
      qrBox.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
    } else {
      qrBox.textContent = "QR code could not load. Share the link instead.";
    }

    document.getElementById("hide-join-btn").addEventListener("click", () => (els.joinPanel.hidden = true));
  }

  function logOut() {
    clearPasscode();
    location.href = "index.html";
  }
})();

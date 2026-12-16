// index.html: pick Student or Teacher.
// The QR code / class link opens this page as index.html?code=CS101-A7.

(function () {
  // Codes ignore case, spaces and dashes: "cs-267" is the same class as "CS267".
  let codeFromLink = db.normalizeCode(getParam("code"));
  const codeRow = document.getElementById("code-row");
  const codeInput = document.getElementById("join-code");
  const joining = document.getElementById("joining");
  const studentBtn = document.getElementById("student-btn");
  const message = document.getElementById("message");

  if (codeFromLink) {
    joining.textContent = `Joining class ${codeFromLink}`;
    joining.hidden = false;
  } else {
    codeRow.hidden = false;
  }

  // Sent back here from the student page because the session is gone.
  const missingCode = getParam("missing");
  const endedCode = getParam("ended");
  if (endedCode) {
    showMessage(message, `The class ${endedCode} has ended. Enter another code to join a different class.`);
  } else if (missingCode) {
    showMessage(message, `There is no class with the code ${missingCode}. It may have ended. Check the code with your professor.`);
  }

  // The link's code didn't work: let the student type a different one.
  function switchToTypedCode() {
    codeFromLink = "";
    joining.hidden = true;
    codeRow.hidden = false;
    codeInput.focus();
  }

  async function joinAsStudent() {
    const code = codeFromLink || db.normalizeCode(codeInput.value);
    if (!code) {
      showMessage(message, "Enter the class code, or scan the QR code your professor shows.");
      codeInput.focus();
      return;
    }

    // Check the session still exists before leaving this page.
    // (A session can be deleted while a student is sitting on this page.)
    studentBtn.disabled = true;
    try {
      const session = await db.findSessionByCode(code);
      if (!session) {
        showMessage(message, `There is no class with the code ${code}. It may have ended. Check the code with your professor.`);
        switchToTypedCode();
        return;
      }
      location.href = `student.html?code=${encodeURIComponent(session.join_code)}`;
    } catch (err) {
      showMessage(message, `Can't connect right now: ${err.message}`);
    } finally {
      studentBtn.disabled = false;
    }
  }

  studentBtn.addEventListener("click", joinAsStudent);
  codeInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") joinAsStudent();
  });
  codeInput.addEventListener("input", () => showMessage(message, ""));
  document.getElementById("teacher-btn").addEventListener("click", () => {
    location.href = "teacher-login.html";
  });
})();

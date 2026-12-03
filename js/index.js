// index.html: pick Student or Teacher.
// The QR code / class link opens this page as index.html?code=CS101-A7.

(function () {
  const codeFromLink = (getParam("code") || "").trim().toUpperCase();
  const codeRow = document.getElementById("code-row");
  const codeInput = document.getElementById("join-code");
  const message = document.getElementById("message");

  if (codeFromLink) {
    const joining = document.getElementById("joining");
    joining.textContent = `Joining class ${codeFromLink}`;
    joining.hidden = false;
  } else {
    codeRow.hidden = false;
  }

  function joinAsStudent() {
    const code = codeFromLink || codeInput.value.trim().toUpperCase();
    if (!code) {
      showMessage(message, "Enter the class code, or scan the QR code your professor shows.");
      codeInput.focus();
      return;
    }
    location.href = `student.html?code=${encodeURIComponent(code)}`;
  }

  document.getElementById("student-btn").addEventListener("click", joinAsStudent);
  codeInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") joinAsStudent();
  });
  document.getElementById("teacher-btn").addEventListener("click", () => {
    location.href = "teacher-login.html";
  });
})();

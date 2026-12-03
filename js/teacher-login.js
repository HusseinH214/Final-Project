// teacher-login.html: check the passcode, then open the professor view.

(function () {
  const form = document.getElementById("login-form");
  const input = document.getElementById("passcode");
  const button = document.getElementById("login-btn");
  const message = document.getElementById("message");

  if (getPasscode()) {
    location.replace("teacher.html");
    return;
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    button.disabled = true;
    try {
      if (await db.checkPasscode(input.value)) {
        setPasscode(input.value);
        location.href = "teacher.html";
        return;
      }
      showMessage(message, "That passcode is not right.");
      input.select();
    } catch (err) {
      showMessage(message, err.message);
    }
    button.disabled = false;
  });
})();

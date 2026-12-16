// Gives each student a random anonymous ID, kept in this browser so it stays the
// same across visits. It is only used so a student can't upvote a question twice
// (and can take back their own upvote).

const STUDENT_ID_KEY = "qa.studentId";
const UPVOTED_KEY = "qa.upvoted";

function getStudentId() {
  let id = localStorage.getItem(STUDENT_ID_KEY);
  if (!id) {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    id = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(STUDENT_ID_KEY, id);
  }
  return id;
}

// Question IDs this student has upvoted, so the page can show the button as used.
function getUpvoted() {
  try {
    return new Set(JSON.parse(localStorage.getItem(UPVOTED_KEY) || "[]"));
  } catch {
    return new Set();
  }
}

function markUpvoted(questionId, voted = true) {
  const upvoted = getUpvoted();
  if (voted) upvoted.add(questionId);
  else upvoted.delete(questionId);
  localStorage.setItem(UPVOTED_KEY, JSON.stringify([...upvoted]));
}

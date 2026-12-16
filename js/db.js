// Every database call the site makes, in one place.
// Pages load supabase-js, then config.js, then this file.

const db = (() => {
  if (!window.supabase) {
    throw new Error("supabase-js did not load. Check your internet connection.");
  }
  const client = window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY);

  async function run(request) {
    const { data, error } = await request;
    if (error) throw new Error(error.message);
    return data;
  }

  const rpc = (name, args) => run(client.rpc(name, args));

  // Course codes ignore case, spaces and punctuation: "CS-267", "cs267" and "cs 267"
  // are all "CS267". The database stores codes in this form (see db/schema.sql).
  const normalizeCode = (code) => String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");

  return {
    normalizeCode,

    // ---- sessions (one per course code)
    async findSessionByCode(code) {
      const joinCode = normalizeCode(code);
      if (!joinCode) return null;
      const rows = await run(client.from("sessions").select("*").eq("join_code", joinCode).limit(1));
      return rows[0] || null;
    },

    // Returns null if the session has been deleted.
    getConfusedCount: async (sessionId) => {
      const row = await run(
        client.from("sessions").select("confused_count").eq("id", sessionId).maybeSingle()
      );
      return row ? row.confused_count : null;
    },

    listSessions: () =>
      run(client.from("sessions").select("*").order("date", { ascending: false }).limit(20)),

    // ---- questions on the live board: questions in the session that aren't hidden.
    // Open ones come first (most upvoted, then oldest). Answered ones stay on the board
    // below them (most recently answered first) for the rest of the day; since a course
    // keeps one board all semester, older answered questions are in Past questions.
    async boardQuestions(sessionId) {
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);
      const rows = await run(
        client
          .from("questions")
          .select("id, text, created_at, upvotes, status, answer, resolved_at")
          .eq("session_id", sessionId)
          .eq("hidden", false)
          .or(`status.eq.open,resolved_at.gte."${startOfToday.toISOString()}"`)
      );
      const open = rows
        .filter((q) => q.status === "open")
        .sort((a, b) => b.upvotes - a.upvotes || a.created_at.localeCompare(b.created_at));
      const answered = rows
        .filter((q) => q.status === "resolved")
        .sort((a, b) => (b.resolved_at || "").localeCompare(a.resolved_at || ""));
      return [...open, ...answered];
    },

    // ---- student history: every question in the course that isn't hidden, oldest first.
    sessionQuestions: (sessionId) =>
      run(
        client
          .from("questions")
          .select("id, session_id, text, created_at, upvotes, status, answer, resolved_at")
          .eq("session_id", sessionId)
          .eq("hidden", false)
          .order("created_at", { ascending: true })
      ),

    // ---- student actions
    askQuestion: (sessionId, text) => rpc("ask_question", { p_session_id: sessionId, p_text: text }),
    upvote: (questionId, studentId) =>
      rpc("upvote_question", { p_question_id: questionId, p_student_id: studentId }),
    removeUpvote: (questionId, studentId) =>
      rpc("remove_upvote", { p_question_id: questionId, p_student_id: studentId }),
    pressConfused: (sessionId, studentId) =>
      rpc("press_confused", { p_session_id: sessionId, p_student_id: studentId }),

    // Confusion indicator: { recent, total } presses, or null if the session was deleted.
    async confusionStats(sessionId) {
      const rows = await rpc("confusion_stats", {
        p_session_id: sessionId,
        p_window_minutes: Math.round(CONFIG.CONFUSION_WINDOW_MS / 60000),
      });
      return rows[0] || null;
    },

    // ---- teacher actions (each one is checked against the passcode on the server)
    checkPasscode: (passcode) => rpc("check_passcode", { p_passcode: passcode }),
    // Opens the board for a course code, creating it the first time.
    openSession: (passcode, courseCode, courseTitle) =>
      rpc("open_session", { p_passcode: passcode, p_course_code: courseCode, p_course_title: courseTitle || null }),
    resolveQuestion: (passcode, questionId, answer) =>
      rpc("resolve_question", { p_passcode: passcode, p_question_id: questionId, p_answer: answer || null }),
    setHidden: (passcode, questionId, hidden) =>
      rpc("set_question_hidden", { p_passcode: passcode, p_question_id: questionId, p_hidden: hidden }),
    deleteQuestion: (passcode, questionId) =>
      rpc("delete_question", { p_passcode: passcode, p_question_id: questionId }),
    deleteSession: (passcode, sessionId) =>
      rpc("delete_session", { p_passcode: passcode, p_session_id: sessionId }),
    changePasscode: (oldPasscode, newPasscode) =>
      rpc("change_passcode", { p_old_passcode: oldPasscode, p_new_passcode: newPasscode }),
    history: (passcode) => rpc("teacher_history", { p_passcode: passcode }),
  };
})();

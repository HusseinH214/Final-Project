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

  return {
    // ---- sessions
    async findSessionByCode(code) {
      const rows = await run(
        client.from("sessions").select("*").eq("join_code", code.trim().toUpperCase()).limit(1)
      );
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

    // ---- questions on the live board: every question in the session that isn't hidden.
    // Open ones come first (most upvoted, then oldest); answered ones stay on the board
    // below them (most recently answered first) for the rest of the session.
    async boardQuestions(sessionId) {
      const rows = await run(
        client
          .from("questions")
          .select("id, text, created_at, upvotes, status, answer, resolved_at")
          .eq("session_id", sessionId)
          .eq("hidden", false)
      );
      const open = rows
        .filter((q) => q.status === "open")
        .sort((a, b) => b.upvotes - a.upvotes || a.created_at.localeCompare(b.created_at));
      const answered = rows
        .filter((q) => q.status === "resolved")
        .sort((a, b) => (b.resolved_at || "").localeCompare(a.resolved_at || ""));
      return [...open, ...answered];
    },

    // ---- student history: every session of the same course, newest first.
    // Join codes start with the course name's letters (CS101-A7), so match on that
    // prefix, then keep only sessions whose course name is the same once spacing
    // and punctuation are ignored ("CS 101" and "cs101" count as one course).
    async courseSessions(session) {
      const prefix = session.join_code.slice(0, session.join_code.lastIndexOf("-"));
      const rows = await run(
        client
          .from("sessions")
          .select("*")
          .like("join_code", `${prefix}-%`)
          .order("date", { ascending: false })
      );
      const key = (name) => name.toUpperCase().replace(/[^A-Z0-9]/g, "");
      return rows.filter((s) => key(s.course_name) === key(session.course_name));
    },

    // Questions in these sessions that aren't hidden, oldest first.
    questionsForSessions: (sessionIds) =>
      run(
        client
          .from("questions")
          .select("id, session_id, text, created_at, upvotes, status, answer, resolved_at")
          .in("session_id", sessionIds)
          .eq("hidden", false)
          .order("created_at", { ascending: true })
      ),

    // ---- student actions
    askQuestion: (sessionId, text) => rpc("ask_question", { p_session_id: sessionId, p_text: text }),
    upvote: (questionId, studentId) =>
      rpc("upvote_question", { p_question_id: questionId, p_student_id: studentId }),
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
    createSession: (passcode, courseName) =>
      rpc("create_session", { p_passcode: passcode, p_course_name: courseName }),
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

// Settings for the whole site.
// Fill in the two Supabase values from your project: Project Settings → API.
// The anon key is meant to be public: the rules in db/schema.sql protect the data.
// Never put the service_role key here.
const CONFIG = {
  SUPABASE_URL: "https://eoattihjjftfydlampun.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_K95XXF0KvRqc6ie0mED3iA_xK0TJ07E",

  // How often pages check for new questions, in milliseconds.
  POLL_MS: 3000,

  // How long a student waits before pressing "I'm confused" again.
  // The database also enforces 1 minute (press_confused in db/schema.sql); keep them equal.
  CONFUSED_COOLDOWN_MS: 60 * 1000,

  // The teacher's confusion indicator counts presses within this window.
  CONFUSION_WINDOW_MS: 5 * 60 * 1000,
};

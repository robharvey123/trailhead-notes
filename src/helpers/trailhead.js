// Trailhead Notes: main-process configuration.
//
// One flag turns this fork into a single-user, local-first build. When it is
// on, the app makes no calls to OpenWhispr Cloud, the upstream auth server or
// the upstream update feed. Set TRAILHEAD_LOCAL_ONLY=0 to get stock behaviour.
//
// The renderer twin of this file is src/config/trailhead.ts.

// Off under `node --test` (NODE_TEST_CONTEXT), so upstream's tests keep
// describing upstream behaviour. Trailhead's own tests call its helpers directly.
const LOCAL_ONLY = process.env.TRAILHEAD_LOCAL_ONLY !== "0" && !process.env.NODE_TEST_CONTEXT;

const APP_NAME = "Trailhead Notes";
const APP_ID = "uk.trailheadholdings.notes";
// Folder name under ~/Library/Application Support. Dev runs get a "-dev" suffix.
const USER_DATA_DIR = "Trailhead Notes";
// macOS keychain service that holds the master key for encrypted API keys.
const KEYCHAIN_SERVICE = "Trailhead Notes";

module.exports = {
  LOCAL_ONLY,
  APP_NAME,
  APP_ID,
  USER_DATA_DIR,
  KEYCHAIN_SERVICE,
};

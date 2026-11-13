# Trailhead Notes: calendar setup

Trailhead Notes can read your calendar so that a new note picks up the meeting title and attendees, and so the app can offer to start recording when a meeting begins.

## Recommended: Apple Calendar (no setup outside your Mac)

This path is fully local. The app reads events through macOS (EventKit) and nothing is sent anywhere.

1. If your Google calendar is not already in the macOS Calendar app, add it: System Settings, Internet Accounts, Add Account, Google, and tick Calendars.
2. In Trailhead Notes open Integrations, then Calendars, and connect Apple Calendar.
3. Allow the macOS Calendar permission prompt.
4. Choose which calendars to include.

Meeting detection (the "start recording?" prompt) also works without any calendar. It watches for a meeting app using the microphone.

## Optional: direct Google Calendar sync

Direct sync is switched off in practice because it needs a Google OAuth client, and upstream's client is only injected in their own release builds. Trailhead Notes never uses it. To enable direct sync you would create your own.

### What to create in Google Cloud

1. Go to the Google Cloud console and create a project (any name, for example "Trailhead Notes").
2. APIs and Services, Library: enable the **Google Calendar API**.
3. APIs and Services, OAuth consent screen:
   - User type: External.
   - Add yourself as a test user. Leave the app in Testing; it does not need publishing for personal use.
   - Scope: `https://www.googleapis.com/auth/calendar.readonly` (confirm against `src/helpers/googleCalendarOAuth.js` before saving).
4. APIs and Services, Credentials, Create credentials, OAuth client ID:
   - Application type: **Desktop app**.
   - Copy the client ID and client secret.

### What to set on your Mac

Add these two lines to the app's own `.env` file, not the repo:

```
~/Library/Application Support/Trailhead Notes/.env
```

```
GOOGLE_CALENDAR_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CALENDAR_CLIENT_SECRET=your-client-secret
```

Restart the app, then connect Google Calendar under Integrations, Calendars.

### One code change is still needed first

After Google returns to the app, upstream finishes the flow by redirecting your browser to a page on `openwhispr.com` (`src/helpers/oauthLoopbackFlow.js`, `DEFAULT_DESKTOP_CALLBACK_URL`). No token is sent there, but it is a call to an upstream host, which the brief rules out. Before enabling direct Google sync, that redirect should be replaced with a local "you can close this tab" page. This has not been done, because the Apple Calendar route covers the same need with no external dependency.

Calendar tokens for the direct route are stored in the app's SQLite database unencrypted. The Apple Calendar route stores no tokens.

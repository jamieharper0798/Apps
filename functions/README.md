# addFollowUpTask

A tiny Cloud Function that adds a "Follow up to &lt;meeting&gt;" task (with Granola's next
steps as the notes) straight into a signed-in user's Firestore task list — the same
`todoApps/{uid}` document the app itself reads and writes.

It is the only way in: nothing else in this repo has admin access to Firestore, and the
function itself never leaves the Firebase project (Cloud Functions get Firestore/Auth admin
access automatically from the runtime — no key to manage for that part).

## One-time deploy

1. Install the Firebase CLI if you don't have it: `npm install -g firebase-tools`
2. `firebase login` (opens a browser once).
3. `cd functions && npm install`
4. Pick a random secret the function will require as its API key, e.g.:
   ```
   openssl rand -hex 32
   ```
   Copy that value — you'll paste it in twice (next step, and later into Claude's secure
   credential form). It is never typed into a chat with Claude.
5. From the repo root: `firebase functions:secrets:set ADD_TASK_API_KEY` and paste that value
   when prompted.
6. From the repo root: `firebase deploy --only functions`
7. Copy the URL the CLI prints for `addFollowUpTask` (something like
   `https://addfollowuptask-<hash>-uc.a.run.app`) and give it to Claude.

## Calling it

```
POST <the deployed URL>
Header: x-api-key: <the same value from step 4>
Body (JSON):
{
  "email": "you@example.com",
  "meetingId": "<Granola meeting id — used to avoid double-adding the same meeting>",
  "meetingTitle": "Acme kickoff",
  "nextSteps": "...",
  "dueDate": "2026-12-05"   // optional, ISO date; omit for "today", or send null for no date
  "priority": "medium",      // optional: low | medium | high
  "list": "personal"         // optional: personal | work
}
```

Re-sending the same `meetingId` for the same account is a safe no-op (`{"status":"duplicate"}`)
— it's tracked in a separate `processedGranolaMeetings/{uid}` document, so it never touches the
app's own task list twice for the same meeting.

# addFollowUpTask

A tiny Cloud Function that adds a "Follow up to &lt;meeting&gt;" task (with Granola's next
steps as the notes) straight into a signed-in user's Firestore task list — the same
`todoApps/{uid}` document the app itself reads and writes.

It is the only way in: nothing else in this repo has admin access to Firestore, and the
function itself never leaves the Firebase project (Cloud Functions get Firestore/Auth admin
access automatically from the runtime — no key to manage for that part).

## One-time deploy

This all happens on your own computer, in a terminal (not inside Claude) — a Cloud Function
deploy needs to open a real browser to sign you in, which an AI sandbox can't do for you.

### 0. Get the code onto your computer

If you've never cloned this repo locally, open Terminal (Mac) or PowerShell (Windows) and run:

```
git clone https://github.com/jamieharper0798/Apps.git
cd Apps
git checkout claude/dopamine-todo-app-4l3sr3
```

If you already have it cloned somewhere, just `cd` into that folder and run
`git pull origin claude/dopamine-todo-app-4l3sr3` to get this function's code.

Check you're in the right place — this should list a `functions` folder and a `dopamine-todo`
folder:

```
ls
```

### 1. Check you have Node.js

```
node --version
```

If that prints a version (v18 or higher is fine) skip to step 2. If it says "command not
found", install Node from https://nodejs.org (the "LTS" button) — just click through the
installer with defaults — then open a **new** terminal window and re-run `node --version` to
confirm it worked.

### 2. Install the Firebase CLI

```
npm install -g firebase-tools
```

This may take a minute. If it fails with a permissions error on Mac, try again with
`sudo npm install -g firebase-tools` and enter your Mac password when asked.

### 3. Sign in to Firebase

```
firebase login
```

This opens a browser tab. Sign in with **whichever Google account owns the `jh-to-do-tracker`
Firebase project** — if you're not sure, it's whatever account you used when you first set this
app up in the Firebase console. Approve the permissions prompt, then you can close the tab;
the terminal will say "Success! Logged in as ...".

### 4. Install the function's own dependencies

```
cd functions
npm install
```

(Still in the `functions` folder — you'll stay there through step 5.)

### 5. Pick a secret key

The deployed function will only accept requests that include this exact value, so it's what
stops anyone else on the internet from calling it. Generate a random one:

```
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

That prints a long string of letters and numbers, e.g. `a93f...e21c`. **Copy it somewhere you
can get back to** (a notes app, a password manager) — you'll use it twice: right now in step 6,
and later when Claude asks you to enter it into its secure credential form. You never type it
into a chat message with Claude.

### 6. Store that key as a Firebase secret

Go back to the repo root first:

```
cd ..
firebase functions:secrets:set ADD_TASK_API_KEY
```

It will ask which project — it should default to `jh-to-do-tracker` (that's set in
`.firebaserc`); if it asks you to pick from a list, choose `jh-to-do-tracker`. Then it prompts
`Enter a value for ADD_TASK_API_KEY` — paste the value from step 5 and press Enter. It will say
something like "Created a new secret version".

### 7. Deploy

Still from the repo root:

```
firebase deploy --only functions
```

The first time you deploy to a project, Firebase may print a message that some APIs need to be
enabled (Cloud Functions, Cloud Build, Artifact Registry, Secret Manager, Eventarc) and/or that
**this requires the Blaze (pay-as-you-go) billing plan** — Spark (the free plan) can't run
Cloud Functions. If you see that:
- For the billing prompt: it will give you a link to the Firebase console to upgrade to Blaze.
  Upgrading doesn't mean you'll be charged anything meaningful — this one small function, called
  occasionally, comfortably sits inside Google's free monthly allowance; you're just required to
  have a card on file.
- For the "enable this API" messages: it usually gives you a link, or just re-run
  `firebase deploy --only functions` a minute after enabling — sometimes it enables them for you
  automatically and just needs a retry.

This step takes a minute or two. When it finishes, look for a line like:

```
✔  functions[addFollowUpTask(us-central1)] Successful create operation.
Function URL (addFollowUpTask(us-central1)): https://addfollowuptask-xxxxxxxxxx-uc.a.run.app
```

### 8. Send me that URL

Copy the `Function URL` line's address and paste it to me in chat — the URL itself isn't
secret, only the key from step 5 is. Once you give me the URL, I'll ask you (through a secure
form, not chat) to enter that same key value so I can start calling the function.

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

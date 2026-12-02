# Setting up automatic Granola follow-up tasks

This turns on a small helper that can add a "Follow up to [meeting]" task to your to-do list
even when the app isn't open on your phone or computer — so it can run automatically from a
schedule. You only have to do this once.

Everything below happens in a **terminal** — a plain text window where you type commands
instead of clicking things.
- **Mac:** press `Cmd + Space`, type `Terminal`, press Enter.
- **Windows:** press the Windows key, type `PowerShell`, press Enter.

Type (or paste) each line below, press Enter, and wait for it to finish before moving to the
next one. Nothing here can break your to-do list — if something goes wrong, nothing happens to
your real tasks.

---

### Step 1 — Download the project

```
git clone https://github.com/jamieharper0798/Apps.git
cd Apps
git checkout claude/dopamine-todo-app-4l3sr3
```

This copies the project onto your computer. (If you've already done this before, just open a
terminal in that same folder and run `git pull origin claude/dopamine-todo-app-4l3sr3` instead.)

### Step 2 — Check a tool called Node is installed

```
node --version
```

- See a version number like `v20.11.0`? Good — skip to Step 3.
- See "command not found"? Go to **nodejs.org**, click the big green install button, install
  it like any normal app, then close your terminal, open a new one, and try again.

### Step 3 — Install Firebase's tool

Firebase is the service that already stores your to-do list in the cloud. This installs the
tool that lets you manage it from the terminal:

```
npm install -g firebase-tools
```

(Mac, and it complains about permissions? Run `sudo npm install -g firebase-tools` instead,
and type your Mac password when it asks — it won't show as you type, that's normal.)

### Step 4 — Sign in

```
firebase login
```

A browser tab pops open. Sign in with the Google account you used when you first set this app
up. Click Allow, then close that tab and come back to the terminal.

### Step 5 — Get the helper's own pieces ready

```
cd functions
npm install
```

### Step 6 — Create a secret password

This is a password only you and Claude will know, so nothing else on the internet can trigger
this. Type:

```
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

It prints a long jumble of letters and numbers. **Copy that whole jumble somewhere safe**
(a notes app is fine) — you'll need it twice: once right now, once later when Claude asks for
it in a secure little form (never here in chat).

### Step 7 — Save that password

```
cd ..
firebase functions:secrets:set ADD_TASK_API_KEY
```

When it asks you to paste a value, paste the jumble from Step 6 and press Enter.

### Step 8 — Turn the helper on

```
firebase deploy --only functions
```

This takes a minute or two.

> **If it asks you to turn on billing ("Blaze plan"):** this sounds scarier than it is. It just
> means adding a card on file — something used this lightly stays well within Google's free
> monthly allowance, so it should cost close to nothing. Click the link it gives you, finish
> that, then run the same command again.

When it finishes, look for a line like this:

```
Function URL (addFollowUpTask(us-central1)): https://addfollowuptask-xxxxxxxxxx-uc.a.run.app
```

### Step 9 — Send me that web address

Copy that whole `https://...` address and paste it to me in chat. That part is **not** secret,
so it's fine to share here. Then tell me you're ready — I'll open a secure form for you to type
in the jumble from Step 6 (not here in chat), and from there I'll set everything else up.

---

## Technical reference (not needed to set this up — for later)

Once deployed and wired up, this is what gets sent to the function behind the scenes:

```
POST <the deployed URL>
Header: x-api-key: <the secret from Step 6>
Body (JSON):
{
  "email": "you@example.com",
  "meetingId": "<Granola meeting id — used to avoid double-adding the same meeting>",
  "meetingTitle": "Acme kickoff",
  "nextSteps": "...",
  "dueDate": "2026-12-05",   // optional, ISO date; omit for "today", or send null for no date
  "priority": "medium",       // optional: low | medium | high
  "list": "personal"          // optional: personal | work
}
```

Re-sending the same `meetingId` for the same account is a safe no-op
(`{"status":"duplicate"}`) — tracked in a separate `processedGranolaMeetings/{uid}` document, so
the same meeting is never added twice.

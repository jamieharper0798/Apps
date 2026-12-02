const { onRequest } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
const { logger } = require('firebase-functions');
const admin = require('firebase-admin');
const { randomUUID } = require('crypto');

admin.initializeApp();
const db = admin.firestore();

const ADD_TASK_API_KEY = defineSecret('ADD_TASK_API_KEY');

const PRIORITIES = new Set(['low', 'medium', 'high']);
const LISTS = new Set(['personal', 'work']);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function todayUtc() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * POST { email, meetingId, meetingTitle, nextSteps, dueDate?, priority?, list? }
 * Header: x-api-key: <ADD_TASK_API_KEY>
 *
 * Adds "Follow up to <meetingTitle>" to the caller's tasks (notes = nextSteps), looked up by
 * email via Firebase Auth. Idempotent per (uid, meetingId): a repeat call for a meeting already
 * recorded in processedGranolaMeetings/{uid} is a no-op that reports back as a duplicate, so a
 * polling cron can safely re-send the same meeting across overlapping check windows.
 */
exports.addFollowUpTask = onRequest({ secrets: [ADD_TASK_API_KEY], cors: false }, async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Use POST' });
    return;
  }

  const providedKey = req.get('x-api-key');
  if (!providedKey || providedKey !== ADD_TASK_API_KEY.value()) {
    res.status(401).json({ error: 'Invalid or missing x-api-key' });
    return;
  }

  const { email, meetingId, meetingTitle, nextSteps, dueDate, priority, list } = req.body ?? {};

  if (typeof email !== 'string' || !email.trim()) {
    res.status(400).json({ error: 'email is required' });
    return;
  }
  if (typeof meetingId !== 'string' || !meetingId.trim()) {
    res.status(400).json({ error: 'meetingId is required' });
    return;
  }
  if (typeof meetingTitle !== 'string' || !meetingTitle.trim()) {
    res.status(400).json({ error: 'meetingTitle is required' });
    return;
  }
  if (typeof nextSteps !== 'string' || !nextSteps.trim()) {
    res.status(400).json({ error: 'nextSteps is required' });
    return;
  }
  if (dueDate !== undefined && dueDate !== null && !DATE_RE.test(dueDate)) {
    res.status(400).json({ error: 'dueDate must be an ISO "YYYY-MM-DD" string or null' });
    return;
  }
  if (priority !== undefined && !PRIORITIES.has(priority)) {
    res.status(400).json({ error: 'priority must be low, medium or high' });
    return;
  }
  if (list !== undefined && !LISTS.has(list)) {
    res.status(400).json({ error: 'list must be personal or work' });
    return;
  }

  let uid;
  try {
    uid = (await admin.auth().getUserByEmail(email.trim())).uid;
  } catch (err) {
    logger.warn('No Firebase user for email', { email, err: String(err) });
    res.status(404).json({ error: 'No account found for that email' });
    return;
  }

  const processedRef = db.collection('processedGranolaMeetings').doc(uid);
  const appStateRef = db.collection('todoApps').doc(uid);

  try {
    const result = await db.runTransaction(async (tx) => {
      const processedSnap = await tx.get(processedRef);
      const processedIds = new Set(processedSnap.exists ? processedSnap.data().ids ?? [] : []);
      if (processedIds.has(meetingId)) {
        return { status: 'duplicate' };
      }

      const task = {
        id: randomUUID(),
        text: `Follow up to ${meetingTitle.trim()}`,
        done: false,
        priority: priority ?? 'medium',
        owner: '',
        list: list ?? 'personal',
        dueDate: dueDate === undefined ? todayUtc() : dueDate,
        notes: nextSteps.trim().slice(0, 4000),
        repeat: 'none',
        createdAt: Date.now(),
        completedAt: null,
      };

      const appStateSnap = await tx.get(appStateRef);
      if (appStateSnap.exists) {
        tx.update(appStateRef, { tasks: admin.firestore.FieldValue.arrayUnion(task) });
      } else {
        tx.set(appStateRef, {
          tasks: [task],
          dopamine: { xp: 0, level: 1, streak: 0, lastCompletedDay: null, totalCompleted: 0, completedToday: 0 },
        });
      }

      tx.set(processedRef, { ids: admin.firestore.FieldValue.arrayUnion(meetingId) }, { merge: true });

      return { status: 'created', taskId: task.id };
    });

    res.status(200).json(result);
  } catch (err) {
    logger.error('addFollowUpTask failed', err);
    res.status(500).json({ error: 'Internal error' });
  }
});

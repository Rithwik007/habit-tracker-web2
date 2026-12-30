# Habit Mastery

A habit tracker with flexible schedules, honest streaks and check-ins that work offline.

React 19 + Vite on the front, Express 5 + MongoDB behind it, Firebase for sign-in.

## What it does

- **Schedules:** every day, certain weekdays, a number of times a week, or every few days
- **Amounts:** track 2,000 ml or 10 pages, not only yes or no
- **Skip:** a planned day off that neither adds to a streak nor breaks it
- **Streak freezes:** every 7 days in a row earns one (two at most), and it covers a missed day by itself
- **Rewards:** milestones, a perfect-day celebration and a week that fills up, each earned once by real progress
- **Forgot yesterday?** One tap logs what you did but did not tick
- **Offline:** check-ins are saved on the device first and sent when there is a connection
- **Insights:** finds bad weekdays and habits that slip together, and stays quiet when the evidence is weak
- **Reminders:** push notifications in your own timezone, only while a habit is still open
- **Profiles:** separate sets of habits for phases such as holidays or exams, with optional dates
- **AI coach (optional):** bring your own key from Anthropic, OpenAI, Google Gemini or OpenRouter. It plans habits, trims a long list, makes failing habits easier, reviews your week, and logs or changes things when you ask
- **Fresh start:** after a week away, keep a few habits and pause the rest
- **Pause, reorder, undo and daily notes**

Keyboard on the Today page: `1` to `9` check off a habit, `Z` undoes.

## Run it

Needs Node 22+ and a MongoDB database.

```bash
npm install
cp .env.example .env    # then fill it in
npm run server          # API on :5000
npm run dev             # website on :5173, in a second terminal
```

| Command | What it does |
|---|---|
| `npm test` | All tests. Uses its own temporary MongoDB, never the one in `.env` |
| `npm run lint` | ESLint |
| `npm run db:migrate` | Shows what old data needs cleaning up. Add `-- --apply` to do it |
| `npm run verify:deploy -- <API URL>` | Checks a deployed API |

## How it works

```
shared/    Schedules, streaks, scores, rewards, insights. Pure functions used by both sides
server/    app.js builds the API; services/ holds writes; jobs/ sends reminders; ai/ is the coach
src/       The website. api.js holds the offline outbox
tests/     Logic, API, reminder job, data migration and outbox
```

**Days are strings, not timestamps.** A check-in belongs to the user's local calendar day (`2026-12-15`). "Today" is always passed into the logic, so results do not depend on the machine's timezone or on daylight saving.

**Editing a schedule does not rewrite history.** A habit keeps its past rules with the date each took effect. A Mon/Wed/Fri streak survives switching to daily.

**To-dos belong to a day, and never count towards scores.** Writing the first one ticks the habit of planning the day (`shared/dayPlan.js`, used by both the server and the app).

**Check-ins are idempotent.** The client sends the state it wants, not "toggle". The server replaces that day in one atomic update, so retries and simultaneous requests cannot create duplicates.

**The outbox never drops a change.** Each write is stored on the device and removed only once the server has answered. A newer write for the same habit and day replaces an unsent older one.

**Identity comes only from the signed token.** The server never trusts a user id or email sent by the client. The tests call every route that takes a user id as a different user and expect a 403.

**Reminders are claimed before they are sent**, with a conditional update, so overlapping runs or two servers cannot both send one. A failed delivery releases the claim.

### The AI coach

Without a key the app works in full; nothing is sent anywhere.

- **Keys** are encrypted at rest (AES-256-GCM, bound to the user), never returned to the browser and never logged. Disconnecting deletes them.
- **Planner, simplify, rescue and weekly review** are single model calls that only propose. Their answers are validated by the same rules as the app's own forms, with one retry. Every number in a review must exist in the data, or a plain review written by code is used.
- **The assistant** is one tool-using agent, capped at six steps. Its permissions live in code, not in the prompt (`mayRun` in `server/ai/assistant.js`): small, undoable actions run at once and come back with an Undo; schedule and target changes, bulk pauses and old check-ins wait for approval. There is no delete tool.
- **Cost control:** a daily request limit the user sets, one job at a time, and no weekly review for an empty week.
- Habit names, schedules, check-in history and chat text are sent to the chosen provider. Notes, names and emails are not.

### Streak rules

| Day | Effect |
|---|---|
| Done | Adds one |
| Skipped | Nothing |
| Partly done (below target) | Nothing: does not add, does not break |
| Paused | Nothing: a pause never breaks a streak |
| Missed | Uses a freeze if there is one, otherwise back to zero |
| Today, not done yet | Nothing until the day is over |

Habits with a weekly number count weeks instead of days, and earn a freeze every 4 weeks (one at most).

Freezes are worked out from history, not stored. Filling in a forgotten day therefore gives the freeze back.

## Deploying

1. Back up the database.
2. Deploy the API (for example on Render: `npm run server`) with the server variables from `.env.example`. **Deploy it before the website**, which needs the new API.
3. Run `npm run db:migrate`, read the output, then `npm run db:migrate -- --apply`.
4. Deploy the website (for example on Vercel) with the `VITE_` variables.
5. If the API host sleeps when idle, have a scheduler call `GET /api/cron-notify` every few minutes with the header `x-cron-secret: <CRON_SECRET>`.
6. Run `npm run verify:deploy -- <API URL>`.

## Known limits

- History is stored inside each habit document. That is simple and fine for thousands of users, but not the design for millions.
- Removing an account in the admin page deletes its data. Its Firebase login must be deleted in the Firebase console.
- On iPhone, notifications work only after adding the app to the Home Screen.

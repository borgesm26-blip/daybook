# Daybook

A personal productivity app that keeps your whole day in one place: tasks, calendar, notes, focus + pomodoro timers, and a daily quote — all connected, all stored locally in your browser (localStorage). No accounts, no server, no build step.

## Run it

```sh
cd ~/productivity-app
python3 -m http.server 4173
```

Then open http://localhost:4173.

## How things connect

- **Tasks** with a due date appear on the **Calendar** and in **Today**.
- **Notes** can link to a task (shows a `✎ note` chip on the task) and/or a date (shows on the calendar and in the day panel).
- The **Focus** and **Pomodoro** timers log time against the task you pick; finished pomodoros show as a 🍅 count on the task and roll up into the daily stats on **Today**.
- The **quote of the day** rotates automatically each day.
- A running timer follows you around in the sidebar, survives page reloads, and turns amber during breaks.

## Files

- `index.html` — shell and navigation
- `styles.css` — all styling (responsive down to mobile)
- `app.js` — data store, router, timer engine, and the five views

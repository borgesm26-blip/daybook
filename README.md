# Daybook

A personal productivity app that keeps your whole day in one place: tasks, calendar, notes, focus + pomodoro timers, and a daily quote — all connected, all stored locally in your browser (localStorage). No accounts, no server, no build step.

**Live app:** https://borgesm26-blip.github.io/daybook/

## Use it on your iPhone

1. Open https://borgesm26-blip.github.io/daybook/ in Safari on the iPhone.
2. Tap the Share button → **Add to Home Screen**.
3. Daybook installs as an app: its own icon, full screen, works offline.

Note: data is stored per device. The phone and the Mac each keep their own tasks.

## Send tasks to Apple Reminders

The Tasks view has a **Send to Reminders** button. It copies your open tasks to the clipboard in a simple `Title | due-date` format, one per line, and remembers which ones it already sent. A one-time Apple Shortcut (setup steps are shown inside the app, under the button) reads the clipboard and creates the reminders — iCloud then syncs them to every Apple device.

## Run it locally

```sh
cd ~/productivity-app
python3 -m http.server 4173
```

Then open http://localhost:4173.

## Deploying changes

The app is hosted on GitHub Pages from the `main` branch of `borgesm26-blip/daybook`:

```sh
cd ~/productivity-app
git add -A && git commit -m "describe the change"
git push
```

Pages redeploys automatically in under a minute. If you change `app.js`/`styles.css`, also bump the `CACHE` version string in `sw.js` so installed apps pick up the update.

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

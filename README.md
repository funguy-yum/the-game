# The Game

Double-click the root `index.html` to play. Internet access is required for Supabase.
For a local web server, run `python -m http.server 8000 --bind 127.0.0.1 --directory docs`
from this folder and open http://127.0.0.1:8000/.

## Project layout

- `docs/` contains the public website. Publish only this folder. For GitHub Pages, select the branch and `/docs`.
- `docs/index.html` contains the interface and loads deferred scripts in order. Classic scripts share a scope so the game also works when opened directly from disk.
- `docs/js/config.js` contains public settings. If switching projects, update the connection policy in the HTML too.
- `docs/js/state.js` holds shared DOM references and session state.
- `docs/js/players.js` handles the roster, polling and profile fields.
- `docs/js/map.js` draws the grid and players. `main.js` handles input.
- `docs/js/positions.js` saves movement. `auth.js` handles login, position restoration and logout.
- `docs/assets/` holds images, sounds and fonts. `docs/css/` holds styles.
- `supabase/migrations/` contains database changes. Add new timestamped SQL files for future changes. Check remote migration history before applying migrations to an existing project.
- `.agents/` and `skills-lock.json` support local development.

## Security and testing

The Supabase cron job `game-prune-inactive-players` runs every 15 minutes. It deletes up to 100 game accounts per run after 168 hours since signup, login, or recorded player input, whichever came last. Deletion releases territory and removes saved game data. To pause cleanup, run `select cron.alter_job(jobid, active := false) from cron.job where jobname = 'game-prune-inactive-players';` in Supabase SQL Editor.

Everything under `docs/` is public. Keep private keys, passwords, database exports and environment files outside it. Git ignore rules do not prevent a web server from serving a file.
Only the Supabase publishable key belongs in client code. Enforce permissions and game rules in the database. Players can currently choose their own position within the grid.

Before publishing, test with two accounts. Move one, inspect it from the other, then log out and back in to check position restoration. Offline players should remain visible.

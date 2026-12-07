# Tomodachi Life: The Political Life

A fan-made, static companion for **Tomodachi Life: Living the Dream** (Nintendo Switch, released 16 April 2026).

The game has no politics system, no parties, no elections and no voting. The only political joke in the game is a random Mii News story, "Mayoral Race Heats Up". This site runs the election ourselves, among your own island Miis, using Australian preferential voting.

## What it does

1. **Island setup** — name your island and add up to 70 islanders, the same cap as the game. Each islander has a name, personality family and type, level 1–20, notes, and a source: existing islander or new candidate. In Election settings, choose **3 or 4 main candidates** (default 4).
2. **Candidate picker** — pick 3 or 4 candidates. It warns you if two candidates share the same personality family, and suggests one from each family for a fairer preferential race. Choose a source mode: **Mix of new and existing islanders**, **All new**, or **All existing**. A live tracker shows, for example, "2 existing, 2 new". If your picks do not match the chosen mode, a friendly warning appears, but it never blocks the count. Switching from 4 candidates to 3 parks the 4th candidate instead of deleting them; switch back to 4 to restore them.
3. **New candidate presets** — slider values (Movement / Speech / Energy / Thinking, 1–8) for the four recommended new Miis:
   - Leader (Confident): 8, 8, 4, 4
   - Charmer (Energetic): 5, 5, 8, 8
   - Carer (Easy-going): 1, 1, 5, 5
   - Thinker (Reserved): 4, 4, 1, 1
4. **Party editor** — for each candidate, edit party name, colour, slogan and pledge, for example "Free pizza for everyone on Fridays".
5. **Voters and preferences** — every non-candidate islander is a voter. Candidates vote too, putting themselves first. Each voter ranks all parties 1–3 or 1–4, depending on how many candidates you chose, by dropdown. Auto-fill ranks by personality compatibility (see house rule below). Incomplete or duplicate rankings are informal and excluded from the count, with the count shown.
6. **Preferential count** — Australian House of Representatives style. Count 1st preferences, need more than 50% of formal votes to win. If no one has it, eliminate the lowest candidate, redistribute their ballots to the next available preference, and repeat. Every round is shown in a table with votes and %, plus a CSS bar chart, the eliminated candidate each round, and the final two-candidate-preferred result. Ties for last place pause the count and ask you to pick which tied candidate to eliminate.
7. **Mii News generator** — generates a "Mayoral Race Heats Up" style bulletin using your candidates and pledges, plus a random daily headline. Copy it to the clipboard.
8. **Results and sharing** — export the election as JSON, import JSON, export results as plain text, and reset the election. Load a clearly labelled DEMO island (12 demo islanders, 4 demo parties, one per family) to test the count instantly. Demo data is not Sean's real island.

## House rule for auto-fill preferences

This is a house rule, not a game rule. The game does not rank candidates.

A voter puts a candidate from their own family first, then neighbouring families, in this order:

- Easy-going voters: Easy-going, Energetic, Confident, Reserved
- Energetic voters: Energetic, Confident, Easy-going, Reserved
- Confident voters: Confident, Energetic, Reserved, Easy-going
- Reserved voters: Reserved, Confident, Easy-going, Energetic

Ties are broken by candidate level, then by name. You can change any ranking afterwards.

## Personality families

Australian names are used in the app:

- Easy-going: Softie, Optimist, Carer, Dreamer
- Energetic: Charmer, Adventurer, Bubbly, Hot-Blooded
- Confident: Busy Bee, Leader, Individualist, Headstrong
- Reserved: Patient, Perfectionist, Introvert, Thinker

In North American copies, Leader is called Visionary, Carer is called Buddy, and the families are called Considerate, Outgoing, Ambitious and Reserved.

## Installation

No build step, no backend, no external dependencies. It works from `file://`, on GitHub Pages, and on an Apache web server.

### Option A: open it locally

Open `index.html` in a browser. Data is saved in your browser only, in localStorage under the key `tlpl-v1`.

### Option B: GitHub Pages

1. Create a new GitHub repository, for example `tomodachi-life-the-political-life`.
2. Upload `index.html`, `styles.css`, `app.js`, `README.md`, `.htaccess` and `.gitignore` to it.
3. In the repository, go to Settings → Pages, choose Deploy from a branch, pick the `main` branch and the `/ (root)` folder, then Save.
4. Wait a minute, then open the Pages URL GitHub gives you.

Do not commit anything private. The app stores your island in the browser, not in the repository.

### Option C: Apache web server

This is a static site only. It needs **no PHP, no Node.js and no database**. Apache just serves the files.

1. Copy all the project files into a folder under your Apache DocumentRoot. On Ubuntu/Debian, that is usually `/var/www/html/`; on macOS, it is usually `/Library/WebServer/Documents/`. For example:

   ```bash
   # Ubuntu / Debian
   sudo mkdir -p /var/www/html/tomodachi-life-the-political-life
   sudo cp index.html styles.css app.js README.md .htaccess /var/www/html/tomodachi-life-the-political-life/

   # macOS (adjust the source folder to where you downloaded the project)
   sudo mkdir -p /Library/WebServer/Documents/tomodachi-life-the-political-life
   sudo cp index.html styles.css app.js README.md .htaccess /Library/WebServer/Documents/tomodachi-life-the-political-life/
   ```

   Make sure you copy `.htaccess` too — it starts with a dot, so it is easy to miss. `cp` on its own does not copy it unless you name it, as above.

2. Set permissions: folders `755`, files `644`, and make Apache the owner where your system expects it:

   ```bash
   # Ubuntu / Debian (Apache runs as www-data)
   sudo chown -R www-data:www-data /var/www/html/tomodachi-life-the-political-life
   sudo find /var/www/html/tomodachi-life-the-political-life -type d -exec chmod 755 {} \;
   sudo find /var/www/html/tomodachi-life-the-political-life -type f -exec chmod 644 {} \;

   # macOS (Apache runs as _www)
   sudo chown -R _www:_www /Library/WebServer/Documents/tomodachi-life-the-political-life
   sudo find /Library/WebServer/Documents/tomodachi-life-the-political-life -type d -exec chmod 755 {} \;
   sudo find /Library/WebServer/Documents/tomodachi-life-the-political-life -type f -exec chmod 644 {} \;
   ```

   If you are the only user and would rather keep ownership yourself, `chown` to your own user is fine as long as Apache can read the files (644) and traverse the folders (755). Do not use 777.

3. Minimal VirtualHost (Ubuntu/Debian example, `/etc/apache2/sites-available/tomodachi-life-the-political-life.conf`). Change `ServerName` to your own domain or host name:

   ```apache
   <VirtualHost *:80>
       ServerName tomodachi.example.com
       DocumentRoot /var/www/html/tomodachi-life-the-political-life

       <Directory /var/www/html/tomodachi-life-the-political-life>
           Options -Indexes +FollowSymLinks
           AllowOverride All
           Require all granted
       </Directory>

       ErrorLog ${APACHE_LOG_DIR}/tomodachi-life-the-political-life-error.log
       CustomLog ${APACHE_LOG_DIR}/tomodachi-life-the-political-life-access.log combined
   </VirtualHost>
   ```

   Enable it and reload Apache:

   ```bash
   sudo a2ensite tomodachi-life-the-political-life
   sudo apache2ctl configtest
   sudo systemctl reload apache2
   ```

   On macOS, add the same `<VirtualHost>` block to `/etc/apache2/extra/httpd-vhosts.conf` (uncomment the `Include` line for it in `/etc/apache2/httpd.conf` if needed), then run `sudo apachectl configtest` and `sudo apachectl restart`. If you do not need a separate host name, you can skip the VirtualHost entirely and just visit the folder under your existing site, for example `http://localhost/tomodachi-life-the-political-life/`.

4. Test it:

   ```bash
   curl -I http://localhost/tomodachi-life-the-political-life/
   ```

   You should see `HTTP/1.1 200 OK` and `Content-Type: text/html`. Then open the same URL in a browser and check the page loads with its cream background and sky-blue headers.

5. About your saved data: the election is saved in the browser with localStorage, per origin. That means the same browser and the same URL (for example `http://localhost/tomodachi-life-the-political-life/`) keeps your island, candidates and votes. Opening it from a different URL, a different browser, or a private window starts fresh. Use Export as JSON in the app to back it up.

**Troubleshooting Apache**

- **403 Forbidden** — almost always permissions or ownership. Check the files are 644, the folders are 755, and Apache's user (`www-data` on Ubuntu/Debian, `_www` on macOS) can read them. Also check the `<Directory>` block has `Require all granted`. Check the error log: `sudo tail /var/log/apache2/error.log` on Ubuntu/Debian, or `sudo tail /var/log/apache2/error_log` on macOS.
- **404 Not Found** — the folder is in the wrong place, or the URL does not match the folder name. Check the path under DocumentRoot, and remember all links in the app are relative (`styles.css`, `app.js`), so the files must sit together in the same folder.
- **Page loads but looks unstyled, or the count does not run** — the browser fetched `index.html` but not `styles.css` or `app.js`. Check both files are in the same folder, and check the browser console (F12) for 404s.
- **Stale version after an update** — the included `.htaccess` caches CSS and JavaScript for 7 days but never caches `index.html` for long. Do a hard refresh (Ctrl+Shift+R on Windows/Linux, Cmd+Shift+R on macOS), or clear the browser cache for the site. If you replaced the files, the new HTML will load, but an old CSS file can linger until the hard refresh.
- **`.htaccess` not working** — make sure the `<Directory>` block has `AllowOverride All`. If it is `AllowOverride None`, Apache ignores `.htaccess` entirely. The site still works without it, it just loses the caching rules.

## Files

- `index.html` — the page structure and all sections
- `styles.css` — Tomodachi Life style theme (warm cream, sky-blue headers, orange accents, Mii-card grid), layout, bar charts, mobile-friendly styles
- `app.js` — all logic: islanders, candidates (3 or 4), parties, preferences, preferential count, Mii News, import/export
- `README.md` — this file
- `.htaccess` — Apache settings: `DirectoryIndex index.html` and sensible caching for CSS/JavaScript. No PHP or rewrites. Ignored by GitHub Pages.
- `.gitignore` — ignores `.DS_Store` and `node_modules`

## Testing the count

The preferential count logic in `app.js` is exported for Node (`module.exports`) when loaded outside a browser. Run the test cases in `/tmp` with a small script that requires `app.js`, or re-run the checks below. Each case is tested for both 3 and 4 candidates:

- (a) Outright winner: one candidate with more than 50% on the first count wins immediately.
- (b) Split needing eliminations: no one passes 50%, the lowest is eliminated (once for 3 candidates, twice for 4), and the winner emerges after redistribution.
- (c) Tie for last: the count pauses with `status: 'tie'`, lists the tied candidates, and continues once a tie-breaker choice is supplied.

## Theming

The look is modelled on Tomodachi Life's own UI, as seen on the TomodachiShare fan site (tomodachishare.com): a grid of Mii cards on a pale warm cream background, with black text, sky-blue section headers and orange accents. Mii faces in the app are CSS-drawn initial circles, not Nintendo artwork. No external fonts, images or logos are used.

## Disclaimer

Fan-made tool for fun. Tomodachi Life: Living the Dream, Mii and Nintendo Switch are trademarks of Nintendo. No affiliation, no endorsement, no official connection.

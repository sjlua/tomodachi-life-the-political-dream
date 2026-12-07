# Tomodachi Life: The Political Life

A fan-made, static companion for **Tomodachi Life: Living the Dream** (Nintendo Switch, released 16 April 2026).

The game has no politics system, no parties, no elections and no voting. The only political joke in the game is a random Mii News story, "Mayoral Race Heats Up". This site runs the election ourselves, among your own island Miis, using Australian preferential voting.

## What it does

1. **Island setup** — name your island and add up to 70 islanders, the same cap as the game. Each islander has a name, personality family and type, level 1–20 and notes. Fields marked with a red * are needed. Each islander can also have an optional TomodachiShare link (see below); it never affects the count. In Election settings, choose **3 or 4 main candidates** (default 4) and set a **Winner title** (default "Mayor", with suggestions Mayor, President, Prime Minister, Leader and Captain — or type your own). The winner title is used everywhere the winner is announced: the count result ("Kaos wins — Mayor of Sean's Island"), the Mii News headline and body, and the shared results file.
2. **Candidate picker** — pick 3 or 4 candidates. It warns you if two candidates share the same personality family, and suggests one from each family for a fairer preferential race. Switching from 4 candidates to 3 parks the 4th candidate instead of deleting them; switch back to 4 to restore them.
3. **New candidate presets** — each preset shows the Movement / Speech / Energy / Thinking sliders as coloured square rows, just like the personality screen in the game (the tick shows where to set each slider, 1–8), for the four recommended new Miis:
   - Leader (Confident): 8, 8, 4, 4
   - Charmer (Energetic): 5, 5, 8, 8
   - Carer (Easy-going): 1, 1, 5, 5
   - Thinker (Reserved): 4, 4, 1, 1
4. **Party editor** — for each candidate, edit party name, colour, slogan and pledge, for example "Free pizza for everyone on Fridays".
5. **Voters and preferences** — every non-candidate islander is a voter. Candidates vote too, putting themselves first. Each voter ranks all parties 1–3 or 1–4, depending on how many candidates you chose, by dropdown. **Fill in my votes for me** guesses the rankings by personality compatibility (see house rule below). Rankings that are incomplete or have a repeat don't count, and the page says how many didn't count.
6. **Preferential count** — Australian House of Representatives style. Count first choices first; to win, a candidate needs more than half the counted votes. If no one has it, the candidate with the fewest votes drops out and their votes move to those voters' next choice, and we count again. Every round is shown in a table with votes and %, plus a bar chart, the candidate who dropped out each round, and the final head-to-head between the last two. The final head-to-head is always shown, even if the winner already had more than half the votes in an earlier round: the count keeps distributing to the last 2, like the Victorian Electoral Commission does for the 2026 state election (full distribution of preferences to the last 2 candidates in all 88 Legislative Assembly seats, even after an absolute majority; the VEC also had to redo the two-candidate-preferred count in 22 seats where the first final pair was wrong, which is why who makes the final 2 matters).

### How ties are broken

When two or more candidates tie for last place, the count first looks back through earlier rounds, following the Victorian Electoral Commission approach: the tied candidate who had the fewest votes in the most recent earlier round drops out, then the round before that, back to Round 1. Only if they are still tied on every earlier round does the count pause and ask you to choose. The same look-back applies to a tied final two. If it still cannot split them, you can pick one to drop out, pick a winner directly (final two only), or decide by lot (a random pick). That last step stands in for the returning officer deciding a tie, as happens in real Victorian elections. The tied round is always shown in the results table, so you can see the tie that paused the count.
7. **Mii News generator** — generates a "Mayor Race Heats Up" style bulletin (the headline and race wording follow your chosen winner title) using your candidates and pledges, plus a random daily headline. Copy it with **Copy my bulletin**.
8. **Save and share** — in plain words: **Save my election** downloads a copy of your election to your device, **Load a saved election** brings a saved copy back, and **Share my results** downloads the results as a simple text file. You can also start the votes again. Load a clearly labelled DEMO island (12 demo islanders, 4 demo parties, one per family) to test the count instantly. Demo data is not Sean's real island.

## A friendly, game-like screen

The site is meant to feel like part of the game, not a form:

- **Plain words, no jargon.** The visible screen never says "JSON" or "localStorage". Saving is "Save my election" (downloads a copy to your device), loading is "Load a saved election", and sharing is "Share my results". Your island is described as "saved on this device only". The file itself is still saved in the same format as before, so old saved copies still load.
- **Info buttons hide the detail.** Long explanations live behind small ⓘ info buttons that expand when you tap them (native `<details>` elements, keyboard-accessible). Hidden this way: how voting works, where your island is saved, how many islanders you can add, what the demo island is, what Level means, what the TomodachiShare link is for, the new candidate presets (tucked behind an info button next to "pick one from each personality family" in step 3), how "Fill in my votes for me" works, how the winner is worked out (including the tie look-back rule), and whether this is official Nintendo. The "About this site" text is not a tooltip: it is printed verbatim in the footer. Each step shows only its short, friendly instruction up front.
- **Plain headings, no em dashes.** Visible text avoids em dashes; where a label needed more explanation it became a subheading or a short hint line instead (for example "Winner title" with the hint "What does the winner become?").
- **Softer layout, more columns.** The thick black 3px outlines are gone — cards and buttons now use thin, soft 2px borders in warm cream/brown tones, bigger rounded corners and soft shadows, with more white space. On a wide screen the candidate picker is 2 columns, party cards are 2 columns, voter rows sit in a 2-column grid, presets are 4 across, and the election settings sit side by side. On phones everything stacks into one column.
- **Like the game's personality screen.** Bright warm yellow header, pill-shaped rows and buttons, a big friendly Mii character at the top saying "Let's pick a winner!", and the preset sliders shown as coloured square rows (green to orange, with a tick) like the game's Movement / Speech / Energy / Thinking sliders. The main action — **Count the votes** — is a big orange button, like the game's orange OK button.

## Why there is no "existing vs new" source any more

An earlier version asked whether each islander was an existing islander or a new candidate, and offered Mix / All new / All existing modes. That field was removed because **it never affected the count at all**: the preferential count and the auto-fill only use personality family and type, level, and name (level then name break ties). Keeping it only added a form field and warnings with no effect on the result. Old saved files and exports that still contain a `source` field or a `candidateMode` are imported cleanly — those fields are stripped on import and never written on export.

## TomodachiShare links (optional)

Each islander has an optional "TomodachiShare link" field, for a link to that Mii's page on tomodachishare.com. It is stored with the islander, saved in your browser and in saved election files, and it never affects the count.

Wherever a Mii's face is shown (islander list, candidate cards, voter list, winner banner), a TomodachiShare link adds a "View on TomodachiShare" link next to the Mii. That page is the source of truth for the Mii's look: it is a recreation guide with a headshot and a parts list, so tap the link to see the headshot and how to make it.

Honest technical limit: TomodachiShare has no public API and no direct Mii transfer, and a static site cannot fetch another site's pages from the browser (cross-site fetching is blocked), so this site cannot automatically pull a design or picture from just a page link. If the link you paste is a direct picture link (ending .png, .jpg or .webp, for example a TomodachiShare upload), the site shows that picture as the Mii's photo instead of the drawn face, and falls back to the drawn face if the picture will not load. If it is a normal TomodachiShare page link, you get the drawn face plus the clickable link. Links must start with http:// or https://, and the app warns you if a link is not a TomodachiShare link.

Sean's preset (sean-election.json) has no TomodachiShare links yet; add your own in the app.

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

Open `index.html` in a browser. Your island is saved in this browser on this device only (in the browser's own storage, under the key `tlpl-v1`).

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

5. About your saved data: the election is saved in the browser on this device, per address. That means the same browser and the same URL (for example `http://localhost/tomodachi-life-the-political-life/`) keeps your island, candidates and votes. Opening it from a different URL, a different browser, or a private window starts fresh. Use **Save my election** in the app to keep a copy as a file.

**Troubleshooting Apache**

- **403 Forbidden** — almost always permissions or ownership. Check the files are 644, the folders are 755, and Apache's user (`www-data` on Ubuntu/Debian, `_www` on macOS) can read them. Also check the `<Directory>` block has `Require all granted`. Check the error log: `sudo tail /var/log/apache2/error.log` on Ubuntu/Debian, or `sudo tail /var/log/apache2/error_log` on macOS.
- **404 Not Found** — the folder is in the wrong place, or the URL does not match the folder name. Check the path under DocumentRoot, and remember all links in the app are relative (`styles.css`, `app.js`), so the files must sit together in the same folder.
- **Page loads but looks unstyled, or the count does not run** — the browser fetched `index.html` but not `styles.css` or `app.js`. Check both files are in the same folder, and check the browser console (F12) for 404s.
- **Stale version after an update** — the included `.htaccess` caches CSS and JavaScript for 7 days but never caches `index.html` for long. Do a hard refresh (Ctrl+Shift+R on Windows/Linux, Cmd+Shift+R on macOS), or clear the browser cache for the site. If you replaced the files, the new HTML will load, but an old CSS file can linger until the hard refresh.
- **`.htaccess` not working** — make sure the `<Directory>` block has `AllowOverride All`. If it is `AllowOverride None`, Apache ignores `.htaccess` entirely. The site still works without it, it just loses the caching rules.

## Files

- `index.html` — the page structure and all sections
- `styles.css` — Tomodachi Life style theme (bright warm yellow header, warm cream cards, pill shapes, soft 2px borders, orange primary button, Mii-card grid), layout, bar charts, info tooltips, game-style slider rows, mobile-friendly styles (breakpoints at 900px, 768px and 480px, single-column on phones, minimum 44px touch targets, large chunky buttons)
- `app.js` — all logic: islanders, candidates (3 or 4), winner title, parties, preferences, preferential count, Mii News, import/export
- `sean-election.json` — Sean's preset election (Josef, Melinda, Kaos, Indiana Jones), with `winnerTitle: "Mayor"`. Import it from section 8 of the app.
- `README.md` — this file
- `.htaccess` — Apache settings: `DirectoryIndex index.html` and sensible caching for CSS/JavaScript. No PHP or rewrites. Ignored by GitHub Pages.
- `.gitignore` — ignores `.DS_Store` and `node_modules`

## Testing the count

The preferential count logic in `app.js` is exported for Node (`module.exports`) when loaded outside a browser. Run the test cases in `/tmp` with a small script that requires `app.js`, or re-run the checks below. Each case is tested for both 3 and 4 candidates:

- (a) Outright winner: one candidate with more than 50% on the first count wins immediately.
- (b) Split needing eliminations: no one passes 50%, the lowest is eliminated (once for 3 candidates, twice for 4), and the winner emerges after redistribution.
- (c) Tie for last: the count pauses with `status: 'tie'`, lists the tied candidates, and continues once a tie-breaker choice is supplied.
- (d) Tie-breaker edge cases (30 tests in `/tmp/tlpl-tie-tests.js`, all passing): outright winner, eliminations, tie for last resolved by look-back through earlier rounds, tie for last still tied after look-back with a manual choice, final-two tie with manual eliminate, pick-winner and decide-by-lot, final-two tie resolved by look-back, majority winner with the final head-to-head still shown, all ballots informal, exhausted/partial ballots, tie in Round 1, the exact demo island flow end to end (load demo, auto-fill, run count, Round 3 tie, winner declared), and the TomodachiShare link helpers (valid page link, bad link, direct picture link, save/load round-trip).

## Theming, icons and graphics

The look is modelled on Tomodachi Life's own UI, as seen on the TomodachiShare fan site (tomodachishare.com): a grid of Mii cards on a pale warm cream background, with black text, sky-blue section headers and orange accents. No external fonts, images or logos are used.

**Icons:** one matching inline SVG icon set, defined once in `index.html` — same 24px viewBox, same stroke width (2), round caps and joins, `currentColor` throughout. That hand-coded sprite is the live icon set and the site works fully offline.

**Icon backup (opt-in, not loaded):** Coolicons and Keyline Icons are available through Iconify (https://icon-sets.iconify.design) if the sprite ever needs replacing. Coolicons (Iconify prefix `ci`, 24px grid, CC BY 4.0, by Kryston Schwarze) and Keyline Icons (Iconify prefix `keyline-icons`, 2px keyline strokes on a 24px grid, MIT) are both 24px keyline-style sets. A commented-out opt-in block in `index.html` shows how to enable them: uncomment the Iconify web-component script (`https://code.iconify.design/iconify-icon/3.0.0/iconify-icon.min.js`) and swap a `<use href="#icon-...">` for e.g. `<iconify-icon icon="ci:home"></iconify-icon>` or `<iconify-icon icon="keyline-icons:home"></iconify-icon>`. The script loads icons on demand from the Iconify API, so the site would then need the internet for icons; that is why it is commented out by default and the hand-coded sprite stays live. It is used for all 8 section headers, the main buttons (run count, auto-fill, generate news, export/import, load demo, reset), the personality-family tags (sun for Easy-going, bolt for Energetic, crown for Confident, book for Reserved), the party cards, and the footer credits links (GitHub, globe for the portfolio, LinkedIn, @ for Threads, envelope for email). Text labels stay next to every icon, and icons are `aria-hidden`, so nothing depends on the icon alone.

**Graphics — all hand-coded SVG, not AI-generated and not Nintendo art:** there are no external image URLs, no photos and no AI-generated images anywhere in the site.
- A large hero illustration at the top of the page (sun, clouds, houses, ballot box and simple Mii-style faces), drawn as inline SVG in `index.html`.
- Large code-drawn SVG Mii-face avatars for each islander and candidate (in the islander list, voter list and party cards, plus the winner banner). Skin tone, hair style and hair colour vary deterministically by name, so each candidate looks different. They are simple drawn circles, eyes, smiles and hair shapes — not Nintendo Mii artwork.
- A big trophy and ballot-box SVG on the results screen, shown with the winner.

## Mobile

The layout is responsive, with breakpoints at 900px, 768px and 480px. On phones it is a single column: the candidate picker, islander, preset, party and voter grids stack, buttons stretch full-width with at least 44px touch targets, tables scroll horizontally instead of overflowing the page, and form fields use a 16px font so iOS does not zoom in on focus. The island name field and the candidate picker selects are compact on phones (44px tall), and the 3/4 candidate radio pills are vertically centred with each other using flexbox. The footer credits links also stack full-width on phones, with 52px touch targets.

## Credits

The footer says "Made for Fans of Tomodachi Life" and links to Sean's GitHub (https://github.com/sjlua), portfolio (https://sjlua.dev), LinkedIn (https://linkedin.com/in/sjlua), Threads (https://www.threads.com/@sjlua.dev) and email (seanjlua10@gmail.com). Each link has a matching hand-coded SVG icon and a text label, and opens in a new tab.

## Disclaimer

Fan-made tool for fun. Tomodachi Life: Living the Dream, Mii and Nintendo Switch are trademarks of Nintendo. No affiliation, no endorsement, no official connection.

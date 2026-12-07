# The Political Dream

**Run a 2-, 3- or 4-party election among your own island Miis, using Australian preferential voting.**

[![Live site](https://img.shields.io/badge/Live%20site-sjlua.github.io-2ea44f)](https://sjlua.github.io/tomodachi-life-the-political-dream/)
[![GitHub Pages](https://img.shields.io/badge/Hosted%20on-GitHub%20Pages-181717?logo=github)](https://github.com/sjlua/tomodachi-life-the-political-dream)
[![Static site](https://img.shields.io/badge/Static%20site-No%20backend-ff7a1a)](https://github.com/sjlua/tomodachi-life-the-political-dream)
[![Made for fans](https://img.shields.io/badge/Made%20for-Fans%20of%20Tomodachi%20Life-ffd94d)](https://github.com/sjlua/tomodachi-life-the-political-dream)

This site was built together with Muse.

> The game has no parties, elections or voting. It has one random Mii News joke, "Mayoral Race Heats Up". This fan-made tool runs the election for you.

## Try it

**[sjlua.github.io/tomodachi-life-the-political-dream](https://sjlua.github.io/tomodachi-life-the-political-dream/)**

No account. No install. Your island stays saved on this device only.

## The race

| Candidate | Party | Slogan |
|---|---|---|
| Demo Maya | The Big Plans Party | Let us build it properly. |
| Demo Leo | The Fun Party | More fun, less fuss. |
| Demo Ruby | The Kind Island Party | Look after each other. |
| Demo Finn | The Quiet Ideas Party | Think first, then act. |

The demo island is built in. Tap "Load demo island" in the app to try it instantly: 12 islanders, 4 candidates, votes already filled in. Your own save file is yours to keep and is not in this repo; load it from your own copy the same way to start from your island, Trium.

## How to play

1. **Name your island** and add up to 70 islanders.
2. **Pick 2, 3 or 4 candidates**, one from each personality family if you can.
3. **Rank them.** Every islander votes, or tap "Fill in my votes for me", which scores each candidate by personality family, level and a seeded random nudge, so voters with the same personality do not all vote alike.
4. **Count the votes** and see who becomes Mayor (or President, Prime Minister, Leader, Captain, you choose the title).
5. **Run another election** from the Elections panel in the sidebar. Your islanders stay the same; each election has its own candidates, parties, votes and winner.

## How voting works

Rank every candidate from favourite to least favourite. A candidate needs more than half the counted votes to win. If nobody has it, the lowest candidate drops out and their votes move to each voter's next choice, then count again.

**Ties:** if candidates tie for last, the one who was lowest in an earlier round drops out first. If they are still tied, you choose, or decide by lot. The final head-to-head between the last two is always shown, like the Victorian Electoral Commission's full count in the 2026 state election.

## Election hub and results page

Your islanders are one shared voting pool. The **Elections** panel in the sidebar lists every election, with Switch, Rename and Delete. Each election has its own candidates, parties, votes, count and winner title. Deleting an election never deletes your islanders.

After a count, **View full results page** shows a results page for that election: the winner marked Elected, first preferences with votes and share, a two-candidate-preferred bar, the round-by-round distribution, and a preference flow line per candidate.

**Swing:** if a candidate also ran in an earlier counted election, the table shows the change in their first-preference share, in percentage points, against the most recent such election, with that election named. Candidates who have never run in an earlier counted election are marked New. Swing uses shares, not raw votes, so it stays fair when elections have different numbers of voters.

## Features

- 2, 3 or 4 candidates, with a winner title you choose
- Preferential count, round by round, with bar charts
- Tie look-back, your choice, or decide by lot
- Final head-to-head, always shown
- Mii News bulletin generator ("Mayoral Race Heats Up" style)
- Optional TomodachiShare link per Mii, see below
- Election hub: many elections, one shared island
- Results page: first preferences, swing and preference flow
- Demo island to try it instantly
- Save, load and share in plain words, no jargon
- Mobile friendly, big buttons, hand-drawn pictures only

## Layout

The layout uses [Pico CSS](https://picocss.com) v2, a lightweight CSS library with no build step. It provides the grid and form system the page is built on: Pico's `.grid` class for equal columns, and its consistent form controls.

On wide screens the page has a sidebar on the left (the Elections panel, then the eight steps in order) and the steps stacked in order in one column on the right, so step 5 can never sit next to step 1. Below 1200px the sidebar becomes a slide-in drawer instead: a slim sticky top bar with a hamburger button opens it, and it closes from its close button, the dark backdrop behind it, a step link, or the Escape key. The step list stays in its normal vertical order inside the drawer, so no step is ever cut off in a sideways-scrolling row. Steps whose prerequisites are not met yet are greyed out, with a short note saying what to do first. Appearance (Light, Dark or System) is in Election settings in step 1 and follows your device when set to System. The Political Dream look (pale green and white, rounded pills, big green primary button) is theme overrides in `styles.css` on top of Pico, not a fight with it.

Pico is loaded from the jsDelivr CDN in `index.html`:

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@picocss/pico@2/css/pico.min.css">
```

**Offline:** if the CDN is unavailable, the site still works. `styles.css` re-declares the same `.grid` and `.cols-2`, `.cols-3`, `.cols-4` utilities and the same form styling, so the layout is identical without Pico. Only Pico's finer form polish is lost. The hand-coded SVG icons and the count logic do not depend on Pico at all.

## TomodachiShare links

Add a link to a Mii's page on [tomodachishare.com](https://tomodachishare.com) and the app shows a "View on TomodachiShare" link next to them.

Honest limit: TomodachiShare has no public API, so the site can't pull a design from a page link. A direct picture link works. The app shows that picture instead of the drawn face, and falls back to the drawn face if it won't load.

## Hosting

### GitHub Pages

1. Upload the files to a repo.
2. Go to Settings, then Pages, choose Deploy from a branch, `main`, `/ (root)`, then Save.
3. Wait a minute, then open your Pages link.

### Apache

```bash
sudo mkdir -p /var/www/html/tomodachi-life-the-political-dream
sudo cp index.html styles.css app.js .htaccess /var/www/html/tomodachi-life-the-political-dream/
sudo chown -R www-data:www-data /var/www/html/tomodachi-life-the-political-dream
curl -I http://localhost/tomodachi-life-the-political-dream/
```

No PHP, Node or database needed. Don't forget `.htaccess`. It starts with a dot, so it's easy to miss.

### Run it locally

```bash
git clone https://github.com/sjlua/tomodachi-life-the-political-dream.git
cd tomodachi-life-the-political-dream
python3 -m http.server
```

Then open <http://localhost:8000>.

## Files

| File | What it is |
|---|---|
| `index.html` | The page |
| `styles.css` | The game-style look, and the offline grid fallback |
| `app.js` | All the logic |
| `logo.png` | The logo image (the source file; it is embedded in `index.html` as a data URI, so the site has no separate image file to lose) |
| `.htaccess` | Apache settings |
| `.nojekyll` | Tells GitHub Pages not to use Jekyll |

## Credits

**Made for Fans of Tomodachi Life**

This site was built together with Muse.

- [GitHub](https://github.com/sjlua) · [sjlua.dev](https://sjlua.dev) · [Threads](https://www.threads.com/@sjlua.dev)

## Fan-made

A fan-made tool, made for fun. Tomodachi Life: Living the Dream, Mii and Nintendo Switch are trademarks of Nintendo. No affiliation or endorsement. All pictures are hand-drawn in code, except the logo. No photos, no AI pictures, no Nintendo art.

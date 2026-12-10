# The Political Dream

**Run a 2- to 8-candidate election among your own island Miis, using Australian preferential voting.**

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

The demo island is built in. Tap "Try a demo election" on the first setup screen to try it instantly: 12 islanders, 4 candidates, votes already filled in. Your own save file is yours to keep and is not in this repo; load it from your own copy the same way to start from your island, Trium.

## How to play

1. **Set up your island.** The two-step wizard asks for an island name and how many candidates the first election has (2 to 8, default 4), then lets you add islanders. Each islander needs a name and a personality, and there is no limit on how many you add. You can also load a saved island or try the demo instead.
2. **Run elections.** New elections are created from the Elections list with the + button. They default to 4 candidates, and the count is changeable on the election page (2 to 8). Your islanders stay the same; each election has its own candidates, parties, votes and winner.
3. **Set up each election.** The election page has cards for Race type, Candidates, Parties, Votes and Count. Race type sets the winner title, such as Mayor, President, Prime Minister, Leader or Captain.
4. **Rank them.** Every islander votes. In Generate mode the app generates draft votes from personality family, party membership and party swing, with randomness so voters do not all vote alike. In Manual mode you rank by hand. "Generate draft votes" regenerates the draft votes at any time.
5. **Count the votes** and see who wins, then run another election whenever you like.

## How voting works

Rank every candidate from favourite to least favourite. A candidate needs more than half the counted votes to win. If nobody has it, the lowest candidate drops out and their votes move to each voter's next choice, then count again.

**Ties:** if candidates tie for last, the one with the fewest first preferences drops out. If first preferences are tied too, you choose who goes. There is no look-back to earlier rounds and no deciding by lot. The final head-to-head between the last two is always shown.

## Elections and results

The **Elections** list on the main page lists every election, most recent first, with its candidate count and date. A counted election shows its winner and a "See results" button; an unrun one shows "Not run yet" and an Edit button. Deleting an election never deletes your islanders.

A counted election can be edited from the Elections list. Editing clears its stored result first, with a warning, so the count starts fresh. Elections can be deleted from Manage elections or from the election or results pages, with a confirmation.

After a count, **See results** opens an MNN-styled results page for that election: the winner marked Elected, first preferences with votes and share, a two-candidate-preferred bar, the round-by-round distribution, and a preference flow line per candidate.

**Swing:** if a candidate also ran in an earlier counted election, the table shows the change in their first-preference share, in percentage points, against the most recent such election, with that election named. Candidates who have never run in an earlier counted election are marked New. Swing uses shares, not raw votes, so it stays fair when elections have different numbers of voters.

## Features

- 2 to 8 candidates, with a winner title you choose
- Preferential count, round by round, with bar charts
- Tie-break by first preferences, then your choice
- Final head-to-head, always shown
- Many elections, one shared island
- Standalone parties, created once and reused in elections, each with a leader, members, colour, slogan, key policy and party swing
- Single or Multiple leadership: show one current leader, or up to 3, one per office title
- Transfer and Retire for office holders: retiring the occupier leaves the office vacant and the title reusable
- History of officials (MNN Archive), with per-official notes
- Mii News bulletin style results and shareable candidate lineup and results images
- TomodachiShare Mii portraits, see below
- Demo island to try it instantly
- Save, load and share in plain words, no jargon
- Mobile friendly, big buttons, hand-drawn pictures only

## Layout

The layout uses [Pico CSS](https://picocss.com) v2, a lightweight CSS library with no build step. It provides the grid and form system the page is built on: Pico's `.grid` class for equal columns, and its consistent form controls.

On wide screens the page has a sidebar on the left and the content on the right. The sidebar holds Save data, Load data and Clear data, Appearance (Light, Dark or System) and Leadership (Single leader or Multiple leaders). On mobile the sidebar becomes a slide-in drawer, opened from the hamburger button in the slim sticky top bar. The Political Dream look (pale green and white, rounded pills, big green primary button) is theme overrides in `styles.css` and `app.css` on top of Pico, not a fight with it.

The main page has a stats card (island name, residents, elections, first used, and the current leader), nav cards for Manage islanders, Manage parties, Manage officials and History of officials, and the Elections list. The election page has cards for Race type, Candidates, Parties, Votes and Count.

Pico is loaded from the jsDelivr CDN in `index.html`:

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@picocss/pico@2/css/pico.min.css">
```

**Offline:** if the CDN is unavailable, the site still works. `styles.css` re-declares the same `.grid` and `.cols-2`, `.cols-3`, `.cols-4` utilities and the same form styling, so the layout is identical without Pico. Only Pico's finer form polish is lost. The hand-coded SVG icons and the count logic do not depend on Pico at all.

## TomodachiShare portraits

Add a Tomodachi Share Mii URL to a resident and the app uses it as that resident's portrait image, falling back to the drawn Micah portrait if it will not load. There is no "View on TomodachiShare" link anywhere in the app.

Honest limit: TomodachiShare has no public API, so the site can't pull a design from a page link. A direct picture link works. The app shows that picture instead of the drawn face, and falls back to the drawn face if it won't load.

## Saving your island

Save data downloads a backup file of your island. Load data replaces your island with a saved file, and Clear data deletes everything on this device. Loading or clearing first downloads an automatic backup of your current island, so nothing is lost by accident. You can also rename your island, and switch Appearance between Light, Dark and System.

## Hosting

### GitHub Pages

1. Upload the files to a repo.
2. Go to Settings, then Pages, choose Deploy from a branch, `main`, `/ (root)`, then Save.
3. Wait a minute, then open your Pages link.

### Apache

```bash
sudo mkdir -p /var/www/html/tomodachi-life-the-political-dream
sudo cp index.html styles.css app.css app.js .htaccess /var/www/html/tomodachi-life-the-political-dream/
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
| `app.css` | App-specific styles |
| `app.js` | All the logic |
| `.htaccess` | Apache settings |
| `.nojekyll` | Tells GitHub Pages not to use Jekyll |

## Credits

**Made for Fans of Tomodachi Life**

This site was built together with Muse.

- [GitHub](https://github.com/sjlua) · [sjlua.dev](https://sjlua.dev) · [Threads](https://www.threads.com/@sjlua.dev)

## Fan-made

A fan-made tool, made for fun. Tomodachi Life: Living the Dream, Mii and Nintendo Switch are trademarks of Nintendo. No affiliation or endorsement. All pictures are hand-drawn in code. There is no logo image. No photos, no AI pictures, no Nintendo art.

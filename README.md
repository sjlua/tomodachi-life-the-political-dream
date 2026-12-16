# The Political Dream

**Run an election with 2 or more candidates, or a full government election, among your own island Miis, using Australian preferential voting.**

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

1. **Set up your island.** The two-step wizard asks for an island name and how many candidates the first election starts with (at least 2, no maximum, default 4), then lets you add islanders. Each islander needs a name and a personality, and there is no limit on how many you add. Each islander is also given an ideology, from Progressive to Traditional, based on their personality with plenty of variety. You can change it later in Manage islanders. You can also load a saved island or try the demo instead.
2. **Run elections.** New elections are created from the Elections list with the + button. Choose a single office or a full government. Single-office elections default to 4 candidates. On the election page you can add or remove candidate slots, with at least 2 candidates and no maximum. A field of more than 8 candidates shows a note that ranking everyone by hand will take a while. Your islanders stay the same; each election has its own candidates, parties, votes and winner.
3. **Set up each election.** The election page has cards for Race type, Candidates, Parties, Votes and Count. Race type sets the winner title, such as Mayor, President, Prime Minister, Leader or Captain. A government election instead has seats and candidates, and the leader title, Prime Minister by default.
4. **Rank them.** Every islander votes. In Generate mode the app generates draft votes mainly from ideology, so voters favour candidates close to their own outlook, plus personality family, party membership, leader likeability and party swing, with randomness so voters do not all vote alike. Party members always put their own party first. In Manual mode you rank by hand. "Generate draft votes" regenerates the draft votes at any time.
5. **Count the votes** and see who wins, then run another election whenever you like.

## How voting works

Rank every candidate from favourite to least favourite. A candidate needs more than half the counted votes to win. If nobody has it, the lowest candidate drops out and their votes move to each voter's next choice, then count again.

**Ties:** if candidates tie for last, the one with the fewest first preferences drops out. If first preferences are tied too, one of the tied candidates is eliminated by lot, and the count notes name the tied candidates and who went. There is no look-back to earlier rounds. You only choose when the final two candidates are tied on votes and first preferences. The final head-to-head between the last two is always shown. The timed count reveal shows each round, lot eliminations included, seat by seat for a government election; Skip to the result lands on the result, or on the final-two tie decision when there is one. Older saved eliminate choices for non-final rounds are ignored on a recount, and results already counted stay as recorded until then.

## Government elections

A full government election fills 2 to 7 seats. A new government starts with one seat for each personality family (Confident, Energetic, Easy-going and Reserved), voted on only by islanders of that family, plus an island-wide seat voted on by everyone. Use Add a seat and Remove a seat to choose 2 to 7 seats for a smaller or larger government; Add a seat adds an island-wide seat and Remove a seat removes the last seat. Each seat has a Who can vote for this seat field, so any seat can be voted on by one personality family, a combination such as Confident and Energetic, or all four families, which is voted on by the whole island. Two seats can share the same combination. A candidate does not need to belong to a family seat's family, but an islander of that family gets a bonus in that seat. Each seat also has a Seat name field: give it your own name, or clear it to use the default name, such as Confident seat. Extra seats with the same voters are numbered, such as Confident seat 2, and a combination seat is named for its groups, such as Confident and Energetic seat. Seat names must be different within the election.

Fill seats from party rankings re-runs nominations from each party's current member ranking in Manage parties: the leader is rank 1 and stands, members are matched to seats their personality family can vote for where possible, short parties contest their best-matching seats, island-wide seats take the highest-ranked remaining members, and nobody stands in two seats. Refilling replaces hand-made candidate changes and removes independents, and refreshes each party's name, colour, logo, leader, membership and ranking, ideology, swing and leader likeability from Manage parties; swing and leader likeability edits also sync into uncounted seats straight away when a party is saved. Seat names and voting groups stay as set, and counted elections stay locked. The detail sits in an info tooltip beside the Fill seats button.

Parties are filled in from their member ranking, matching members to their family seat where possible. The leader stands, and a party with fewer members than seats contests the seats that best match its members. You can change who stands where, add or remove a party in a seat, or use Add an independent to reveal the independent picker for a seat; the picker replaces that button while it is open, and adding or cancelling brings the button back. There is no maximum number of candidates in a seat, but every seat needs at least 1 candidate before it can be counted, so a single candidate wins that seat unopposed once the votes are in. One person can only stand in one seat.

Each seat is counted by preferential voting, with the same tie rule as a single-office election. Party members put their own party candidate first in the seat where their party stands. Everyone else favours candidates close to their own outlook, with leader likeability counting for every voter, a bonus for an islander of the seat family, party leader and sitting member bonuses, party swing and a little randomness. Votes can also be ranked by hand, seat by seat, with only that seat's voters listed.

After the count, the government results page opens like the single-office MNN results page: a headline banner naming the party or coalition forming government, or the leading party or tied lead when no government is formed yet, a lede with seat counts and the leader name and title once formed, compact slogan and key policy lines saying what the governing or leading parties will do, the reporter byline and count stats, then the seat tally and parliament visual showing how the seats landed, per-seat results and the formation section. A hung parliament states that a coalition reaching a majority is needed and does not claim a government has formed. A party with more than half the seats forms government on its own. If no party has a majority, you build a coalition: pick parties that together reach more than half the seats. There is no minority government. A government must have a leader: choose one of the governing parties' seat winners as Prime Minister (or the leader title you chose). A majority party has its leader preselected; a coalition cannot form until you choose a leader. A counted government election is locked; regenerating the votes clears the result, any government formed, and its transfers, retirements and dissolution, so it can run again.

The current government shows on the main page beside the single-office leaders, so a President and a Prime Minister can sit side by side. Manage officials opens with the current government: the Prime Minister, the governing party or coalition, every seat holder, any vacancies and the majority. A current government seat can be renamed there; Manage government and History use the new name, while the result report keeps the name the seat was counted with. A government formed before a leader was required shows a small Leader to be appointed prompt there, and a member of a governing party can be appointed as leader. The Prime Minister can be transferred to another member of their party (they keep their seat), and a seat can be transferred within the holder's party to someone who does not already hold a seat. An independent has no party to transfer within.

Retiring is for the person, not the role, and cannot be undone. Retiring the Prime Minister leaves the role vacant until you appoint a member of a governing party; the government stays in office, and the retired Prime Minister keeps their seat. Retiring a seat holder leaves that seat vacant until the next government election. You can also dissolve the government early: the Prime Minister and every seat holder leave office, the history stays, and you can run a new government election whenever you like. Forming a new government replaces the old one. The History of officials records every government, its Prime Minister terms (with notes), who held each seat, and whether it is current, dissolved or replaced. Offices ended with End role move to an Archived offices subsection at the bottom of History, hidden until you open it; History at a glance still counts them. A specific independent is named as Independent (Name) wherever they govern or stand, including coalition banners, Manage government, results, election rows, History and share images, so two independents are never merged or confused; generic references to independents as a group stay generic. History at a glance separates Offices from Governments: office holders, offices, office terms and the longest-serving office holder, with office-term charts by party, personality family and ending; and, once a government has formed, governments formed, government leaders, leader terms and the longest-serving government leader, with charts for government seats won by party (initial seat wins in formed governments, each independent named), majority and coalition governments, and how governments ended. Deleting a government election removes its government and history entries too, with a warning first.

## Elections and results

The **Elections** list on the main page lists every election, most recent first, with its candidate count and date. A counted election shows its winner and a "See results" button; an unrun one shows "Not run yet" and an Edit button. Deleting an election never deletes your islanders.

A counted election can be edited from the Elections list. Editing clears its stored result first, with a warning, so the count starts fresh. Elections can be deleted from Manage elections or from the election or results pages, with a confirmation.

After a count, **See results** opens an MNN-styled results page for that election: the winner marked Elected, first preferences with votes and share, a two-candidate-preferred bar, the round-by-round distribution, and a preference flow line per candidate.

**Swing:** if a candidate also ran in an earlier counted election, the table shows the change in their first-preference share, in percentage points, against the most recent such election, with that election named. Candidates who have never run in an earlier counted election are marked New. Swing uses shares, not raw votes, so it stays fair when elections have different numbers of voters.

## Features

- 2 or more candidates, with no maximum and a winner title you choose; add or remove candidate slots on the election page
- Full government elections: 2 to 7 seats, family and island-wide seats with a selectable electorate per seat, majority or coalition government with a required leader, with transfer, retire, appoint and dissolve for the government in office
- Preferential count, round by round, with bar charts
- Tie-break by first preferences, then your choice
- Final head-to-head, always shown
- Many elections, one shared island
- Standalone parties, created once and reused in elections, each with a leader, members in a ranking you can reorder, colour, a short slogan (up to 48 characters), a key policy commitment (up to 140 characters), party swing towards each other party and towards independents as a group, an ideology you choose when you make the party, and a leader likeability rating from Very disliked to Very liked (Neutral by default). A liked leader makes the whole party more electable with every islander, not only party members, and helps the leader most; a disliked leader drags the party down the same way. The Edit party card groups these fields into Identity, Leadership, Platform, People and Relationships sections, and its layout follows the card width so it stays readable from phone to wide desktop. Party members still always put their own party first
- Single or Multiple leadership: show one current leader, or up to 3, one per office title
- Transfer and Retire for office holders and government roles: retiring the occupier leaves the office or seat vacant and the title reusable; a vacant Prime Minister role is filled by appointment
- History of officials (MNN Archive), with per-official notes
- Mii News bulletin style results and shareable candidate lineup and results images
- TomodachiShare Mii portraits, see below
- Demo island to try it instantly
- Save, load and share in plain words, no jargon
- Mobile friendly, big buttons, hand-drawn pictures only

## Layout

The layout uses [Pico CSS](https://picocss.com) v2, a lightweight CSS library with no build step. It provides the grid and form system the page is built on: Pico's `.grid` class for equal columns, and its consistent form controls.

On wide screens the page has a sidebar on the left and the content on the right. The sidebar holds Save data, Load data and Clear data, Appearance (Light, Dark or System) and Leadership (Single leader or Multiple leaders). On mobile the sidebar becomes a slide-in drawer, opened from the hamburger button in the slim sticky top bar. The Political Dream look (pale green and white, rounded pills, big green primary button) is theme overrides in `styles.css` and `app.css` on top of Pico, not a fight with it.

The main page has a stats card (island name, residents, elections, referendums, first used, the current leader and the current government), nav cards for Manage islanders, Manage parties, Manage officials and History of officials, and the Elections, Referendums and MNN Polling lists. The election page has cards for Race type, Candidates, Parties, Votes and Count.

MNN Polling previews how an uncounted single-office election, government election or referendum could turn out. A slider chooses what share of islanders MNN polls, from 10% to 70% in 10% steps; polling more than 70% would give away the result, so 70% is the cap. MNN samples that share of the eligible voters at random (within each seat for a government election) and runs the usual voting model for them, then reports first-preference shares and a projected winner, projected seats and whether a majority or coalition is likely, or sampled Yes and No shares. A poll is a simulation only and never changes the real votes, results, offices or history. In a sampled count, candidates tied for elimination that first preferences cannot separate are eliminated by lot, as in a real count, so several candidates with no sampled first preferences do not stop the projection; only a tied final two is too close to call. Each poll is saved to polling history in the save file as a snapshot, with its date, sample, shares and projection, so sentiment can be followed over time: a Polling history entry on the main page opens its own MNN page, with the studio masthead and red MNN Polling Desk banner like the MNN results pages, formatted like a polling aggregator: headline cards for each party's latest recorded share with its logo, change since the previous recorded poll and the vote it came from, an item selector switching a trend line chart of party share over successive polls (series colours are adjusted for the light or dark card so white and near-black parties stay visible; the same chart-safe adjustment covers count reveal and results bars, parliament segments and seat dots, history donuts, swatches, bands, winner name text and share image bars, while party logos and full-colour leader cards keep the exact colour with contrasting ink) (Yes and No lines for referendums, latest seat projection as parliament dots and a stacked bar for governments) with a legend and a chart data table, and compact saved-poll rows with date, sample and leading outcome. Saved polls stay as snapshots even if the polled item is later deleted, and individual polls or the whole history can be deleted with inline confirmation. Counted items cannot be polled. Clicking Selected on the chosen item collapses the polling panel back to the list. Polling again draws a new sample, and smaller samples are less reliable. Independents in polling are identified by candidate name, as Independent (Name), in the latest lean cards, trend chart, legend, chart data, seat projections and saved poll rows, so two independents are never two identical cards. The polling info tooltip reminds users to refresh the candidates before polling if party rankings, membership, names, ideology, swing or leader likeability have changed in Manage parties, with Fill seats from party rankings for government elections or re-picking parties for single-office elections. The MNN reporter on a counted result is chosen once and stored on the result, so the byline stays the same across reopening, rerendering, save and load, and sharing.

Pico is loaded from the jsDelivr CDN in `index.html`:

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@picocss/pico@2/css/pico.min.css">
```

**Offline:** if the CDN is unavailable, the site still works. `styles.css` re-declares the same `.grid` and `.cols-2`, `.cols-3`, `.cols-4` utilities and the same form styling, so the layout is identical without Pico. Only Pico's finer form polish is lost. The hand-coded SVG icons and the count logic do not depend on Pico at all.

## TomodachiShare portraits

Add a Tomodachi Share Mii URL to a resident and the app uses it as that resident's portrait image, falling back to the drawn Micah portrait if it will not load. There is no "View on TomodachiShare" link anywhere in the app.

Honest limit: TomodachiShare has no public API, so the site can't pull a design from a page link. A direct picture link works. The app shows that picture instead of the drawn face, and falls back to the drawn face if it won't load.

## Saving your island

Save data downloads a backup file of your island. Load data replaces your island with a saved file after asking first, and Clear data deletes everything on this device. Clearing first downloads an automatic backup of your current island, so nothing is lost by accident. Loading and trying the demo do not download a backup, so use Save data first if you want to keep a copy. You can also rename your island, and switch Appearance between Light, Dark and System.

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
| `core.js` | The pure voting and ideology logic, shared with the tests |
| `app.js` | The app itself: pages, forms and saving |
| `.htaccess` | Apache settings |
| `.nojekyll` | Tells GitHub Pages not to use Jekyll |

## Credits

**Made for Fans of Tomodachi Life**

This site was built together with Muse.

- [GitHub](https://github.com/sjlua) · [sjlua.dev](https://sjlua.dev) · [Threads](https://www.threads.com/@sjlua.dev)

## Fan-made

A fan-made tool, made for fun. Tomodachi Life: Living the Dream, Mii and Nintendo Switch are trademarks of Nintendo. No affiliation or endorsement. All pictures are hand-drawn in code. There is no logo image. No photos, no AI pictures, no Nintendo art.

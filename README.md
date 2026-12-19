# The Political Dream

**Run an election with 2 or more candidates, or a President and government election, among your own island Miis, using Australian preferential voting.**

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
2. **Run elections.** New elections are created from the Elections list with the + button. Choose a single office or a President and government election. Single-office elections default to 4 candidates. On the election page you can add or remove candidate slots, with at least 2 candidates and no maximum. A field of more than 8 candidates shows a note that ranking everyone by hand will take a while. Your islanders stay the same; each election has its own candidates, parties, votes and winner.
3. **Set up each election.** The election page has cards for Race type, Candidates, Votes and Count. Race type sets the winner title, such as Mayor, President, Leader or Captain. The Candidates card holds the party candidate cards, each header stacking its slot label, candidate name and party name so long names wrap cleanly on a phone, with Add a candidate after the last card so setup flows downward. A President and government election asks what the leader of the island should be called, defaults to President, and the winner then forms a government and chooses a cabinet.
4. **Rank them.** Every islander votes. In Generate mode the app generates draft votes mainly from ideology, so voters favour candidates close to their own outlook, plus personality family, party membership, leader likeability and party swing, with randomness so voters do not all vote alike. Party members always put their own party first. In Manual mode you rank by hand. "Generate draft votes" regenerates the draft votes at any time.
5. **Count the votes** and see who wins, then run another election whenever you like.

## How voting works

Rank every candidate from favourite to least favourite. A candidate needs more than half the counted votes to win. If nobody has it, the lowest candidate drops out and their votes move to each voter's next choice, then count again.

**Ties:** if candidates tie for last, the one with the fewest first preferences drops out. If first preferences are tied too, one of the tied candidates is eliminated by lot, and the count notes name the tied candidates and who went. There is no look-back to earlier rounds. You only choose when the final two candidates are tied on votes and first preferences. The final head-to-head between the last two is always shown. The timed count reveal shows each round, lot eliminations included; Skip to the result lands on the result, or on the final-two tie decision when there is one. Older saved eliminate choices for non-final rounds are ignored on a recount, and results already counted stay as recorded until then.

## President and government elections

A President and government election is one preferential vote for the island leader, exactly like a single-office election: party leaders and independents stand as candidates, every islander ranks them, and the same tie rule applies. The winner is the leader-elect. The election page asks what the leader of the island should be called, with President as the default title, and the chosen title is used through formation, Manage government, polling and results.

Counting the votes does not form a government by itself, and a President-elect does not replace the sitting government. After the count, the formation screen asks who forms the government: the President's party (or the President as an independent) is always in, and you can tick other parties or independents who stood to build a coalition. Governing alone is the default, and there is no majority or vote-share requirement, so the choice is always yours.

Then you build the cabinet: 1 to 8 portfolios, starting with four. Name each portfolio yourself, with suggestions mixing the realistic (Deputy President, Treasurer, Minister for Health) and the whimsical (Minister for Beaches, Minister for Snacks, Minister for Naps), and pick a minister for each. Any islander can be a minister except the President; ministers from outside the coalition are allowed and flagged. The minister picker lists governing-party members first, in party ranking order, then everyone else. One person holds one portfolio, and portfolio names must be different.

The MNN results page announces the new ministry as its centrepiece: the President largest, then a cabinet card for every portfolio with the minister's portrait, party and portfolio, above the full vote statistics: formal and informal votes, ballots cast and turnout, first preferences, two-candidate preferred, with preference distribution continuing after a majority so it is always shown, and the round-by-round count with majority and tie notes, the same as a single-office election. Before the government is formed, the headline only calls the winner President-elect and the cabinet is shown as to be announced, so formation is never claimed early. The share image includes the ministry too, with slogans, key policies and other key information wrapped in full and the image height fitted to its content, so nothing is cut off.

The current government shows first on the main page, before elected offices and appointed officials. Manage officials opens with the current government, and its summary distinguishes the government in office from any single offices: the President, the governing party or coalition, and every portfolio and minister. A portfolio can be renamed there; Manage government and History use the new name, while the result report keeps the name it was announced with. The President can be transferred to another member of their party, and an independent President cannot transfer. A minister who retires leaves their portfolio vacant until you appoint a replacement, and a retired President leaves the role vacant until a member of a governing party is appointed; the government stays in office either way. You can also dissolve the government early: the President and every minister leave office, the history stays, and you can run a new election whenever you like. Forming a new government replaces the old one.

The History of officials records every government, its President terms (with notes), who held each portfolio, and whether it is current, dissolved or replaced. Offices ended with End role move to an Archived offices subsection at the bottom of History, hidden until you open it; History at a glance still counts them. A specific independent is named as Independent (Name) wherever they govern or stand, including coalition banners, Manage government, results, election rows, History and share images, so two independents are never merged or confused; generic references to independents as a group stay generic. History at a glance puts Governments before Offices: office holders, offices, elected office terms, appointed terms and the longest-serving office holder, as a summary strip with portrait longest-serving highlights, elected and appointed terms as separate party bar breakdowns, and how terms ended as one quiet line; there is no personality family graph; and, once a government has formed, governments formed, Presidents, President terms and the longest-serving President, with charts for cabinet portfolios held by party (the announced cabinet in formed governments, each independent named), alone and coalition governments as bars, and how governments ended as a quiet line. Deleting a President and government election removes its government and history entries too, with a warning first. History also has a term timeline putting governments, office terms (appointed and archived labelled) and counted referendums on one horizontal axis; selecting an entry shows its dates and detail, and the chart scrolls sideways inside its card on phones.

Manage officials can also appoint an official to a position such as Governor or Chief Justice: choose the title and the person, and their party or Independent (Name) affiliation is recorded with the appointment. Appointed officials sit beside elected offices with Active and Appointed badges grouped beside the title, profile and detail balanced across the card, and Rename, Transfer and Retire in one compact bottom action row, with a clear Appointed badge, can be retired, transferred to another islander, renamed or ended like elected offices, and appear in History marked Appointed, never as elected. A later counted election for the same title supersedes the appointment, appointing over a vacant elected office fills it until an election, and a title with a current holder cannot be appointed over. On the main page, single-leader display shows the most recent current official with Appointed in the detail line when they were appointed, and multiple-leader display shows every current official with Appointed beside the title. Results show electoral swing against the previous counted election of the same type: the same office title for single offices, and the previous President and government election for a government. First-preference share change is shown per party or Independent (Name) in percentage points, with two-candidate-preferred swing where the same final two stood, new parties labelled New and departed parties labelled Did not stand. A converted seat government has no single presidential vote, so no presidential swing is invented from its seat votes. Referendum results show Yes and No swing only against a previous counted referendum on the same question. Electoral swing is separate from party relationship swing settings, and appears in the vote statistics and share image.

Manage parties has no separate Independents section. In the party form member list, a party member shows name, personality and party affiliation, while an unaffiliated islander shows only name and personality with no Independent text and no blank third line; the party leader selector follows the same blank-affiliation rule. Specific independents elsewhere, such as results, coalition, polling and history, are still named Independent (Name).

Older saves with government seat elections convert on load: a formed government keeps its President, coalition, counted and formed dates, and its seat winners become the cabinet with portfolios named from their seats; a counted election with no government formed becomes a President-elect ready to form a government; an uncounted one becomes a President and government election with the same parties standing and votes starting fresh. The original seat counts are preserved and shown in full under the ministry as Original seat vote statistics, with no presidential votes invented. Saved seat polls stay in polling history as snapshots with their party shares and outcome text.

## Elections and results

The **Elections** list on the main page lists every election, most recent first, with its candidate count and date. A counted election converted from the old seat system shows its converted seat context instead of a candidate count, because there was no single presidential field. A counted election shows its winner and a "See results" button; an unrun one shows "Not run yet" and an Edit button. Deleting an election never deletes your islanders.

A counted election can be edited from the Elections list. Editing clears its stored result first, with a warning, so the count starts fresh. Elections can be deleted from Manage elections or from the election or results pages, with a confirmation.

After a count, **See results** opens an MNN-styled results page for that election: the winner marked Elected, first preferences with votes and share, a two-candidate-preferred bar (distribution continues after a majority winner is decided, so the final two is always shown), the round-by-round distribution, and a preference flow line per candidate.

**Swing:** if a candidate also ran in an earlier counted election, the table shows the change in their first-preference share, in percentage points, against the most recent such election, with that election named. Candidates who have never run in an earlier counted election are marked New. Swing uses shares, not raw votes, so it stays fair when elections have different numbers of voters.

## Features

- 2 or more candidates, with no maximum and a winner title you choose; add or remove candidate slots on the election page
- President and government elections: one preferential vote for President, then you choose the coalition and build a cabinet of 1 to 8 portfolios, announced as the MNN ministry centrepiece, with transfer, retire, appoint, rename and dissolve for the government in office
- Preferential count, round by round, with bar charts
- Tie-break by first preferences, then your choice
- Final head-to-head, always shown
- Many elections, one shared island
- Standalone parties, created once and reused in elections, each with a leader, members in a ranking you can reorder (moving a member to rank 1 makes them leader, and moving the leader down hands leadership to the new rank 1), colour, a short slogan (up to 48 characters), a key policy commitment (up to 140 characters), party swing towards each other party and towards independents as a group, an ideology you choose when you make the party, and a leader likeability rating from Very disliked to Very liked (Neutral by default). A liked leader makes the whole party more electable with every islander, not only party members, and helps the leader most; a disliked leader drags the party down the same way. The Edit party card groups these fields into Identity, Leadership, Platform, People and Relationships sections, and its layout follows the card width so it stays readable from phone to wide desktop. Party members still always put their own party first
- Single or Multiple leadership: show one current leader, or up to 3, one per office title
- Transfer and Retire for office holders and government roles: retiring the occupier leaves the office or portfolio vacant and the title reusable; vacant President and portfolio roles are filled by appointment
- History of officials (MNN Archive), with per-official notes
- Mii News bulletin style results and shareable candidate lineup and results images
- TomodachiShare Mii portraits, see below
- Demo island to try it instantly
- Save, load and share in plain words, no jargon
- Mobile friendly, big buttons, hand-drawn pictures only. On phones, election, referendum and polling cards stack with the title and details full width, then the winner and result button underneath, so text never squeezes into a narrow column

## Layout

The layout uses [Pico CSS](https://picocss.com) v2, a lightweight CSS library with no build step. It provides the grid and form system the page is built on: Pico's `.grid` class for equal columns, and its consistent form controls.

On wide screens the page has a sidebar on the left and the content on the right. The sidebar holds Save data, Load data and Clear data, Appearance (Light, Dark or System) and Leadership (Single leader or Multiple leaders). On mobile the sidebar becomes a slide-in drawer, opened from the hamburger button in the slim sticky top bar. The Political Dream look (pale green and white, rounded pills, big green primary button) is theme overrides in `styles.css` and `app.css` on top of Pico, not a fight with it.

The main page has a stats card (island name, residents, elections, referendums, first used, the current leader and the current government), nav cards for Manage islanders, Manage parties, Manage officials and History of officials, and the Elections, Referendums and MNN Polling lists. Info tooltips beside Elections, each election type in the creator, Referendums, election and referendum setup, and results briefly explain preferential counting, forming a government and cabinet, and Yes or No referendum rules without adding paragraphs to the page. The election page has cards for Race type, Candidates, Votes and Count.

MNN Polling previews how an uncounted single-office election, President and government election or referendum could turn out. A slider chooses what share of islanders MNN polls, from 10% to 70% in 10% steps; polling more than 70% would give away the result, so 70% is the cap. MNN samples that share of the islanders at random and runs the usual voting model for them, then reports first-preference shares and a projected winner or projected leader, or sampled Yes and No shares. A poll is a simulation only and never changes the real votes, results, offices or history. In a sampled count, candidates tied for elimination that first preferences cannot separate are eliminated by lot, as in a real count, so several candidates with no sampled first preferences do not stop the projection; only a tied final two is too close to call. Each poll is saved to polling history in the save file as a snapshot, with its date, sample, shares and projection, so sentiment can be followed over time: a Polling history entry on the main page opens its own MNN page, with the studio masthead and red MNN Polling Desk banner like the MNN results pages, formatted like a polling aggregator: headline cards for each party's latest recorded share with its logo, change since the previous recorded poll and the vote it came from, an election tab rail at the top of the page (one tab per polled vote with a poll-count badge, scrolling sideways when there are many, kind and latest date in a summary line under the rail) switching everything below it to that vote only, with an edge-to-edge trend line chart of party first-preference share over successive polls (the chart reserves room for its longest end label, so a share such as 20.8% never clips its percent sign at the card edge) (the projected winner is decided after preferences are distributed, so it can differ from the first-preference leader, and saved rows say Projected winner rather than ahead, with a two-candidate-preferred graph below it showing each poll's final two after preferences are distributed; new polls record the final two, older polls without that record are labelled as not recorded rather than reconstructed, and there is no polling average) (series colours are adjusted for the light or dark card so white and near-black parties stay visible; the same chart-safe adjustment covers count reveal and results bars, ministry cards, history bars, swatches, bands, winner name text and share image bars, while party logos and full-colour leader cards keep the exact colour with contrasting ink) (Yes and No lines for referendums and a stacked bar) with a legend and a chart data table, and compact saved-poll rows with date, sample and projected outcome. Saved polls stay as snapshots even if the polled item, a party or a candidate is later removed, renamed or recoloured: earlier polls keep their recorded party name, colour, logo, candidate, share and outcome, later polls show the new field, trend lines break where a party was absent, hovering, tapping or keyboard-focusing a trend point shows its exact recorded percentage to one decimal place with the poll date, sample and election name, and a party missing from the latest poll is labelled as last recorded rather than current. Deleting a party from Manage parties leaves its uncounted election slot standing with its last details, so later polls keep recording that party snapshot instead of relabelling the candidate as an independent. Saved polls also stay if the polled item is later deleted, and individual polls, all polling for the selected election or referendum from the bottom of its panel, or the whole history can be deleted with inline confirmation. Counted items cannot be polled. Clicking Selected on the chosen item collapses the polling panel back to the list. Polling again draws a new sample, and smaller samples are less reliable. Independents in polling are identified by candidate name, as Independent (Name), in the latest lean cards, trend chart, legend, chart data and saved poll rows, so two independents are never two identical cards. Party details in an uncounted election stay live from Manage parties, including names, colours, logos, leaders, member ranking, slogans, key policies, ideology, leader likeability and swing, so polling always uses current party information without removing and re-adding a party. A slot candidate follows the party leader unless a non-leader candidate was explicitly chosen in the election. Counting locks the party details as counted; deleting a party leaves an uncounted slot with its last party details and a note in its card. The MNN reporter on a counted result is chosen once and stored on the result, so the byline stays the same across reopening, rerendering, save and load, and sharing. Manage parties holds the per-party leader likeability and swing cards below the party list, one card per party with leader, likeability scale, latest share and change, and swing toward every other party and Independents (all), showing association only and never claiming a liked leader caused a share; there is no scatter graph and no duplicate in the polling section. Swing rows follow the card width: narrow cards stack the party name full width with the bar and value label below it, so names wrap at word boundaries instead of breaking mid-word in a squeezed column. Each counted election result has a policy tracker for the winning party's key policy as counted in that election, with Not started, In progress, Delivered and Broken statuses stored per election, surviving party edits and deletion; a recorded status also appears on the share image. Once a government is dissolved or replaced, or an office term ends by retirement or replacement, its tracked policy and final status also appear in History, on the government card or office exhibit and in the term timeline detail, where the status can still be corrected; a current government or office keeps its tracker on the results page only.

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

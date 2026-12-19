# The Political Dream

**Run preferential elections among your own island Miis, form a government, and follow the politics over time.**

[![Live site](https://img.shields.io/badge/Live%20site-sjlua.github.io-2ea44f)](https://sjlua.github.io/tomodachi-life-the-political-dream/)
[![GitHub Pages](https://img.shields.io/badge/Hosted%20on-GitHub%20Pages-181717?logo=github)](https://github.com/sjlua/tomodachi-life-the-political-dream)
[![Static site](https://img.shields.io/badge/Static%20site-No%20backend-ff7a1a)](https://github.com/sjlua/tomodachi-life-the-political-dream)

The Political Dream is a fan-made web tool for Tomodachi Life players. The game has no parties, elections or voting, so this site runs them for you: build an island of Miis, create parties, hold single-office and President and government elections using Australian preferential voting, poll the island with MNN, and keep a history of every government, office and referendum.

No account. No install. Your island is saved on your device only.

**[Try it live](https://sjlua.github.io/tomodachi-life-the-political-dream/)**

![The Political Dream main page on desktop, showing Demo Island, the current government and the elections list](docs/images/main-desktop.svg)

*The main page: island stats, the current government first, then islanders, parties, officials, History, elections, referendums and MNN Polling. Screenshots use the built-in demo island.*

## Contents

- [Quick start](#quick-start)
- [Features](#features)
- [How voting works](#how-voting-works)
- [MNN Polling](#mnn-polling)
- [History and policy tracking](#history-and-policy-tracking)
- [Screenshots](#screenshots)
- [Save data and privacy](#save-data-and-privacy)
- [Run it yourself](#run-it-yourself)
- [Project structure](#project-structure)
- [Development](#development)
- [Accessibility and design rules](#accessibility-and-design-rules)
- [Limitations](#limitations)
- [Contributing](#contributing)
- [Credits and fan-made note](#credits-and-fan-made-note)

## Quick start

1. Open the [live site](https://sjlua.github.io/tomodachi-life-the-political-dream/).
2. Tap **Try a demo election** to explore Demo Island straight away, or set up your own island in the two-step wizard: island name, starting candidate count, then your islanders.
3. Create parties in **Manage parties**, then run an election from the **Elections** list.
4. Use **Save data** in the sidebar to download a backup file of your island.

## Features

### Islanders and parties

- **Onboarding and demo island.** A two-step setup wizard, a built-in demo island with a counted presidential election, a government, an unrun election and a referendum, and loading from a saved file.
- **Islanders.** Name and personality are the only required fields. Personalities group into four families: Confident, Energetic, Easy-going and Reserved. Each islander also has an ideology on a five-point Progressive to Traditional scale, generated from their personality with room for surprises, and editable later. Twin names are fine.
- **Parties.** Create a party once and reuse it in every election. Each party has a colour, a logo from 96 emblems, a short slogan (up to 48 characters), a key policy commitment (up to 140 characters), an ideology, a leader, members in a ranking you can reorder, and relationship swing toward every other party and toward independents as a group. Moving a member to rank 1 makes them leader.
- **Leader likeability.** A five-point scale from Very disliked to Very liked, Neutral by default. A liked leader makes the whole party more electable with every islander, and helps the leader most. Manage parties shows one card per party with the leader, likeability, latest polling share and swing bars, so you can see how leaders sit beside party performance.
- **Live party sync.** Party details in an uncounted election stay live from Manage parties, including names, colours, logos, leaders, ranking, slogans, key policies, ideology, likeability and swing. No removing and re-adding a party to refresh it. Counting locks the details as counted.

### Elections

- **Single-office elections.** Elect a Mayor, President, Captain or any title you choose. At least 2 candidates, no maximum.
- **President and government elections.** One preferential vote elects the island leader. You then choose the coalition, with no majority requirement, and build a cabinet of 1 to 8 portfolios, from Deputy President and Treasurer to Minister for Beaches and Minister for Naps. Any islander except the President can be a minister, and ministers from outside the coalition are flagged, not blocked.
- **Generated or manual votes.** Generated ballots weigh ideology, personality family, party membership, leader likeability and party swing, with randomness so islanders do not all vote alike. Party members always put their own party first. Manual mode lets you rank every ballot by hand.
- **MNN results pages.** Results are reported as Mii News Network stories: headline, reporter byline, the new ministry as the centrepiece for governments, first preferences, two-candidate-preferred, preference flow, round by round count, electoral swing against the previous comparable election, and ballot insights. A specific independent is always named Independent (Name), so two independents are never merged.
- **Share images.** Candidate lineups and results export as images with key text wrapped in full, never cut off.
- **Counted elections are locked.** A counted result stays exactly as recorded. Regenerating votes asks first and clears the result.

### Referendums

- Yes or No questions, with each party taking a Yes, Maybe or No stance.
- Generated votes follow party stances with variation. Manual mode is one toggle per islander.
- Simple majority decides. A tie means the motion does not pass.
- Referendums are for the record: they create, change and end no office or government.

### Officials and government

- **Manage officials** lists the current government first, then elected offices and appointed officials.
- **Appointed positions.** Appoint an official to a role such as Governor or Chief Justice without an election. Appointed officials carry an Appointed badge, appear in History marked as appointed, and a later counted election for the same title supersedes the appointment.
- Retire, transfer, rename and end roles. Retiring is for the occupier, not the title: the term ends, the office sits vacant, and the title stays usable.
- Governments stay in office until dissolved or replaced. Ministers can retire and be replaced, portfolios can be renamed, and the President can transfer within their party.

## How voting works

Every islander ranks every candidate from favourite to least favourite. A candidate needs more than half the counted votes to win. If nobody has it, the lowest candidate drops out and their votes move to each voter's next choice, then the count runs again. Distribution continues to a final two, so the two-candidate-preferred result is always shown.

**Ties:** first preferences break a tie for last place. If first preferences are tied too, one of the tied candidates is eliminated by lot, and the count notes name the tied candidates and who went. You only step in when the final two candidates are tied on votes and first preferences. In a real count the lot is seeded from the ballots, so recounting the same votes eliminates the same candidates.

## MNN Polling

MNN Polling previews how an uncounted election or referendum could turn out, without touching the real votes.

- A slider chooses what share of islanders MNN polls, from 10% to 70% in 10% steps. Polling more than 70% would give away the result, so 70% is the cap.
- Each poll samples that share of islanders at random and runs the usual voting model for the sample only.
- Every poll is saved as a snapshot, so sentiment can be followed over time. Saved polls are historical records: removing, renaming or recolouring a party never rewrites earlier polls, later polls show the new field, and trend lines break where a party was absent.
- Polling history shows one vote at a time, with latest party lean cards, a first-preference trend graph, and a two-candidate-preferred graph below it showing each poll's final two after preferences are distributed.
- The graph lines show first preferences. The projected winner is decided after preferences are distributed, so it can differ from the first-preference leader, and the page names both when they differ.
- Hovering, tapping or keyboard-focusing any graph point shows the exact recorded percentage, poll date, sample size and election name.
- Older polls recorded before two-candidate-preferred snapshots existed are labelled as not recorded rather than reconstructed.

![MNN Polling history graphs showing first-preference sentiment over time with the two-candidate-preferred graph below](docs/images/polling-graphs.svg)

*MNN Polling history: first preferences on top, two-candidate-preferred below. Small samples swing hard, which is the point of the 70% cap.*

## History and policy tracking

- **History of officials** is an MNN Archive: portrait-led exhibits for every government and office term, summary statistics, party breakdowns, longest-serving highlights, and archived offices tucked into their own section.
- **Term timeline.** Governments, office terms and counted referendums on one horizontal axis. Select an entry for its dates and detail.
- **Policy tracker.** Each counted election result tracks the winning party's key policy as counted in that election, with Not started, In progress, Delivered and Broken statuses. Policies belong to an election, not to a party forever: party edits and deletion do not move a recorded policy.
- Once a government is dissolved or replaced, or an office term ends, its tracked policy and final status also appear in History, where the status can still be corrected.

![History term timeline showing governments, offices and referendums on one axis](docs/images/history-timeline.svg)

*The History term timeline, with the current government below it.*

## Screenshots

![MNN results page announcing the new ministry, with President and cabinet cards](docs/images/results-ministry.svg)

*The ministry announcement: President first, then a card for every portfolio, including Independent (Priya) as Treasurer.*

![Manage parties leader likeability and swing cards](docs/images/manage-parties.svg)

*Leader likeability and swing cards in Manage parties. Association only: a liked leader beside a high share does not prove the leader caused it.*

<p align="center">
  <img src="docs/images/main-phone.svg" alt="The Political Dream main page on a phone, showing Demo Island, the current government and manage cards" width="360">
</p>

<p align="center"><em>The main page on a phone. Cards stack full width, and tap targets stay at least 44px.</em></p>

## Save data and privacy

- Your island lives in your browser's local storage on this device only. There is no account, no backend and no sync.
- **Save data** downloads a backup file. **Load data** replaces your island with a saved file after asking first. **Clear data** deletes everything on this device, and downloads an automatic backup first so nothing is lost by accident.
- Loading and trying the demo do not download a backup, so use Save data first if you want to keep a copy.
- Appearance can be Light, Dark or System. Party colours are adjusted for contrast in charts, bars and text so white parties stay visible in light mode and dark parties stay visible in dark mode, while logos keep their exact colour.

## Run it yourself

The site is plain static files with no build step. It works from a local file, GitHub Pages, or any static host.

### Local

```bash
git clone https://github.com/sjlua/tomodachi-life-the-political-dream.git
cd tomodachi-life-the-political-dream
python3 -m http.server
```

Then open <http://localhost:8000>. Opening `index.html` directly from disk also works.

### GitHub Pages

1. Push the files to a repository.
2. Go to Settings, then Pages, choose Deploy from a branch, `main`, `/ (root)`, then Save.
3. Wait a minute, then open your Pages link.

### Apache

Copy `index.html`, `styles.css`, `app.css`, `core.js`, `app.js` and `.htaccess` to your web root. No PHP, Node or database is needed. Do not forget `.htaccess`: it starts with a dot, so it is easy to miss.

Pico CSS v2 and the Fraunces heading font load from CDNs. If a CDN is unavailable the site still works: local styles carry the layout, and headings fall back to Georgia.

## Project structure

| File | What it is |
|---|---|
| `index.html` | Page structure for every screen |
| `styles.css` | Base look, typefaces, spacing tokens, offline layout fallback |
| `app.css` | App-specific styles, charts, cards and responsive layout |
| `core.js` | Pure voting, ideology, colour and history logic, shared with the tests |
| `app.js` | The app itself: pages, forms, polling, saving and share images |
| `DESIGN.md` | Design rules traced to real corrections, read before changing the interface |
| `docs/images/` | README screenshots and mockups, captured from the demo island |
| `.htaccess` | Apache settings |
| `.nojekyll` | Tells GitHub Pages not to use Jekyll |

## Development

- No build step and no dependencies to install. Edit the files, reload the page.
- Asset links in `index.html` carry version queries such as `app.css?v=155`. Bump the version when you change a file so browsers and GitHub Pages pick up the new copy instead of a cached one.
- Pure logic lives in `core.js` and is exposed to Node for tests. Behaviour suites run with jsdom and Node, covering counting, ties, polling snapshots, save and load round trips, cabinet formation, History, contrast-safe colours and layout rules.
- Verify interface changes by rendered measurement at phone, tablet and desktop widths in light and dark, not by screenshot alone. A screenshot can show a stale cached stylesheet.
- Test save migrations against realistic save shapes, through repeated load and save cycles. Historical snapshots, such as saved polls and counted results, must stay exactly as recorded.

## Accessibility and design rules

- WCAG contrast is followed, including for user-chosen party colours in charts and text.
- Touch targets are at least 44px, focus rings stay visible, tooltips work by hover, tap and keyboard, and chart points are focusable with exact values.
- No native browser dialogs. Confirmations use in-page dialogs and inline confirmations.
- Text wraps instead of cutting off, including long names, policies and share images. Names never break mid-word in a squeezed column.
- Plain Australian English, graphs and iconography over slabs of text, explanations in tooltips.
- No emojis and no em dashes in site files. Icons are hand-coded SVG.
- Headings are Fraunces with Georgia fallback. Body text is Arial Rounded with system sans fallbacks.

See [DESIGN.md](DESIGN.md) for the full rule set and where each rule came from.

## Limitations

- Local only: no logins, no cloud sync, and clearing browser storage deletes your island unless you saved a backup file.
- Generated votes are a playful model, not a prediction. Small islands and small poll samples swing hard.
- TomodachiShare has no public API, so a direct picture link works as a resident portrait, but a page link cannot be pulled in automatically. Portraits fall back to a drawn face if an image will not load.
- Older saves from the retired seat-election system convert on load: seat winners become the cabinet, original seat statistics are preserved, and no presidential votes are invented.

## Contributing

Issues and pull requests are welcome. Before changing the interface, read [DESIGN.md](DESIGN.md), keep the no emojis and no em dashes rules, bump asset versions, and check your change rendered at phone and desktop widths in light and dark. Save-format changes need a load and save round-trip check so existing islands and historical snapshots survive.

There is no licence file in this repository yet, so the code is not offered under an open-source licence. Ask before reusing it beyond personal use.

## Credits and fan-made note

Made by Sean for Tomodachi Life fans, built together with Muse.

- [GitHub](https://github.com/sjlua)
- [sjlua.dev](https://sjlua.dev)
- [Threads](https://www.threads.com/@sjlua.dev)

A fan-made tool, made for fun. Tomodachi Life: Living the Dream, Mii and Nintendo Switch are trademarks of Nintendo. No affiliation or endorsement. Pictures are hand-drawn in code. No Nintendo art.

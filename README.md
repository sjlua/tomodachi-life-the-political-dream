# The Political Dream

**Create parties, shape votes and run Australian-style preferential elections for your Tomodachi Life: Living the Dream islanders.**

[![Live site](https://img.shields.io/badge/Live%20site-sjlua.github.io-2ea44f)](https://sjlua.github.io/tomodachi-life-the-political-dream/)
[![GitHub Pages](https://img.shields.io/badge/Hosted%20on-GitHub%20Pages-181717?logo=github)](https://github.com/sjlua/tomodachi-life-the-political-dream)
[![Static site](https://img.shields.io/badge/Static%20site-No%20backend-ff7a1a)](https://github.com/sjlua/tomodachi-life-the-political-dream)

The former beta experience is now the stable app at the site root; there is no separate `/beta` build. Tomodachi Life has no parties, elections or voting, so this fan-made tool lets you create your own island election.

## Try it

**[Open The Political Dream](https://sjlua.github.io/tomodachi-life-the-political-dream/)**

No account or install required. Start with the demo island, or set up your own island and residents.

## Create an election

1. Name your island and add residents with their personalities.
2. Choose between 2 and 8 candidates. Give each candidate a party, emblem, colour, slogan and policy.
3. Generate votes from residents' personalities, or edit each ranking manually. **Generate draft votes** fills in a starting set that you can change.
4. Count the votes, resolve any unresolved tie, and see the winner and round-by-round transfers.
5. Create more elections using the same island residents; each election keeps its own candidates, parties, votes and result.

Generated votes include randomness, so the same personality mix does not make every election identical. All votes can be reviewed and edited before the count.

## Preferential voting

Voters rank every candidate from favourite to least favourite. A candidate needs more than half of formal votes to win. If nobody has a majority, the lowest candidate is eliminated and their votes transfer to each voter's next choice still in the count.

The count reveals each round with vote bars and totals. It always includes the final head-to-head between the last two candidates. When candidates tie for fewest votes, first preferences break the tie if possible; otherwise the count pauses so you can choose who to eliminate. A tied final head-to-head lets you choose the winner.

## Results and sharing

Each completed election has an MNN results report with first preferences, the final head-to-head, round-by-round results, preference flows, swing where comparable past results exist, and ballot insights such as preferences that transferred to the winner.

Generate and share a social-ready image of the election report. A separate candidate-lineup image is available once every candidate is selected. Images are created in the browser and can be shared where supported or downloaded.

## Features

- 2–8 candidates and customizable winner titles
- Party editor with selectable colours, logos and member lists
- Automatic votes with personality-based preferences and randomness
- Manual ballot editing and editable generated draft votes
- Timed preferential count with progressive bar-chart reveals
- Multiple elections sharing one island and resident list
- MNN results reports and shareable result/lineup images
- 30 island flag designs and 30 party logo designs
- Light, dark and system appearance options
- Save and load island data as a JSON file

## Data and privacy

The app is static and has no account or backend. Island and election data is stored in this browser on this device. Use **Save data** to download a backup and **Load data** to restore one. Browser storage is not shared across devices or private windows.

The page loads Pico CSS and fonts from CDNs. Generated resident portraits and optional shared Mii images may also load from external image services.

## Run locally

```bash
git clone https://github.com/sjlua/tomodachi-life-the-political-dream.git
cd tomodachi-life-the-political-dream
python3 -m http.server
```

Open <http://localhost:8000>.

## Host the static site

For GitHub Pages, choose **Settings → Pages → Deploy from a branch**, select `main` and `/(root)`, then save. No build step, server-side runtime or database is required.

For Apache, copy the repository files to a web directory and include `.htaccess`.

## Main files

| File | Purpose |
|---|---|
| `index.html` | Stable app page and dialogs |
| `app.js` | Onboarding, residents, parties, elections, counting and results |
| `app.css` | App-specific layout and components |
| `styles.css` | Shared design tokens and base styles |
| `.htaccess` | Apache settings |
| `.nojekyll` | Keeps GitHub Pages from running Jekyll |

## Credits and disclaimer

Made for Tomodachi Life fans by [Sean](https://github.com/sjlua). This fan-made project is not affiliated with or endorsed by Nintendo.

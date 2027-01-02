# The Political Dream

**Run preferential elections among your own island Miis, form a government, and follow the politics over time.**

[![Live site](https://img.shields.io/badge/Live%20site-sjlua.github.io-2ea44f)](https://sjlua.github.io/tomodachi-life-the-political-dream/)
[![Static site](https://img.shields.io/badge/Static%20site-No%20backend-ff7a1a)](https://github.com/sjlua/tomodachi-life-the-political-dream)

Tomodachi Life has no parties, elections or voting. The Political Dream runs them for you: build an island of Miis, create parties, hold elections using Australian preferential voting, poll the island with MNN, and keep a history of every government, office and referendum.

No account. No install. Your island is saved on your device only.

**[Try it live](https://sjlua.github.io/tomodachi-life-the-political-dream/)**

![The Political Dream main page on desktop, showing Demo Island, the current government and the elections list](docs/images/main-desktop.svg)

*The main page. Screenshots use the built-in demo island.*

## Contents

- [Quick start](#quick-start)
- [What you can do](#what-you-can-do)
- [How voting works](#how-voting-works)
- [Screenshots](#screenshots)
- [Save data and privacy](#save-data-and-privacy)
- [Run it yourself](#run-it-yourself)
- [Development](#development)
- [Accessibility](#accessibility)
- [Limitations and licence](#limitations-and-licence)

## Quick start

1. Open the [live site](https://sjlua.github.io/tomodachi-life-the-political-dream/).
2. Tap **Try a demo election** to explore Demo Island, or set up your own island in the two-step wizard.
3. Create parties in **Manage parties**, then run an election from the **Elections** list.
4. Use **Save data** in the sidebar to download a backup of your island.

## What you can do

### Islanders and parties

- Add islanders with a name and personality. Personalities group into Confident, Energetic, Easy-going and Reserved, and each islander has an ideology from Progressive to Traditional. Twin names are fine.
- Create a party once and reuse it in every election. Parties have a colour, logo, short slogan, Presidential Policy and Mayoral Policy, ideology, a Leader, a Deputy Leader, ranked members, and relationship swing toward other parties and independents. The Leader is the party's Presidential candidate and sits at rank 1. The Deputy Leader is its Mayoral candidate and sits at rank 2. A party with only a Leader has no Deputy Leader yet, so its Leader stands for Mayor until another member joins. Moving a member to rank 1 makes them Leader, and moving a member to rank 2 makes them Deputy Leader.
- Leaders and Deputy Leaders each have a likeability rating from Very disliked to Very liked. Presidential elections use the Leader rating and mayoral elections use the Deputy Leader rating (or the Leader rating when there is no Deputy Leader yet). The rating lifts or lowers the whole party in that election, with the extra help going to the role standing. Manage parties shows both ratings beside each party's latest polling share and the preferences flowing to that party in recent polling.
- Party details in an uncounted election stay live from Manage parties. Counting locks the election as counted; regenerate its votes from the results page to run it again. Auto votes refresh when islanders or party membership change in ways that shape voting, while manual and counted votes stay put.

### Elections and government

- **Single-office elections** for a President, Captain or any title you choose. At least 2 candidates, no maximum.
- **Mayoral elections** use a preset for the Mayor, the elected local office beside the island-wide President and government. Earlier single-office Mayor elections count as mayoral history for numbering, swing and office continuity, while a distinct office such as East Mayor stays separate. Nobody holds the Mayor office and a government role at once: a President who becomes Mayor dissolves the government, a minister who becomes Mayor leaves their portfolio, and a Mayor who becomes President or a minister vacates the mayoralty when the government forms or the role is taken. The site asks first whenever an action would vacate the other office. East Mayor, West Mayor and other single offices can still be held beside a government role.
- **President and government elections.** One preferential vote elects the island leader. You then choose the coalition and build a cabinet of 1 to 8 portfolios, from Deputy President and Treasurer to Minister for Beaches and Minister for Naps.
- Candidates in either election type can stand for a party or as an independent. Independent candidates are judged on their own outlook, and each party uses its Independents (all) swing towards them. An independent gets their own seeded colour and logo rather than keeping a party identity, and a colour picked by hand stays put when the candidate changes.
- Votes can be generated from ideology, personality, party membership, likeability, swing and, for President and government elections, sitting-President incumbency, or ranked by hand. Stored generated votes refresh when those inputs change. Party members always put their own party first.
- Results are MNN stories: headline, reporter, ministry announcement, first preferences, two-candidate-preferred, preference flow, round by round count, and swing against the previous comparable election. A specific independent is always named Independent (Name).
- **Referendums** are Yes or No questions with party and ideology Yes, Maybe or No stances. Party members mostly follow their party, while undecided voters lean the way their ideology stands. Results break the vote down by party and by ideology as counted, each row showing its Yes/No split as a bar beside the exact counts, even if a party is later renamed or deleted or a resident who voted is removed. A tie means the motion does not pass, and no office changes.
- **Appointed positions** let you appoint an official without an election, including filling a vacant office under its renamed title. Retire, transfer, rename and end roles from Manage officials, with the current government always listed first. Manage Officials opens with an adaptive chamber: President in the centre with the cabinet in a horseshoe around them, and benches only for the Mayor, Opposition, judicial, elected and appointed offices that exist. Home shows the same setup as a power strip with an overlapping cabinet portrait stack and a flexible offices shelf.
- **Appointment attribution:** the current government appoints, or the President-elect if no government is formed yet, or the island if there is neither. The appointer is named only in the MNN appointment article.
- Chamber background photo by Jan van der Wolf on Pexels, used under the Pexels licence and credited in Manage Officials.
- Candidate lineups and results export as share images, with text wrapped in full.

### MNN Polling

Polling previews an uncounted election or referendum without touching the real votes.

- Choose what share of islanders MNN polls, from 10% to 70%. More than 70% would give away the result, so that is the cap.
- Every poll is saved, so sentiment can be followed over time. Removing or renaming a party never rewrites earlier polls.
- Polling history starts with a small final-result section once the selected vote has been counted. Selecting it opens that election or referendum result, followed by a latest-poll summary, latest lean cards naming the candidate as polled, with the Leader or Deputy Leader role only where the poll recorded it, and one graph at a time. The vote picker sections elections above referendums, latest poll first in each section. A segmented control switches between first preferences and two-candidate-preferred. The projected winner can differ from the first-preference leader, and the page names both. Referendums show Yes and No lean instead of party lean. The two-candidate-preferred graph keeps only the latest final two as current shares, with earlier final-two parties shown as last recorded, and a detail section underneath shows other possible final twos counted from the same sampled ballots.
- Hover, tap or keyboard-focus any graph point for the exact percentage, date and sample size.

### History and policy tracking

- History is an MNN Archive of every government and office term, with portraits, current holders, time-in-office breakdowns by party, longest-serving highlights, a term timeline of governments and offices, with referendums counted during the selected term listed in its detail, including how that leader or office holder voted. A sitting government replaced after an election by different governing parties is marked Lost; if the same governing parties form again it is marked Re-elected, and a government dissolved first stays Dissolved.
- Each counted result tracks the winning party's policy for that election as counted (Presidential Policy, or Mayoral Policy in a Mayor election): Not started, In progress, Delivered or Broken.
- Once a government or office term ends, its tracked policy and final status also appear in History.

## How voting works

Every islander who could vote when the ballots were made ranks every candidate. Ballots cast and turnout keep that electorate, even if islanders join or leave later. A candidate needs more than half the counted votes to win. If nobody has it, the lowest candidate drops out and their votes move to each voter's next choice. Distribution continues to a final two, so the two-candidate-preferred result is always shown.

Ties for last place are broken by first preferences, then by lot, with the count noting who went. You only step in when the final two are tied on votes and first preferences.

## Screenshots

![MNN results page announcing the new ministry, with President and cabinet cards](docs/images/results-ministry.svg)

*The ministry announcement, including Independent (Priya) as Treasurer.*

![MNN Polling history showing the latest poll summary, party lean, first-preference graph and compact Saved Polls timeline](docs/images/polling-graphs.svg)

*MNN Polling history: switch between first preferences and two-candidate-preferred, with Saved Polls as a compact day timeline.*

![History term timeline headlining Maya as President, with the governing parties underneath](docs/images/history-timeline.svg)

*The History term timeline, headlining the President with governing parties underneath.*

![Manage parties likeability and preference flow cards](docs/images/manage-parties.svg)

*Likeability and preference flow cards in Manage parties.*

<p align="center">
  <img src="docs/images/main-phone.svg" alt="The Political Dream main page on a phone, showing Demo Island, the current government and manage cards" width="360">
</p>

<p align="center"><em>The main page on a phone. Cards stack full width, tap targets stay at least 44px.</em></p>

## Save data and privacy

- Your island lives in your browser's local storage on this device only. No account, no backend, no sync.
- **Save data** downloads a versioned backup file. Older backup files still load. **Load data** replaces your island after asking first. **Clear data** deletes everything on this device and downloads an automatic backup first.
- Loading and trying the demo do not download a backup, so save first if you want a copy.
- Appearance can be Light, Dark or System. Segmented choices split their bar into equal segments with centred labels, and sliders share one track, thumb and fill style in both themes. Party colours are adjusted for contrast in charts and text, so white parties stay visible in light mode and dark parties in dark mode.

## Run it yourself

Plain static files, no build step. Works from a local file, GitHub Pages, or any static host.

```bash
git clone https://github.com/sjlua/tomodachi-life-the-political-dream.git
cd tomodachi-life-the-political-dream
python3 -m http.server
```

Then open <http://localhost:8000>, or open `index.html` directly from disk. For GitHub Pages, deploy from the `main` branch, `/ (root)`. For Apache, copy `index.html`, `mnn/`, `css/`, `js/`, `vendor/`, `icons/`, `core.js`, `storage.js`, `domain.js`, `store.js`, `identity.js`, `asset-recovery.js`, `sw.js`, `manifest.webmanifest` and `.htaccess` to your web root. The old `beta/` pages are redirects to the root tool and `mnn/`.

Bootstrap 5.3.9 is vendored in `vendor/bootstrap/`. The Fraunces heading font loads from Google Fonts; if that CDN is unavailable the site still works with Georgia headings.

## Development

| File | What it is |
|---|---|
| `index.html` | Tool shell at the site root |
| `mnn/index.html` | MNN shell: stories, polling desk, live count and History museum |
| `css/tokens.css` | Design tokens for light and dark themes |
| `css/base.css` | Base look, typefaces and spacing |
| `css/components.css` | Tool components and responsive layout |
| `css/mnn.css` | MNN editorial design |
| `vendor/bootstrap/` | Vendored Bootstrap 5.3.9 CSS, JS and licence |
| `core.js` | Pure voting, ideology, colour and history logic |
| `storage.js` | Save envelope, validation, migration and repair warnings |
| `domain.js` | Pure ballot generation, tallying and poll math |
| `store.js` | Named state transitions and subscribers |
| `js/` | Tool and MNN renderers, save safeguards and boot, split by area into classic scripts loaded in order |
| `beta/index.html`, `beta/mnn/index.html` | Redirects from the old beta addresses, preserving query and hash |
| `DESIGN.md` | Design rules, read before changing the interface |
| `docs/images/` | README screenshots from the demo island |

- Edit the files and reload. Bump the asset version query in `index.html` and `mnn/index.html` together when you change a file so browsers fetch the new copy, and bump the site cache name in `sw.js` when the worker itself changes. The scripts are classic scripts sharing one global scope, loaded in the order listed in each shell, so the site keeps working from `file://` with no build step. Asset recovery reloads once if cached assets from two versions are mixed.
- Behaviour suites run with `node --test tests/main.test.js tests/refactor.test.js`, covering counting, ties, polling snapshots, save round trips, cabinet formation, History, promotion routes and contrast-safe colours.
- Check interface changes rendered at phone, tablet and desktop widths in light and dark. A screenshot alone can show a stale cached stylesheet.
- Save-format changes need repeated load and save checks. Saved polls and counted results must stay exactly as recorded.

## Accessibility

- WCAG contrast, including user-chosen party colours in charts and text.
- Touch targets at least 44px, visible focus rings, tooltips and chart points that work by hover, tap and keyboard.
- In-place updates keep your scroll position, focus, expanded sections and unsaved text where you were working. Moving to a new page starts at the top.
- No native browser dialogs. Text wraps instead of cutting off, and names never break mid-word.
- Plain Australian English. No emojis and no em dashes in site files.

See [DESIGN.md](DESIGN.md) for the full rule set.

## Limitations and licence

- Local only: clearing browser storage deletes your island unless you saved a backup.
- Generated votes are a playful model, not a prediction. Small islands and small poll samples swing hard.
- TomodachiShare has no public API, so portraits use a direct picture link or a drawn fallback face.
- Older saves from the retired seat-election system convert on load, with seat winners becoming the cabinet and original seat statistics preserved.

Issues and pull requests are welcome. There is no licence file yet, so the code is not offered under an open-source licence. Ask before reusing it beyond personal use.

Made by Sean for Tomodachi Life fans, built together with Muse. [GitHub](https://github.com/sjlua) · [sjlua.dev](https://sjlua.dev) · [Threads](https://www.threads.com/@sjlua.dev)

A fan-made tool, made for fun. Tomodachi Life: Living the Dream, Mii and Nintendo Switch are trademarks of Nintendo. No affiliation or endorsement. No Nintendo art. This website is not affiliated with TomodachiShare.

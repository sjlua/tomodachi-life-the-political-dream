# The Political Dream — DESIGN.md

Purpose: the design rules Sean corrected into this site, so a fresh agent does not repeat them. Every rule traces to something Sean said, edited, or confirmed (Dec 2026). Rules marked *inferred* carry a reason Sean did not state.

## Copy / voice

- **No emojis anywhere in the site files** (`index.html`, `core.js`, `app.js`, `styles.css`, `app.css`, `README.md`). Icons are hand-coded SVG, never emoji substitutes. <!-- 7 Dec 2026: "no emojis as icon substitutes" -->
- **No em dashes anywhere in the site files**, including `&mdash;`. Use subheadings or short sentences instead. <!-- 7 Dec 2026: "no em dashes either" -->
- **Australian English throughout; plain, common-person-friendly, game-like wording.** Extra info goes under info tooltips, not into the main flow. <!-- 7 Dec 2026: Sean asked for the site to be "more common-person friendly and game-like" -->
- **Only name and personality are required islander fields**, marked with a red `*`. Level has no asterisk and is not required. <!-- 7 Dec 2026: "red * to denote required islander fields"; 8 Dec 2026 v43 -->

## Typography

- **Headings (`h1`–`h6`) are `"Fraunces", Georgia, "Times New Roman", serif`. Body is `"Arial Rounded MT Bold", "Helvetica Rounded", "Trebuchet MS", system-ui, sans-serif.** Headings and body are not fallbacks for each other. (`styles.css:120,131`) <!-- 7 Dec 2026 -->

## Colour / contrast

- **Follow WCAG contrast; never sacrifice legibility for design.** No faded text (no reduced opacity) on party-colour surfaces. <!-- 8 Dec 2026: "ensure WCAG contrast guidelines are followed" after dark-on-teal text measured ~2.07:1 -->
- **Personality family colours, light mode:** Confident `#386ec4`, Energetic `#dc3718`, Easy-going `#a35c00` (5.1:1 on white), Reserved `#007a4d` (5.4:1). Dark mode uses lighter tints: `#8ab4f8`, `#ff9a80`, `#ffb340`, `#5fd6a0`. Tokens `--family-*` in `app.css`. Charmer is Energetic (red), not Confident (blue).
- **Green ink is `--green-ink: #0b6e00` light / `#8fd694` dark (6.5:1).** Brand green `#129d00` is ~3.6:1, so it is large/decorative use only, never body text or buttons.
- **Party colours must pass contrast.** The colour picker offers only contrast-passing colours; a winner banner/card takes the winning party colour with contrast-chosen ink (black/white crossover at relative luminance 0.179). <!-- 10 Dec 2026 audit answer (10) -->

## Layout / mobile

- **Spacing uses only the tokens in `styles.css`:** `--s0: 4px`, `--s1: 8px`, `--s-mid: 12px`, `--s2: 16px`, `--s3: 24px`, `--s4: 32px`. No one-off spacing values. History/officials/main cards use 16px padding.
- **Mobile: content sits closer to the screen edge, text stays inset.** Below 1200px page side padding drops 16px to 8px (text ends up ~28px from the edge). Below phone/tablet width top padding is 0 and page padding is 16px top / 32px bottom. <!-- 12 Dec 2026: "closer to the edge of the screen. Apply this to every single screen" + Apple HIG -->
- **44px touch targets** (menu toggle, inputs 44px on mobile, input height 48px desktop). **Rows stack on mobile; the page never scrolls sideways** (`img`/`svg` max-width 100%, long words break, header eyebrow wraps).

## Interaction / dialogs

- **No `window.confirm` / `window.alert` / `window.prompt` anywhere.** All confirmations use the one styled in-page dialog (`role=alertdialog`, `aria-modal`, focus trap, Escape and backdrop tap cancel, focus returns to opener). Destructive deletes use an inline "Delete this …? This cannot be undone." confirmation. <!-- 7 Dec 2026: "Use proper in page dialogs" -->
- **Counted elections and counted referendums are locked.** No Edit button; inputs disabled once counted. Deleting one is allowed, with inline confirmation, and touches nothing else.
- **Retiring is for the occupier, not the title.** Retiring the holder ends that term, the office sits vacant (no leader card, as before any election), and the title stays usable for future elections. "End role" permanently deletes a vacant office card; past history is unchanged. Retiring is permanent, no undo. <!-- 10 Dec 2026 correction -->

## Data / voting

- **Candidate count has no maximum, minimum 2, default 4.** Onboarding asks for the starting number of candidate slots; the election page adds and removes slots. A field of more than 8 shows a plain note that manual ranking will take a while. Government seats have no per-seat candidate maximum either, and each seat needs at least 1 candidate to count. <!-- 10 Dec 2026 audit answers (1)(2); maximum removed 12 Dec 2026 -->
- **Ties break on first preferences; if those tie too, the user picks** (loser, or winner in a final-two tie), stored on the election. <!-- 10 Dec 2026 audit answer (8) -->
- **Auto-generated votes stay non-deterministic**, mimicking unpredictable human voting. Referendum auto votes: Yes-party ~80% Yes, No-party ~80% No, Maybe-party or no party ~50/50. <!-- 10 Dec 2026 audit answer (9) -->
- **Party swing is −2 to +2 per other party** (Strongly against … Strongly favourable). It nudges generated further preferences by one point per step but never guarantees them; the own-party candidate is still forced first.
- **The level field is dead; do not re-add it.** Only name and personality are required islander fields. <!-- 10 Dec 2026 audit answer (7) -->
- **Government elections fill 2 to 7 seats, starting with one per personality family, voted on by that family, plus an island-wide seat.** Seat count is changed with Add a seat and Remove a seat, not a slider; Add a seat appends an island-wide seat and Remove a seat removes the last seat, preserving the rest. Each seat has a Who can vote for this seat multi-choice selector (any combination of the four personality families, at least one, duplicates allowed; all four is the island-wide seat) so smaller governments and district-style setups work; changing it keeps candidates and custom seat names, rebuilds generated votes for that seat, and drops manual ballots from voters who can no longer vote for it. The last selected group cannot be deselected. Parties are auto-nominated from their member ranking to maximise family-seat matches across the seats as set up, with the leader standing, and need not contest every seat. Each seat has an editable Seat name in setup, defaulting to its electorate label (Confident seat, Confident and Energetic seat, or Island-wide seat; the first seat with a selection is plain, extras with the same selection are numbered from 2, and island-wide seats are numbered from 1); blank reverts to the default and duplicate names in one election are blocked. Majority is still more than half, so a 2 seat government needs both seats and a 1-1 split needs a coalition of both parties. <!-- 14 Dec 2026, smaller governments --> A current government seat can be renamed from Manage government, updating Manage government and History while the result report keeps the counted name. The independent picker for a seat stays hidden behind an Add an independent button until opened. One person stands in one seat only. The governing party or coalition must hold more than half the seats; there is no minority government. The leader of the government must have won a seat. A counted government election is locked like a counted referendum; regenerating votes clears the result, formation and lifecycle records. <!-- 12 Dec 2026, government elections phase 2 -->
- **A government stays in office until dissolved or replaced by a newer formed government.** The leader transfers within their party and keeps their seat; a seat transfers within the holder's party to someone without a seat; an independent cannot transfer. Retiring the leader leaves the role vacant until a governing-party member is appointed (the government carries on); a retired seat stays vacant until the next government election. Dissolving ends the government early and keeps its history. Lifecycle records key on election plus formedAt, so cleared or deleted governments leave nothing behind. <!-- 12 Dec 2026, government elections phase 3 -->
- **Ideology is a five-point scale, Progressive to Traditional, shown as a labelled badge** in Manage islanders, Manage parties, the party form ranking and the onboarding list. Islanders are given an outlook from their personality type when added, with a real chance of a surprising one, and it is editable in the islander edit form. A party ideology must be chosen when the party is made. Party members are ranked, leader first, in the party form. <!-- 12 Dec 2026, government elections phase 1 -->
- **Show personality beside a name only when names duplicate. Flag a leaderless party with a "No leader" badge; never auto-delete it. Warn on a shared Mii URL but still save. Auto-download a backup only before Clear data, which deletes the island. Load data and the demo replace the island after an inline confirm, with no automatic download, and their copy says to use Save data first for a copy.** <!-- 10 Dec 2026 audit answers (3)(4)(5)(6); autosave narrowed 12 Dec 2026 -->

## History (MNN Archive)

- **History is presented as a museum gallery, reported by MNN:** masthead with red "MNN Archive" banner, headline "The Elected Officials of Trium", one wing per office, framed plaque exhibits (portrait, name, title, party, elected/replaced/retired dates, formal votes, Current/Replaced/Retired badge), plus per-family and longest-serving charts.
- **Ended offices are archived in History.** Wings for offices ended with End role sit in a collapsed Archived offices subsection at the bottom of History, hidden by default with a count; active and vacant offices stay in the main gallery, and History at a glance still counts archived offices and terms. <!-- 14 Dec 2026 -->
- **Governments have their own history section, never an office wing**, so a government leader called President never merges with a President office. Prime Minister terms carry notes like office terms; seat holders are listed per government. Result reports keep the original formation and add a status line for handovers, vacancies, dissolution or replacement.
- **A renamed office title shows in history wings/exhibits and on leader displays; result reports keep the original title and election names never change.** Renaming an office never renames a government leader title. The office identity stays the original lowercased title (`titleKey`). <!-- 11 Dec 2026 correction -->

## Verification

- **Verify by measurement, never by a possibly cached screenshot.** Pixel-measure the rendered page; a screenshot may show a stale stylesheet. **Sean's iPhone is the real test for phone-width rendering.**
- **Checks:** `grep -c "—" index.html core.js app.js styles.css app.css` and `grep "&mdash;"` must be 0; emoji grep must be 0; `grep "window.confirm\|window.alert\|window.prompt" core.js app.js` must be 0; run the verify suites (`referendum-verify.js`, `office-rename-verify.js`) after changes in their area.

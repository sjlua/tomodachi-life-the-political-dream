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

- **Candidate count is 2–8 per election, default 4** (onboarding step and election page; new elections via `+` default to 4). <!-- 10 Dec 2026 audit answers (1)(2) -->
- **Ties break on first preferences; if those tie too, the user picks** (loser, or winner in a final-two tie), stored on the election. <!-- 10 Dec 2026 audit answer (8) -->
- **Auto-generated votes stay non-deterministic**, mimicking unpredictable human voting. Referendum auto votes: Yes-party ~80% Yes, No-party ~80% No, Maybe-party or no party ~50/50. <!-- 10 Dec 2026 audit answer (9) -->
- **Party swing is −2 to +2 per other party** (Strongly against … Strongly favourable). It nudges generated further preferences by one point per step but never guarantees them; the own-party candidate is still forced first.
- **The level field is dead; do not re-add it.** Only name and personality are islander fields that matter. <!-- 10 Dec 2026 audit answer (7) -->
- **Show personality beside a name only when names duplicate. Flag a leaderless party with a "No leader" badge; never auto-delete it. Warn on a shared Mii URL but still save. Auto-download a backup before any destructive replace.** <!-- 10 Dec 2026 audit answers (3)(4)(5)(6) -->

## History (MNN Archive)

- **History is presented as a museum gallery, reported by MNN:** masthead with red "MNN Archive" banner, headline "The Elected Officials of Trium", one wing per office, framed plaque exhibits (portrait, name, title, party, elected/replaced/retired dates, formal votes, Current/Replaced/Retired badge), plus per-family and longest-serving charts.
- **A renamed office title shows in history wings/exhibits and on leader displays; result reports keep the original title and election names never change.** The office identity stays the original lowercased title (`titleKey`). <!-- 11 Dec 2026 correction -->

## Verification

- **Verify by measurement, never by a possibly cached screenshot.** Pixel-measure the rendered page; a screenshot may show a stale stylesheet. **Sean's iPhone is the real test for phone-width rendering.**
- **Checks:** `grep -c "—" index.html core.js app.js styles.css app.css` and `grep "&mdash;"` must be 0; emoji grep must be 0; `grep "window.confirm\|window.alert\|window.prompt" core.js app.js` must be 0; run the verify suites (`referendum-verify.js`, `office-rename-verify.js`) after changes in their area.

# Garage Golf — Games & Trips expansion

Independent implementation informed by publicly advertised competitor features (Dormie Golf Scoring: trip-wide scoring and recap; GameLynx: player skill and preferences; HardFore: faster setup and shared live scoring). No competitor code or artwork was used.

## Scope
- Separate Games hub and signed-in shared 18-hole games for 2–8 golfers, with explicit playing handicaps, handicap-balanced foursomes, par and stroke index entry, shared score entry and live leaderboards.
- Trip-wide round progress, results and stats, per-group score entry, optional supplemental game selection, optional trip cup with placement points.
- Existing trip rounds, course setup, teams, Wolf, scramble, closest-to-pin and longest putt remain in place. Cup selection is opt-in; pre-existing games remain selected.
- Simulator league scoring, handicaps, history, points, accounts and authentication are unchanged. Main navigation adds Games.
- Automated formats include net stroke play, Stableford, skins, quota, St. James, King's Honors (house adaptation), Rabbit, Vegas, Daytona, High-Low, Sixes, Nassau (no presses), best-ball match play, Money Ball, 1-2-3 Best Ball, Snake, Camel, Frog and Gorilla. See the December 28 expansion below for additional playable formats. Several games have configurable/house-rule variants; review before starting.
- Share links require membership/login; no public spectator or guest-write access. No offline score queue or golfer discovery.

## Database and verification
The additive `games-expansion-migration.sql` adds trip-only fields and member-protected shared game tables. It has been applied to the Garage Golf Supabase project; membership-protected create/update/finalize was verified in a rolled-back transaction. Existing league tables were not modified.

Run:
```sh
node test-game-engine.cjs
node test-game-views.cjs
node test-session-client.cjs
node test-session-server.cjs
```
These tests passed. The Playwright end-to-end test in `test-expanded-games.cjs` needs a working Chromium installation and was not run successfully in the current environment. Test on a real mobile browser before production release. The Vercel project was not visible to either connected Vercel account at preparation time. Do not change the production domain or hosting project to work around that; confirm the existing project and deploy from the review branch after checking.

## December 28: Ryder Cup & game-first setup
- Optional fixed 4v4 trip Ryder Cup. The Dream 2 best-ball matches × 1 point, Pineview team scramble × 2, The Nightmare 4 singles × 1; total 8 and 4.5 wins. 4–4 is shared. Match results and projections use existing gross score cells; the competition is separate from the placement cup and existing side games. Team names and automatic or manual squads can be selected before play. An admin RPC atomically aligns all three rounds and refuses changes after scoring; disabling before play keeps current groups until regenerated. Wolf must remain best-ball for singles.
- Games dropdown, descriptions and player-count-specific setup; calculate from index + actual tee rating/slope/par or enter agreed whole playing handicap. Preview balanced groups and pair/team handicaps. Create private shared event, enter hole scores and relevant observations, see live boards and full gross card, finalize.
- Entire playbook playable in standalone scoring: existing formats plus scramble, Chapman, shamble, Wolf best ball, Hammer, Bingo Bango Bongo, Bisque, physical-card Three-putt Poker, Wad, Umbrella, CTP, longest putt, longest drive, Sandie, Arnie, Greenie, Chip-in and Bounce Back. Ryder is linked to trip setup. Poker uses manual final hand placement, Hammer records accepted value and concession, observation games require scorer input. House scoring is labeled; no automatic external course lookup or guest write access. Old multi-game events remain readable.
- `ryder-games-migration.sql` applied; two small corrective migrations (`ryder-validation-fix.sql`, `quick-validation-fix.sql`) also applied. Test Ryder enable/disable, roster and exact round-group alignment, shared score slot restriction and finalization in a rolled-back admin/member transaction. No real trip roster, game selection or scores were changed. No simulator league DB changes.
- `node test-ryder-games.cjs` and existing game rendering, engine and session tests passed. Mobile browser end-to-end still pending; Chromium not installed. Updated Playwright scenario to game-first setup. Vercel project still not returned by either connection, so preserve draft branch and verify the actual hosting target before merging.

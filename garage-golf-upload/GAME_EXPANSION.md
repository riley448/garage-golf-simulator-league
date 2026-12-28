# Garage Golf — Games & Trips expansion

Independent implementation informed by publicly advertised competitor features (Dormie Golf Scoring: trip-wide scoring and recap; GameLynx: player skill and preferences; HardFore: faster setup and shared live scoring). No competitor code or artwork was used.

## Scope
- Separate Games hub and signed-in shared 18-hole games for 2–8 golfers, with explicit playing handicaps, handicap-balanced foursomes, par and stroke index entry, shared score entry and live leaderboards.
- Trip-wide round progress, results and stats, per-group score entry, optional supplemental game selection, optional trip cup with placement points.
- Existing trip rounds, course setup, teams, Wolf, scramble, closest-to-pin and longest putt remain in place. Cup selection is opt-in; pre-existing games remain selected.
- Simulator league scoring, handicaps, history, points, accounts and authentication are unchanged. Main navigation adds Games.
- Automated formats include net stroke play, Stableford, skins, quota, St. James, King's Honors (house adaptation), Rabbit, Vegas, Daytona, High-Low, Sixes, Nassau (no presses), best-ball match play, Money Ball, 1-2-3 Best Ball, Snake, Camel, Frog and Gorilla. Other formats in the library are explicitly rules-only. Several games have configurable/house-rule variants; review before starting.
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

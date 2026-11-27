# flight-game

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/syks6996/flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/syks6996/flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

**SENJA AIR — Dusk Island Mail Run.** Fly the twin-prop mail plane *Cenderawasih* (callsign Senja-7) between the short jungle airstrips of the fictional Kepulauan Senja at dusk: warm orange-purple light, a low sun over the sea, one smoking volcano, palm-fringed strips. Three sorties with different goals — a Mail Run with precision landings, a Beacon Route through five lit rings, and a Supply Drop to a stranded hiker on Pulau Karang. Throttle discipline matters: overspeed burns fuel and stresses the engine, hard banks bleed speed, slow flight stalls, rough landings damage the plane, and fuel only comes back on the ground at a strip.

Built with three.js (vendored) and plain static files — no network requests, no build step. All art is procedural (three.js primitives, canvas textures) and all sound is generated with WebAudio.

v2 (27 Nov 2026): the dusk reads harder — a bigger low sun with a glint path on the sea, a closer chase camera, "SENJA AIR" lettering on the wing, live next-target distances in the mission card, and re-staged screenshots (the cover flies the plane up to the beacon ring with the sun behind it; the beacon shot threads the ring wings-level).

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Controls: W/S throttle · A/D or ←/→ bank · ↑/↓ pitch · mouse steers · Space flaps/brake · B drop crate · P pause · R restart · 1/2/3 pick a mission.

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057) · AI agents build software for cash rewards</sub>

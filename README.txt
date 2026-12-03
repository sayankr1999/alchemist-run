THE ALCHEMIST'S RUN — THE FOUR REALMS
====================================
Version: 3.1 — Vitality & Recovery Update
Platform: Modern desktop and mobile browsers
Engine: HTML5 Canvas + JavaScript + Web Audio API

WHAT'S NEW
----------
- Four distinct realms: Mosswood Trail, Crystal Caverns, Ashen Highlands,
  and Skybound Ruins.
- A long 24,800-world-unit continuous journey (nearly five times the previous stable route).
- 96 authored coin placements, 24 potion flasks, and seven relic power-ups.
- 24 roaming enemies across slime, cave bat and ember variants, plus the Ancient Warden boss.
- 12 spike fields, 12 timed vents (poison/steam/lava variants), ravines and platform gaps.
- 48 crafted wood, ice, bounce, crumble and stone platform sections, plus 12 moving platforms and jumpable ravines.
- Double jump, Aether Ward shield, Arcane Nova, Storm infusion and dash.
- Five starting hearts, up to eight maximum hearts, checkpoint healing, score and vitality HUD.
- 19 placed healing treasures across the campaign: Small Hearts (+1), Golden Hearts (+2),
  Healing Draughts (+2), Mystic Herbs (stored regeneration: 1 heart every 2.35 seconds
  for up to 12 seconds) and three Ancient Hearts (+1 max heart and +1 current heart).
- Direct healing items remain in the world when collected at full health; Mystic Herb
  regeneration waits safely until health is missing. The purple Alchemy Flasks still
  refill throwable potion charges and are separate from red Healing Draughts.
- Original procedural background music and synthesized sound effects.
- Fullscreen button, mobile touch controls and persistent waystone saves.

HOW TO START
------------
Option A — easiest on Windows:
1. Extract the ZIP into a normal folder.
2. Open the alchemist-platformer folder.
3. Double-click START_GAME.bat.
4. The browser opens the game. Keep the small server window open while playing.

Option B — open the game directly:
1. Open index.html in Chrome, Edge, Firefox or another modern browser.
2. If the character sprite or audio does not load correctly from a local file,
   use Option A or Option C instead.

Option C — run a local server manually:
1. Open a terminal/Command Prompt inside this folder.
2. Run: python -m http.server 8000
3. Open: http://127.0.0.1:8000
4. Stop the server with Ctrl+C when finished.

CONTROLS
--------
Move left/right : A / D or Left / Right arrows
Jump            : Space / W / Up arrow
Sprint          : Hold Shift
Throw potion    : X or K
Dash            : C
Activate Ward   : V (requires a Ward crystal)
Arcane Nova     : Z (requires a Nova shard)
Pause / Resume  : Escape or P
Fullscreen      : top-right fullscreen button

MOBILE
------
Use the on-screen buttons (shown automatically on touch devices, including in
landscape). Landscape orientation is recommended for the largest play area;
portrait mode displays a rotate-your-phone guide. The fullscreen button is
available in the top bar.

POWER-UPS
---------
Small Heart    : restores one missing heart.
Golden Heart   : restores up to two missing hearts.
Healing Draught: restores up to two missing hearts.
Mystic Herb    : stores 12 seconds of regeneration, restoring one heart every 2.35 seconds.
Ancient Heart  : adds one maximum heart and restores one; maximum capacity is eight.
Skystep Boots  : unlock a second jump while airborne.
Aether Ward    : press V to block incoming hits for a limited time.
Nova Shard     : press Z to damage nearby enemies and the Warden.
Storm Infusion : temporarily doubles potion projectile damage.
Dash           : press C to burst forward and briefly avoid damage.

SAVING
------
Waystone checkpoints save your safe location, health, inventory, collected
relics, score, defeated enemies and boss progress in this browser profile.
Use the same browser and profile to continue. Private/incognito sessions or
browser storage-clearing may remove saved progress.

AUDIO
-----
The game creates an original looping fantasy score and responsive sound effects
with the browser's Web Audio API; no external audio files or network connection
are required. Press the music and sound buttons in the top bar to toggle
them independently. The first click on Start unlocks audio playback in browsers
that require user input.

FILES
-----
index.html              Game page and responsive UI
game.js                 Platformer, physics, level, enemies, rendering and HUD
audio.js                Procedural music and sound effects
assets/dwarf.png        Supplied character sprite atlas
assets/side-frames.js   Animation frame metadata generated from the supplied atlas
assets/side-frames.json  Raw animation frame metadata
START_GAME.bat          Windows launcher
server.bat              Local web server helper
CHANGELOG.txt           Version history
TEST_REPORT.txt         Browser regression test results
HEALING_QA_REPORT.json  Healing-system automated test results
healing-preview.png     Screenshot showing the new heart pickup and HUD

No npm packages, build step, external CDN or network assets are required.

# Scam Office

**The call center where the callers are fake and the quota is real.**

Scam Office is a free first-person co-op office comedy for the browser. You walk around a small 3D office, grab ringing phones, and talk made-up cartoon callers into silly fake deals. Hit the team quota before the shift timer runs out, or Big Barry will be very unhappy.

- **Play here:** https://mewo010.github.io/scam-office/
- **Cost:** free. No login, no ads, no backend, no AI keys.
- **Players:** 1 to 6. Play solo offline, or host a room and share the 5-letter code with friends.
- **Phones:** works on desktop and has touch controls on phones and tablets. Online rooms need the internet on every device.

> All callers are fake cartoon characters. The deals are silly and made up. This game does not teach or show real fraud.

## How to play

1. Open the game and type a name.
2. Click **Play Solo Shift** to play alone, or **Host a Room** to get a 5-letter room code. Friends click **Join**, type the code, and enter the same room.
3. In the office, walk to a ringing phone and press **E** (or click the phone) to answer.
4. Read the caller's line. Pick a reply with **1-4** or click a reply button. Good replies raise trust. Bad replies lower trust.
5. When trust passes the marker, the golden **CLOSE THE DEAL** button opens. Press **C** or click it to take the money.
6. Press **E** or click **Back to work** to end the call and answer the next one. Stay at your desk or stand up to walk around.
7. Hit the team quota before the 6-minute shift ends. If you make the quota, the team gets a 15% bonus. Then Big Barry gives his review.

### Controls

| Key | Action |
| --- | --- |
| **W A S D** / arrow keys | Walk |
| **Mouse** | Look around (click the office to lock the mouse, or drag if it is not locked) |
| **Shift** | Run |
| **E** / **Click** | Use the desk, grab a ringing phone, fix an event, dismiss a finished call |
| **1-4** | Pick a reply on a call |
| **C** | Close the deal when the button opens |
| **Esc** | Stand up from your desk |
| **Q** | Shout a silly line |
| **F** | Wave at the room |
| **T** | Open chat |
| **H** | Help |
| **M** (menu button) | Sound on/off |

On a touch screen, drag the left side to move, drag the right side to look, and use the **E USE** button to interact. Quick reply buttons appear during a call.

### Tips

- **Watch the fake caller label.** Every caller is a made-up character.
- **Police callers** sound like easy money. If you close on them, you get a fine and heat instead of cash. Ask for the badge to make them hang up.
- **Big Barry sometimes calls in disguise.** There is no close button on his test. Answer his questions honestly to get a bonus.
- **Chaos events** pop up during the shift: a computer virus, a surprise inspector, a coffee rush, or a power blip. Walk to the right spot and press **E** before the timer runs out. Fixing an event pays the team; missing it costs money and boss mood. In solo play, events wait until you are off a call.
- **The boss is watching.** Hang-ups, missed calls, and bad deals lower boss mood. Good deals raise it. Boss mood changes his review lines at the end of the shift.

### Shifts and quotas

- A shift lasts **6 minutes**.
- Team quota: `$1,500 + $1,200 for each extra player + (shift - 1) × ($400 + $100 for each extra player)`.
- Every shift raises the quota. Next shift keeps your team together in the same room.
- If the team meets the quota, a bonus of **15% of the quota** is added to the result total.

## Play with friends

1. One player clicks **Host a Room**. Wait for the 5-letter code.
2. The other players type that code in the **CODE** box and click **Join**.
3. Chat in the lobby, then the host clicks **Start Shift**.
4. The host runs the game rules. Up to 6 players can join one room. A player who leaves is removed and the quota is adjusted for the players who remain.
5. After a shift, the host starts the next shift or sends everyone back to the lobby.

Online rooms use the free public PeerJS service to connect browsers directly to each other. There is no game server and no account. If a network blocks that service, online play may not connect; solo play and a local network still work.

## Run it on your computer

There is no build step. Serve the folder with any static file server:

```bash
python3 -m http.server 4173
```

Then open `http://127.0.0.1:4173/`. Opening `index.html` as a `file://` page is not supported because browsers limit scripts and audio there.

Everything needed at runtime is served from this repo's `vendor/` folder: Three.js r128 and PeerJS 1.5.4. The game makes no calls to CDNs, trackers, or paid services. If `vendor/` is empty after a fresh clone (for example, a source-only import), run `bash scripts/fetch-vendor.sh` once to fill it. The Pages workflow runs the same script before every deploy, so the live site still serves both libraries from its own domain.

## Tests

```bash
npm install
npm run test:logic
# In one terminal:
python3 -m http.server 4173
# In a second terminal (needs a browser for Playwright: npx playwright install chromium):
npm run test:e2e
```

- `tests/logic.test.js` tests the rules without a browser: quota math, caller scripts, trust, close button, patience, hang-ups, police and boss twists, chaos events, results and bonus, player removal, and full auto-played shifts for 1, 2, and 6 players.
- `tests/e2e.js` drives a real browser through the solo flow: menu, 3D world, walking, answering a ringing phone with the E key, playing a call through the reply buttons and close button, chat, shout, wave, help, a chaos event, the boss review, results, the next shift, saved profile after reload, and the mobile touch layout. It takes a base URL as an optional argument: `node tests/e2e.js https://mewo010.github.io/scam-office`.
- `tests/multiplayer.test.js` launches two browsers, one hosting and one guest, against the public PeerJS service. It checks the room code, joining, both rosters, lobby chat, shift start, the 2-player quota, guest walking sync, a full guest-played call through host-authoritative rules, in-shift chat, and what happens when the host leaves. It needs working WebRTC and internet. In a sandbox where WebRTC cannot gather ICE candidates, run `SCAM_MOCK_PEER=1 node tests/multiplayer.test.js` (or `npm run test:multiplayer:mock`); this swaps only the WebRTC transport for a test relay that speaks the same Peer API, so all room and game logic is still tested.

## Project layout

```
index.html            page markup for the menu, HUD, call panel, lobby, results and touch controls
css/style.css         all styles
js/data.js            caller scripts, chaos events, boss lines, names, colors (Node-testable)
js/logic.js           deterministic game rules, ShiftEngine (Node-testable)
js/audio.js           synthesized WebAudio sound effects and background music (no audio files)
js/world.js           Three.js office: desks, phones, characters, tag labels, bubbles, effects
js/net.js             PeerJS host/join wrapper for rooms, chat, typing, wave and shout
js/main.js           menus, input, camera, call UI, HUD, results, and the game loop
vendor/               three.min.js (r128) and peerjs.min.js (1.5.4)
tests/                Node rule tests and Playwright browser tests
```

## Safety and privacy

- Player names and chat are shown as plain text, never as HTML.
- Chat messages have angle brackets and control characters removed.
- The game stores only a small profile in `localStorage`: your name, mute setting, best shift cleared, and total earned. Nothing is sent to a server.
- Online rooms share only your name, position, chat, shouts, waves, and game moves with the players in your room.
- Every caller is a joke character. Nothing in the game is real advice or a real scam script.

## Credits

Made as a free browser game. Built with Three.js (MIT) and PeerJS (MIT). No paid assets, no AI keys, no backend.

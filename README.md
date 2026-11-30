# One-Mile Challenge

A mobile road-trip game with a Blue ice pinball scoreboard. On **Who’s playing?**, enter at least two names. Use **Add player** for more passengers, then tap **Start game**. Each mile reveals a random roadside target before everyone guesses. A trip uses all 60 targets before repeating one. Tap **Start GPS mile** and allow location. During the mile, tap **+1** each time the group spots the target. **Undo** takes one off. At the finish, review the count and score the mile. An exact guess earns two points and the closest guess earns one. Tied winners each get the award.

Append `?mode=demo` to the game URL to play an eight-second simulated drive. Use the sample guesses or change them. You can tap the clicker for each sighting or just watch to use the sample count. Select **Score this mile** to see the scoreboard. Demo scores stay in the tab’s session storage. **Exit demo** returns to the real trip.

Select **End trip** on the scoreboard to see everyone’s final points. The highest total wins, and players with the same total share a place. Ending during a mile asks before discarding that unscored round. Final standings stay saved until you start a new trip.

## Run locally

Run the following from this directory with Node.js, npm and Python 3 installed.

```sh
npm start
```

Open [the local game](http://127.0.0.1:4173/). For a phone, serve the contents of `dist/` over HTTPS and open the game directly in the phone’s browser. The game uses the browser’s permission-based location API. [Geolocation specification](https://www.w3.org/TR/geolocation/)

## Tracking and storage

The first accurate fix anchors a round. Each subsequent accepted segment adds to the distance traveled, including turns and return trips. The finish line is 1,609.344 meters. The meter filters imprecise fixes, movement within the accuracy radius, stale readings and implausible jumps.

Keep the game visible during the mile. Pausing, locking the phone or switching apps saves measured progress. Resume GPS to establish a fresh anchor. When supported, the game requests a screen wake lock during tracking. The finish chime is optional.

The game keeps coordinates in memory only during an active watch. It stores names, guesses, measured distance and scores in the browser on the device. Reloading restores the trip. Between miles, open **Players** to edit the roster. **Start a new trip** resets the points and returns to setup with the selected names.

## Checks

```sh
npm test
```

The deterministic tests cover distance along a route, jitter, interrupted fixes, pause and resume, the finish threshold, tied guesses and saved scores. Game assets and fonts are bundled locally.

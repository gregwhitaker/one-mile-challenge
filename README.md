# One-Mile Challenge

A mobile road-trip guessing game. The start screen appears whenever you open or reload the game. Tap **Start a trip**, enter at least two names on **Add your players**, and use **Add another player** for more passengers. **Start game** becomes available once every player has a name. **Back** returns to the start screen and keeps your draft names. If a trip is saved, choose **Continue trip** (or **View final standings**) to return to it. Starting a replacement trip asks before clearing the previous game.

Each mile reveals a random roadside target before everyone guesses. A trip uses all 60 targets before repeating one. Tap **Start mile** and allow location if prompted. During the mile, tap **+1** each time the group spots the target. **Undo** takes one off. At the finish, review the count and score the mile. An exact guess earns two points and the closest guess earns one. Tied winners each get the award.

Append `?mode=demo` to the game URL to play an eight-second simulated drive. Use the sample guesses or change them. You can tap the clicker for each sighting or just watch to use the sample count. Select **Score this mile** to see the scoreboard. Demo scores stay in the tab’s session storage. **Exit demo** returns to the real trip.

Select **End trip** on the scoreboard to see everyone’s final points. The highest total wins, and players with the same total share a place. Ending during a mile asks before discarding that unscored round. Final standings stay saved until you start a new trip.

## Run locally

Run the following from this directory with Node.js, npm and Python 3 installed.

```sh
npm start
```

Open [the local game](http://127.0.0.1:4173/). For a phone, serve the contents of `dist/` over HTTPS and open the game directly in the phone’s browser. The game uses the browser’s permission-based location API. [Geolocation specification](https://www.w3.org/TR/geolocation/)

## Deploy to GitHub Pages

The [GitHub Actions workflow](.github/workflows/pages.yml) runs `npm test` on Node.js 24, then publishes the contents of `dist/` to GitHub Pages. The site is plain HTML, CSS and JavaScript with no dependencies to install or build step. Asset URLs are relative, so the game works under the repository’s `/one-mile-challenge/` path.

1. Open the repository’s [Pages settings](https://github.com/gregwhitaker/one-mile-challenge/settings/pages). Under **Build and deployment → Source**, select **GitHub Actions**. This is a one-time setup.
2. Commit and push these files to `main`. Each subsequent push to `main` runs the tests and deploys only if they pass.
3. Follow **Deploy to GitHub Pages** in the repository’s **Actions** tab. After a successful deployment, open [One-Mile Challenge](https://gregwhitaker.github.io/one-mile-challenge/) or [the demo](https://gregwhitaker.github.io/one-mile-challenge/?mode=demo).

To redeploy manually, select **Actions → Deploy to GitHub Pages → Run workflow** and choose `main`. Pull requests targeting `main` run the tests without deploying. Manual runs on other branches also only run the tests. The workflow uses GitHub’s built-in token; no custom secrets are needed.

## Tracking and storage

The first accurate fix anchors a round. Each subsequent accepted segment adds to the distance traveled, including turns and return trips. The finish line is 1,609.344 meters. The meter filters imprecise fixes, movement within the accuracy radius, stale readings and implausible jumps.

Keep the game visible during the mile. Pausing, locking the phone or switching apps saves measured progress. Tap **Resume mile** to continue from the saved distance. When supported, the game requests a screen wake lock during tracking. The finish chime is optional.

The game keeps coordinates in memory only during an active watch. It stores names, guesses, measured distance and scores in the browser on the device. Reloading offers the saved trip on the start screen; location tracking resumes only when you tap **Resume mile**. Between miles, open **Players** to edit the roster. **Start a new trip** opens player setup with the selected names and resets the points when you confirm the new game.

## Checks

```sh
npm test
```

The deterministic tests cover distance along a route, jitter, interrupted fixes, pause and resume, the finish threshold, tied guesses and saved scores. Game assets and fonts are bundled locally.

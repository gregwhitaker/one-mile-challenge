# One-Mile Challenge

A mobile guessing game for road-trip passengers. Tap **Start trip** to see the first target with two players ready. To use names or add passengers, tap **2 players** before starting or **Edit players** while making guesses. Backing out of setup keeps your draft. **How to play** opens the rules at any point.

Each mile reveals a random roadside target before everyone guesses. A trip uses all 60 targets before repeating one. Tap **Start mile** and allow location if prompted. During the mile, tap **+1** each time the group spots the target. **Undo** takes one off. At the finish, review the count and score the mile. An exact guess earns two points and the closest guess earns one. Tied winners each get the award.

Choose **Try demo** or append `?mode=demo` to the game URL for an eight-second simulated drive. Use the sample guesses or change them. Tap the clicker for each sighting or watch to use the sample count. Select **Score mile** to see the scoreboard. Demo scores stay in the tab’s session storage. **Exit demo** returns to the real trip.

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

The game keeps coordinates in memory only during an active watch. It stores names, guesses, measured distance and scores in the browser on the device. On reload, **Continue trip** restores the game and **View standings** opens a finished trip. Tracking resumes when you tap **Resume mile**. Between miles, **Players** opens the roster. **New trip** uses the selected names and asks before replacing saved points.

## Checks

```sh
npm test
```

The deterministic tests cover distance along a route, jitter, interrupted fixes, pause and resume, the finish threshold, tied guesses and saved scores. Game assets and fonts are bundled locally.

The [mobile scoring rubric](docs/mobile-rubric.md) gives the acceptance criteria and results for the mobile design pass.

# One-Mile Challenge

A mobile guessing game for road-trip passengers. Tap **New game**, enter at least two names, then tap **Start** to see the first target. **Add** makes room for another passenger. Backing out of setup keeps your draft for this visit. **Players** lets you edit the roster while making guesses, and **Help** opens the rules.

Each mile reveals a random roadside target before everyone guesses. A trip uses all 60 targets before repeating one. Enter the guesses, tap **Start**, and allow location if prompted. During the mile, each tap on **+1** adds a target icon to your tally. **Undo** removes the last sighting. At the finish, review the count and tap **Score**. An exact guess earns two points and the closest guess earns one. Tied winners each get the award.

Open **Help** and choose **Demo** for an eight-second simulated drive, or append `?mode=demo` to the game URL. The demo supplies two sample players, Maya and Leo, with editable guesses. Tap the clicker for each sighting or watch to use the sample count. Select **Score** to see the scoreboard. Demo scores stay in the tab’s session storage. **Exit** returns to the real trip.

Select **End** on the scoreboard to see everyone’s final points. The highest total wins, and players with the same total share a place. Ending during a mile asks before discarding that unscored round. Final standings stay saved until you start a new trip.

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

Keep the game visible during the mile. Pausing, locking the phone or switching apps saves measured progress. Tap **Resume** to continue from the saved distance. When supported, the game requests a screen wake lock during tracking. The finish chime is optional.

The game keeps coordinates in memory only during an active watch. It stores names, guesses, measured distance and scores in the browser on the device. **Continue** opens an unfinished trip, and **Scores** opens a finished trip’s results. During an unfinished trip, tapping **New game** asks for confirmation before you enter names. The current trip stays saved until you tap **Start**. Tracking resumes when you tap **Resume**. Between miles, **Players** opens the roster and **New game** reuses the selected names.

## Checks

```sh
npm test
```

The deterministic tests cover distance along a route, jitter, interrupted fixes, pause and resume, the finish threshold, tied guesses and saved scores. Game assets and fonts are bundled locally.

The [mobile scoring rubric](docs/mobile-rubric.md) gives the acceptance criteria and results for the mobile design pass.

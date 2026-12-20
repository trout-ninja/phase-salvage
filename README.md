# Phase Salvage

A landscape touch synthesizer for playing and recording parts against a guitar track. Open its GitHub Pages link to play. Keep the source if you want to change the instrument, lessons, or look.

- [Just Play — first session](first-session.html) walks through playing a note, looping a recording and exporting a bass take.
- [Master the Instrument](master-manual.html) explains voice design, performance, learning, recording and editing.
- [MIT License](LICENSE) covers the original software and documentation. You can modify, redistribute and sell copies. Keep the copyright and license notices with distributed copies or substantial portions.

## Put your own copy on GitHub Pages

1. Extract the ZIP on your computer. Open the extracted folder until you can see **index.html** beside the JavaScript files.
2. Sign in to GitHub. Choose **+ → New repository**, name it **phase-salvage**, select **Public**, and create it. The ZIP supplies the README and MIT license. GitHub Free supports Pages with public repositories.
3. On the empty repository's Quick setup page, choose **uploading an existing file**. In an initialized repository choose **Add file → Upload files**. Drag the *contents* of the extracted app folder into GitHub, including its subfolders with their hierarchy intact. The repository's top level must contain **index.html** directly. Commit the files to **main**. If your default branch has another name, use it in step 4.
4. Open **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**, then **main** and **/(root)**. Select **Save**.
5. Watch **Actions** for the Pages deployment to finish. Return to **Settings → Pages → Visit site**. A project named phase-salvage normally has the address `https://YOURNAME.github.io/phase-salvage/`. Share that live link with musicians. Share the repository link with contributors.
6. Open the live site in **Safari on iPhone**. Select **Share → Add to Home Screen**, turn on **Open as Web App** if shown, and tap **Add**. If the action is hidden, check **Edit Actions** in the share sheet. Rotate the phone sideways and tap a note to start audio.

If the site shows the README or a 404, inspect the publishing branch and folder. If controls appear unstyled or silent, check that the asset and JavaScript files have the original spelling, capitalization and subfolders. **Settings → Pages** gives the definitive deployment URL, including the repository name.

Official instructions: [Create a Pages site](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site) · [Upload files](https://docs.github.com/en/repositories/working-with-files/managing-files/adding-a-file-to-a-repository) · [Choose a publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) · [Install a web app on iPhone](https://support.apple.com/guide/iphone/iphea86e5236/ios).

## When to branch, commit, fork or release

| Situation | What to do |
| --- | --- |
| You have an idea for your own project | Start a **branch** from an up-to-date main. Use a name such as `left-handed-pads`. This gives you an independent place to test that idea. |
| One change is working | Run `python3 tools/refresh-offline.py` after source edits, then **commit** the relevant files together, with a message such as “Mirror expression controls for left-hand play.” Commit again as you make progress. |
| You want to share a change on the live site | Open a **pull request** from the branch into main. Read the diff, test it, then merge. GitHub Pages publishes main again. Delete the merged feature branch if you like. |
| Someone wants their own independently published edition | They **fork** the repository once into their own account, then enable Pages on that fork. Their future changes can use branches inside it. The fork can send proposed improvements upstream by pull request. |
| You want a permanent checkpoint | Open **Releases → Draft a new release**. Choose or create a tag such as `v0.1.0` on the tested commit and describe what changed. Tags are useful for milestones. Pages continues to publish from its configured branch. |
| A merged change breaks playback | Use **Revert** on the merged pull request when available, or make a new commit that reverses the change. Merge the repair into main and wait for redeployment. |

For everyday additions, the rhythm is **branch → edit → test → commit → pull request → merge**. Use your current repository for as many features as you want. A fork is useful when you need a separately owned copy or need to contribute to a repository where you lack write access.

GitHub's guides: [Forks and branches](https://docs.github.com/en/pull-requests/reference/forks) · [Create a pull request](https://docs.github.com/en/pull-requests/how-tos/create-pull-requests/creating-a-pull-request) · [Manage releases](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository).

## First phone test

In **Play**, tap a low E to unlock audio, then tap **▶** to hear the included practice guitar loop. Double-strike a pad, hold **Ghost** with one thumb while tapping another note, then try **Mute**. Open **? → Just Play** for a guided pass through recording and WAV export. Open **Learn → Beginner** for the first sound-matching challenge.

## Run it locally on Fedora

From the directory that contains index.html:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open <http://localhost:8000/> in the same computer's browser. Use your HTTPS Pages link for the iPhone installation test. The modules load through an HTTP server; double-clicking index.html from the file manager can produce browser module-loading errors.

To test a feature branch on your own iPhone before changing the production site, run it locally through an HTTPS development server or publish your test copy to a separate Pages repository. A routine Pages site publishing main does not automatically provide a live URL for every branch.

## Where to change things

| Area | Starting files |
| --- | --- |
| Playing surface and visual finish | index.html, app.js and theme.css |
| Voices, signal routing and built-in pedals | engine.js |
| Sound editing and measurement | lab.js |
| Track looping, recording, versions and exports | recorder.js and tape-tools.js |
| Live expression and pedal switches | expression.js |
| Tutorial interactions and lesson content | learn.js and learn-data.js |
| First session, reference and source links | first-session.html, master-manual.html, manual-source.js |

The manuals' source buttons resolve to the owning repository on ordinary GitHub project Pages URLs. For a custom domain, set `customRepository` in manual-source.js to the repository URL. For a local copy, start here and look beside this README for the source files.

### Using AI to make a change

On a feature branch, give the assistant the project folder and name one observable goal. For example:

> In the playing-surface layout, add an optional larger Mute target for my right thumb. Preserve the existing left/right-hand setting, pitch grid and two-thumb slides. Show the changed files, how to undo the edit, and a short hands-on test.

After editing the app, its art or its manuals, run `python3 tools/refresh-offline.py` from the repository root before committing the release. The script regenerates `sw.js` with the new file list and cache version. Commit that generated file with the changes; the initial download already includes it. If you work only in GitHub’s browser interface, a Codespaces terminal or a local checkout can run this step. After deployment, open the instrument online, close its open tabs and Home Screen window, then open it again so the updated worker can activate. Verify your old saved data loads in the updated build.

Read the diff. Serve the result locally and on a phone when touch or audio is involved. Play repeated notes, slide across pads, release all touches and trigger Mute. Test saving and reopening a take if the change touches recording. Update the relevant manual paragraph alongside a control change. Share the tested commit through a pull request.

## Sharing and privacy

Your public repo contains the instrument. Each musician loads their own recordings in their browser. Sharing your Pages URL gives a friend access to the same code and an independent session. Keep original takes and guitar files out of the public source repository unless you intend to publish them. Export important work from the app before switching origins, clearing website data or changing phones.

Phase Salvage is a web instrument with built-in pedals. Hosting downloaded iOS AUv3 effects requires a native host. Bluetooth audio can make live touch playing feel late; compare the speaker or a wired output during your phone test.

# Phase Salvage

A landscape touch synthesizer for playing and recording parts against a guitar track. Open its GitHub Pages link to play. Keep the source if you want to change the instrument, lessons, or look.

- [Just Play — first session](first-session.html) walks through playing a note, looping a recording and exporting a bass take.
- [Master the Instrument](master-manual.html) explains voice design, performance, learning, recording and editing.
- [Academy](academy.html) teaches sound synthesis with live scopes (lessons, Pedal School, Chord Grid, Drum memory, practice games and workshop tools). It is linked from **Learn** and from the manuals.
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

### Install an update ZIP on your existing site

**v0.4 (Academy) note.** On GitHub, the icons, font and pictures belong in an **assets** folder and `refresh-offline.py` in a **tools** folder. If they sit at the top level of your repository, the instrument loses its font and icons, and the offline copy fails to install. To make the folder in the GitHub app or website, choose **Add file → Create new file**, type `assets/` (the slash makes the folder) and a name such as `assets/.keep`, then commit. Open the new **assets** folder and upload the files from the ZIP's assets folder there. Do the same for `tools/refresh-offline.py`. Then delete the old copies at the top level.

1. The v0.25.1 update adds Line up my playing (recordings match what you heard), quick adjustments and one-tap saving for both arps, dates on everything you save, retakes that keep held drones and arps, and a fairer first beat when recording. The v0.25.0 update adds the Sounds folder with picks in your own order, 12 arp presets, a second arp, the Final cut, one-tap undo for recordings, and play and stop at the top of Takes. The v0.24.0 update adds the ♩ button on Play, with tempo, tap tempo and every speed in one panel, a tempo of your own that stays put, working on several bars or sections at a time, takes that are saved when you stop partway with a way to carry on, and held keys that let go when the song starts. The v0.23.0 update adds 40 synth sounds built on twelve new raw waves, a filter wobble that follows the tempo, pitch drops, tunable FM and filter types. It takes the artist studies and near-copies out of the voice menus (songs that use them keep them), adds 15 drones and four sets, and makes Air on drones far quieter. The v0.22.0 update puts up to three drones on the bar with a sound menu each, adds drone chords, a quick menu you choose yourself, a Drones screen, a Synth screen with a play pad, and a Sound lab that takes any synth sound apart. A second note now always sounds when the held one has died away, a placed drone keeps its note when you change it, and Lab stays where it is after a change. The v0.21.0 update suggests bass sounds from what it measures in your song, out of every bass voice, and shows new ones when you ask. The v0.20.0 update makes free play one continuous take with delete and go again, adds a live spectrum that stays in view while you shape a drone, explains how to read waveforms and spectrums, gives every speed menu the same choices down to 1/32, and makes the all-together drone buttons start whichever drones are off, and keeps every drone on the note you gave it, saves every free play take by itself, and makes the drone octave buttons and the new Follow synth button move every linked drone. The v0.19.0 update keeps a take that was being recorded if the app crashes or is closed, offers to bring back what was running, lets you draw moves for the synth, and adds a quick guide with pictures under the ? button. The v0.18.0 update adds scenes that switch on the bar line, drones that follow your chords and a Same note setting for the drone keys, makes Oscillation move a drone's arp, and greys controls that are waiting for another one. The v0.17.0 update adds Smart roll, which suggests or invents drones, synths and arps that fit the song, a practice speed that keeps the pitch, and Why does this work? for your takes. The v0.16.0 update adds Latch for the arp, catches the last 30 seconds you played as an idea, gives every song its own sounds, and fixes drones sometimes missing from a take. The v0.15.0 update adds a SYNTH / ARP switch beside the pads, builds drones and the arp from start to finish in Lab, adds sets of three drones, a pattern maker for arps and a voice for each note of a chord, and starts every imported song on a clean slate after saving what you had. The v0.14.0 update adds a fourth drone, gives the synth arp and the drone arps a choice of voice (the same as the synth, any factory voice or one you saved), lets a drone follow the notes you play, and moves the Arp button where a phone always shows it. The v0.13.1 update makes room for the synth inside the drones, lets the last arp note, drone or pulse fade out, and fixes a synth arp that played only one note until a drone had been used. The v0.13.0 update adds Moves in Lab: play the song and change drone and arp controls at exact moments, by hand or by drawing. The v0.12.0 update makes long takes ready in seconds instead of minutes and plays three drones at once, each on its own key or moving together. It keeps drones, arps and beats locked to every bar, adds time signatures from 2/4 to 15/8, and starts free play and new songs on a blank slate. The v0.11.0 update adds song making: play one long run over a metronome, and it is cut into parts you can repeat, reorder, split or drop, then built into a song. It adds one Save & load sheet for synth sounds, drones and whole setups, carries your settings into new songs, and records drones by themselves over a song. The v0.10.1 update fixes Retake: it starts at once, extra taps no longer cancel it, the pads stay open during its lead-up, and the app recovers when the phone interrupts the sound. The v0.10.0 update gives drones, chords and beats their own track with a level, a Drones only export and undo, and merges the old Drone Lab into Lab → Drones. The v0.9.0 update adds Drone + Synth split keys, a new drone engine with ten recipes, and arpeggiators for the drone and the synth keys. It also moves the take rating buttons off the keys. The v0.8.1 update stops the freeze and stray taps when you accept a take, and makes every pulse and movement control on the drones respond. The v0.8.0 update adds Replay (go through every take and approve or disapprove), take ratings, Fix this spot, Hear all, and replacing the bass in a part that already has some. The v0.7.0 update keeps the song and the bass on separate tracks, so the Song and Bass sliders always control one each, and adds a Final mix screen with part levels, a loudness check and saving as a full mix, bass only or song only. Older songs are separated automatically. The v0.6.3 update added a Bass slider for listening level, separate from the synth level saved in a take, and mixes accepted takes at the balance you hear. The v0.6.2 update added a Proceed to next section? prompt that plays the song from the beginning into the next take, locked pads that open just before it, recorded lead-in notes, an optional fade of the last take under them, and Skip ahead. The v0.6.1 update added A, B and C sliders (playback start, take start, take end) that can lock to sections, bars or beats, a What next? choice after you accept a take, a take box on Play, and sound on an iPhone in silent mode (iOS 17 and later). The v0.6.0 update added the recording cycle (red while you record, green while the take plays back, then Retake or Accept), a silent count-in, a choice of where the music starts before a take, a Song volume slider on Play, and automatic saving that includes unkept takes. The v0.5.0 update added song structure (cut a song into Intro, Verse, Chorus… or work free form), ✓ Approve with bounce (each approved take is mixed into the track as SONG-take-01, -02… and the next loop starts where the last one ended), drones, chord presets, a metronome and beat machine on Play (made in Lab), four pedal slots beside the keys, a sideways Play layout without the title bar, editing a voice in Lab while a take loops, a fix for held notes when the key changes, legend notes on the bass suggestions and five synth-wizard studies in Bass methods. It also captures drones, chords and beats with each take so they can go into bounces and exports, double-checks the tempo when finding song parts, and gives the instrument its salvage look: a twice-as-thick weathered bezel with rust, dried paint and dust, a different pane of dusty, cracked glass for each screen, and a reminder in portrait to turn sideways. It adds four new files, **play-extras.js**, **play-extras.css**, **salvage-fx.js** and **salvage-fx.css**, which go at the top level beside index.html. The v0.4.2 update opened the analyzer after loading and made suggestions and key changes apply at once. The v0.4.1 update reorganizes **Takes** into song folders, sections with lead-ins, "Song with my takes" and a whole-bass-part WAV export, and makes an imported song's loop the whole track. The v0.4.0 update before it added the Academy (lessons, Pedal School, Chord Grid, Drone Lab, games, tools), undo and redo for sounds, takes and B–C edits, whole-take keeping, and the landscape resize fix. It also includes everything in v0.3 (waveform and song analysis, artist study presets, saved voices, single-pass review, the transport restart button). Extract the cumulative ZIP in Files. In your GitHub repository, open the branch menu that says **main** and create a branch such as `bass-performance-update` from main.
2. On that branch, choose **Add file → Upload files**. Put the extracted top-level files beside the existing **index.html** and keep the **assets** files inside the existing **assets** folder. On a phone, you can commit the top-level files first, open **assets** in GitHub and upload its files in a second commit on the same branch.
3. Open a pull request with **main** as the base and your update branch as the compare branch. Merge it when ready. The existing Pages configuration will publish the new version at the same address.
4. When the Pages deployment has finished, open your site online once. Close any open instrument tabs and its Home Screen window, then reopen it. On Play, set **Ghost** to **Latch** in **Controls → Strike controls**, tap Ghost once and play a few notes. Tap it again, record a riff, then tap **★ Keep** (it saves the whole take when the loop reaches B) and **Hear take** to hear it back.

GitHub's guides: [Forks and branches](https://docs.github.com/en/pull-requests/reference/forks) · [Create a pull request](https://docs.github.com/en/pull-requests/how-tos/create-pull-requests/creating-a-pull-request) · [Manage releases](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository).

## First phone test

In **Play**, tap a low E to unlock audio, then tap **▶** to hear the included practice guitar loop. Double-strike a pad, hold **Ghost** with one thumb while tapping another note, then try **Mute**. Open **? → Just Play** for a guided pass through recording and WAV export. Open **Learn → Beginner** for the first sound-matching challenge. In **Learn → Bass methods**, each artist study includes **Hear preset phrase** and **Use voice on Play**. Try one over the guitar in **Take mode → One take**. Record between A and B, hear the pass back, then choose **Keep take** or **Retake**. Tap **↶ Restart** for a fresh entrance.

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
| Playing surface, pad ranges and visual finish | index.html, app.js, pad-range.js and theme.css |
| Factory voices, families, signal routing and pedals | engine.js, voice-menu.js and voice-storage.js |
| Hold/latch articulation and input handling | strike-controls.js and touch-guard.js |
| Audition after adjustments and typed values | adjustment.js |
| Sound editing and measurement | lab.js |
| Song analysis, recording, versions and exports | recorder.js and tape-tools.js |
| Play waveform, loop highlights, zoom and nudging | play-loop.js and play-loop.css |
| Hear take controls and recorded note overlay | take-playback.js and bass-line.js |
| Live bass waveform and spectrum | bass-monitor.js |
| Live expression and pedal switches | expression.js |
| Tutorial interactions and lesson content | learn.js and learn-data.js |
| First session, reference and source links | first-session.html, master-manual.html, manual-source.js |
| Academy shell, lesson path, Pedal School pages, Send to Play | academy.html, academy-app.js, academy.css |
| Academy sound engine (synth, drums, plucks, WAV recorder) and pedals | academy-engine.js, academy-pedals.js |
| Academy scopes, spectra and plots; controls, pads and lesson bench | academy-viz.js, academy-ui.js |
| Academy lessons, pedal lessons, glossary, riffs, AD-01 cards | academy-content.js |
| Chord Grid and chord sequencer | academy-chords.js |
| Drum memory, practice games, workshop tools | academy-drone.js, academy-games.js, academy-workshop.js |

The manuals' source buttons resolve to the owning repository on ordinary GitHub project Pages URLs. For a custom domain, set `customRepository` in manual-source.js to the repository URL. For a local copy, start here and look beside this README for the source files.

### Using AI to make a change

On a feature branch, give the assistant the project folder and name one observable goal. For example:

> In the playing-surface layout, add an optional larger Mute target for my right thumb. Preserve the existing left/right-hand setting, pitch grid and two-thumb slides. Show the changed files, how to undo the edit, and a short hands-on test.

After editing the app, its art or its manuals, run `python3 tools/refresh-offline.py` from the repository root before committing the release. The script regenerates `sw.js` with the new file list and cache version. Commit that generated file with the changes; the initial download already includes it. If you work only in GitHub’s browser interface, a Codespaces terminal or a local checkout can run this step. After deployment, open the instrument online, close its open tabs and Home Screen window, then open it again so the updated worker can activate. Verify your old saved data loads in the updated build.

Read the diff. Serve the result locally and on a phone when touch or audio is involved. Play repeated notes, slide across pads, release all touches and trigger Mute. Test saving and reopening a take if the change touches recording. Update the relevant manual paragraph alongside a control change. Share the tested commit through a pull request.

## Sharing and privacy

Your public repo contains the instrument. Each musician loads their own recordings in their browser. Sharing your Pages URL gives a friend access to the same code and an independent session. Keep original takes and guitar files out of the public source repository unless you intend to publish them. Export important work from the app before switching origins, clearing website data or changing phones.

Phase Salvage is a web instrument with built-in pedals. Hosting downloaded iOS AUv3 effects requires a native host. Bluetooth audio can make live touch playing feel late; compare the speaker or a wired output during your phone test.

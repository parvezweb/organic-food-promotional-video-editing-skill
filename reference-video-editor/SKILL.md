---
name: reference-video-editor
description: Edit finished vertical videos (Reels, Shorts, TikTok, Facebook ads) from the user's own raw footage in the style of reference videos they like. Transcribes Bangla clips, matches them to the script, picks the best takes, cuts them, adds b-roll with flash cuts, pop-in word-by-word captions, big text behind the presenter (cut-out), labels, logo, contact bar, address cards, colour grade, music and sound effects, then checks the result. On a fresh install it first guides the user step by step through tools, footage, script, brand details, stock footage, music and effects that are missing. Use whenever the user gives raw footage, clips, a script or sample videos and wants an edited video, or says "ভিডিও এডিট করে দাও", "র ফুটেজ থেকে ভিডিও বানাও", "এই ভিডিওর মতো করে এডিট করো", "আনকাট ভিডিও", "রিলস বানাও", "ক্যাপশন বসাও", "ভিডিও এডিটিং সেটআপ", also for Pure DryFruits videos. Not for animation made from nothing (use hyperframes).
---

# Reference video editor

The user supplies raw footage, usually a script, and one or more finished videos they like. Return finished videos that look like they came from the same editor, with cleaner choices. Reply in the user's language, in plain words; they judge videos, not commands.

This skill works in Claude Code and in Google Antigravity. Every path below is relative to this skill's own folder (the one holding this SKILL.md): run scripts as `node <skill-folder>/scripts/<name>.mjs` from the work folder. Commands that take minutes (transcribe, render) run in the background or in a terminal the user can see; check on them instead of waiting blindly. To show the user a video or picture, give its path or open it with the system's default app.

Scripts are in `scripts/`, run with `node`. They need Node, ffmpeg, Chrome and, for text behind the person, `npx hyperframes` (fetched by npm). Sources are read, never changed, moved or overwritten. Bundled: `assets/sounds/` (music and effects), `presets/` (studied brands), `examples/` (a complete project.json).

## What decides the result

1. **The recording is the truth, the script is the guide.** Presenters rephrase, and their own words often work better. Follow the script for topic order, key points, spelling, names and numbers; use what was actually said for the cut and the captions. Never caption words nobody spoke.
2. **The best complete take wins,** not the first one found.
3. **The viewer sees what is being talked about.** Every product name gets its picture when the footage has one.
4. **The style comes from measured references,** not from a general idea of a reel.

## Steps

### 0. First run: guide the user
On a new computer, a new account, or whenever the user seems unsure what to give, read `references/setup-and-intake.md` and follow it before anything else: check the tools with doctor.mjs, show a ✅/❌ checklist of footage, references, script, brand details, b-roll, music, effects and voice, ask only for what is missing in one message, say how each missing item will be covered, and give a time estimate. Skip what is already settled in the conversation.

### 1. Collect
Find out which files are raw footage, which are references, where the script is and how many videos are wanted. Infer it from folder names and contents; ask only about what stays unclear, in one message. If the user says not to edit yet, stop after analysis and the plan.

Run `node scripts/doctor.mjs`. When something is missing, show the user its name, size, source and purpose, and run `doctor.mjs --install` only after they agree.

Work in a new folder beside the footage, `_edit/<video-name>/`, with `analysis/`, `transcripts/`, `project.json` and `out/`.

### 2. Study the references
A brand with a preset (`presets/<name>/GUIDE.md` and `style.json`) is already studied: read those, and analyse only references that are new. The list now: `pure-dryfruits`.

Otherwise run `node scripts/analyze.mjs <references> --out <work>/analysis/ref`, open every contact sheet, and pull full-size frames of captions, cards and the outro. Write down:
- structure with times: hook, introduction, product, proof, offer, contact, outro
- shot length in each part, kinds of shot, transitions
- captions: position, size, colours, words per line, how they appear, what is highlighted
- fixed elements and their pixel positions, cards, outro
- sound: music or none, effects, loudness
- weaknesses worth improving

Save it as a new preset (see the end of `references/project-format.md`) so the next video starts from there.

### 3. Study the raw footage
- `node scripts/analyze.mjs <raw> --out <work>/analysis/raw`, then look at **all** the sheets. Log each clip: who or what is visible, the action, steadiness, focus, usable ranges.
- `node scripts/transcribe.mjs <raw> --out <work>/transcripts --lang bn`. Run it in the background. Do not pass `--prompt-file` with the Bangla engine: on real footage it made the fine-tuned model output nothing but garbage letters. For Bangla it uses the Bengali.AI Whisper model: Silero finds each stretch of speech, stretches are joined into pieces of up to 8 s, and each piece is written out on its own. On a clear shop recording it got nearly every word right; phrase starts and ends are measured, word times are spread over the voiced parts and landed within about 0.1 s. It takes about 4 times the clip length on an i5 laptop. Each segment also lists its `voiced` stretches, which are the safe places to cut between.
- Read every transcript beside the script. Names still come out misspelt now and then ("বিল্লার লালী" for "বিল্লাল ঢালী"), so spelling in captions comes from the script, and any line that stays unclear goes to the user as a question, not a guess.
- Several takes of one line show up as near-identical text in different places: compare them by completeness, stumbles, and the picture.
- Mark every spoken stretch **on camera** or **reading**. On camera: the presenter looks into the lens or shows the product while talking; keep him on screen, with product inserts. Reading: eyes down on a paper or card; keep the voice and cover the whole stretch with b-roll of the thing being named (see "Reading from a paper" in `references/editing-craft.md`). Footage often has both inside one clip: talks to camera, bends away, then reads.
- Look at every stock clip too: `analyze.mjs` on the stock folder, or one 6-frame strip per clip, and note what each shows (which variety, hands, close-up, shop). Stock from the same camera is usually sideways too: give its `broll` entries `rotate: -90` and check one frame.
- Script lines marked voice-over only are often never recorded. List them for the user as missing; never fill them with someone else's voice.

### 4. Plan, then get a yes
Read `references/editing-craft.md`. Match script lines to takes and show the user a short plan:

| # | Part | What is said | Clip and time | Picture over it |
|---|---|---|---|---|

Add: which stretches are on camera and which are covered because he reads, the hook, expected length, script lines with no usable take, lines the presenter added that are worth keeping, places where a shot is missing, any price, phone or address that differs between script, speech and preset, and any risky health claim. Wait for the user's agreement before rendering, unless they asked for the finished video without stops. For several videos, plan all of them, finish one, get approval on it, then do the rest: a wrong style choice is cheap to fix once.

### 5. Build
Write `project.json` following `references/project-format.md`; `examples/return-guarantee-project.json` is a complete approved one. Tie captions, labels, b-roll and effects to speech with `seg`.

- Captions: write `fixes.json` (misheard words → script spelling, keywords to highlight) and run `node scripts/make-captions.mjs project.json --fixes fixes.json`. Read every printed line against the recording and the script, and correct the rest by hand.
- Copy the sounds you use from `assets/sounds/` into the work folder's `audio/`.
- Style that users liked (Pure DryFruits v2, in its GUIDE.md):
  - **Never put a headline over a face.** Use `behind[]`: big 1-2 line words behind the presenter, 4-5 times a minute on the key promises, each with an impact sound. Pull a frame and check the face is clear and the words readable. It works only when the head sits low enough (its top below about y 400): when the presenter leans in and the head reaches the top of the frame, the head hides the words, so use a `labels[]` entry there instead.
  - When the presenter reads, the opening hook can be built from his voice over a fast montage of the best product shots (1.2-1.7 s each, flash and whoosh on every cut) with a `hooks[]` question; there is no face to cover.
  - Product videos with several varieties: a numbered label per variety ("০১ • গোল্ডেন কিশমিশ") and a recap headline at the end.
  - Captions `look: "pop"`: words pop in as spoken, the latest one yellow, keywords in a tilted box.
  - B-roll every 4-6 s with a slow zoom, a 0.16 s `flashes[]` entry and a whoosh on its first frame.
  - A warm, punchy grade (see GUIDE.md); turn it off with `grade: ""` on shots taken from finished videos.
  - Light music around gain -23; effects only on visible events.

- `node scripts/render.mjs project.json --check` finds mistakes without rendering. B-roll ends within 3 frames of the next b-roll or a segment edge are snapped together, so back-to-back b-roll needs no frame arithmetic.
- `node scripts/render.mjs project.json --out out/draft.mp4 --draft` gives a quick small version. `--from` and `--to` limit it to a part.
- `node scripts/render.mjs project.json --out out/<name>-v1.mp4` makes the final. Run it in the background. Unchanged shots are reused, so a correction costs much less than the first render. Cut-outs are made again for the final (they follow the base picture), about 2-3 min per span.

Give each delivered version a new number; keep the earlier ones.

### 6. Check your own work
Run `node scripts/qa.mjs <video> --project project.json --out qa` on the draft and again on the final, and look at every sheet. `LOOK` marks something to examine, not always a fault (a still picture in a product list counts as frozen).

Then compare with the reference frames side by side and confirm:
- no cut lands inside a word, no flash of a wrong shot, no visible jump
- captions match the speech, spelling is right, joined letters are intact, nothing covers a face or product
- the right product is on screen for every name
- phone, address, price and website are correct, digit by digit
- logo, bar and outro sit where they do in the reference, and no old logo shows beside the new one

You cannot hear the video, so check sound by measurement:
- `qa.mjs` measures the level 20-100 ms on each side of every join. "end cut while speaking" means a word is cut off; "next piece starts mid-sound" means a first syllable is clipped. Move that `out` later or that `in` earlier into the pause and render again. It also reports distortion and background against speech level, and draws `sound-spectrum.png`: look at it for hum (a steady line), hiss (haze high up), music or a sudden change of room sound at a join.
- Transcribe the draft and compare it with the planned words: a cut word shows up missing or garbled.
- Tell the user which few seconds to listen to before approving.

### 7. Deliver
Send the draft first, then the final after approval. Say what you chose and why in a few lines, what could not be verified, and what extra footage would make it better. When the user corrects something that would apply to every video, add it to the preset's `GUIDE.md`.

## Limits to state plainly
- Word times inside a phrase are estimated from the voiced parts (about 0.1 s off in tests); adjust `t` where a word lights up early or late.
- Do not alter a real person's face, body or words: no voice cloning, and no joining fragments so that someone says what they did not say.
- A written script without a recording has no voice. Ask for a recording.

# First run and intake: guide the user step by step

The user may open this skill on a fresh account or a new computer, with nothing installed and no idea what the editor needs. Lead them. Ask in their language (Bangla by default), one short step at a time, and say after each step what is done and what comes next. Never ask for something you can find yourself in their folders.

## Where this works
The skill runs programs on the user's own computer, so the agent needs a terminal and file access. Two apps are known to work with this same folder:

| App | Install the skill folder to | Notes |
|---|---|---|
| **Claude Code** (Code tab of the Claude desktop app, or `claude` in a terminal; paid plan) | `%USERPROFILE%\.claude\skills\reference-video-editor\` (Windows) or `~/.claude/skills/...`; or Settings → Skills → upload the `.skill` file | |
| **Google Antigravity** (IDE or CLI) | all projects: `%USERPROFILE%\.gemini\config\skills\reference-video-editor\` (IDE), `~/.gemini/antigravity-cli/skills/...` (CLI); one project: `<workspace>/.agents/skills/reference-video-editor/` | open the footage folder as the workspace; allow the agent to run terminal commands; the skill is picked up when the request matches its description, or say "use the reference-video-editor skill" |

`install.ps1` (Windows) and `install.sh` (macOS/Linux) in the repository copy the folder to both places. A plain web chat or mobile app cannot run ffmpeg on the user's machine: if the session has no way to run commands, say so in one message and point to the table above.

Tested on Windows 11 with an i5 laptop and 8 GB RAM, in Claude Code. Bangla transcription is set up for Windows; on macOS it needs `brew install whisper-cpp` (doctor.mjs says how).

## Step A: tools (once per computer)
Run `node scripts/doctor.mjs` (from the skill folder). If `node` itself is missing, nothing runs: ask the user to install Node.js LTS first (`winget install OpenJS.NodeJS.LTS`, or nodejs.org), then reopen Claude.

Show what is missing as a table and get a yes before installing anything:

| What | Size | Why | How |
|---|---|---|---|
| Node.js 22+ | ~30 MB | runs the scripts | `winget install OpenJS.NodeJS.LTS` |
| ffmpeg (full build, 8+) | ~100 MB | cuts, colour, sound, encoding | `winget install Gyan.FFmpeg` |
| Chrome or Edge | already on most PCs | draws captions and cards | |
| Bangla speech model + whisper-cli + Silero + font | ~550 MB | Bangla transcript with word times | `node scripts/doctor.mjs --install` |
| HyperFrames (npm) | ~200 MB on first use | cuts the person out for text-behind-person | downloads itself the first time a `behind` entry renders |

After winget installs, the terminal must be reopened (or the agent app restarted) before `ffmpeg` is found. Run doctor again until every row says OK. Time to tell the user: 10-20 minutes on a normal connection.

## Step B: what the video needs, as a checklist
Look in the folder first (`analysis` of names, sizes, lengths), then show the user this list with ✅ for what you found and ❌ for what is missing, and ask only for the ❌ items, in one message.

| # | Item | Needed? | If missing |
|---|---|---|---|
| 1 | **Raw footage** (uncut clips of the presenter) | required | nothing to edit; ask for it |
| 2 | **Reference videos** (1-2 finished videos in the wanted style) | required unless a preset exists (`presets/`) | use the preset; for a new brand ask for one |
| 3 | **Script** (text, .docx, .txt, or pasted) | strongly advised | edit from the recording alone; captions then follow the speech and need closer checking |
| 4 | **Brand details**: name spelled exactly, logo (PNG), phone, address, website, colours | required for cards and bar | take them from the preset; otherwise ask, never guess digits |
| 5 | **Stock / b-roll footage** (product close-ups, pouring, packing, shop) | advised: a reel needs a cut every 4-6 s | in order: (a) the user's own extra clips, (b) clean moments from the reference videos, (c) the user films 5-10 short shots (list them exactly: "hand opening the parcel, 3 s"), (d) free stock with a commercial licence (Pexels, Pixabay) only with the user's OK for each download |
| 6 | **Background music** | advised | (a) the user's licensed track, (b) bundled `assets/sounds/music-emotional-light.mp3` (made for this skill with ElevenLabs), (c) an ElevenLabs music generation if that connector is on (costs credits; say the cost first), (d) none. Never a popular song: ads get muted |
| 7 | **Sound effects** | optional | bundled `assets/sounds/`: whoosh, pop, impact, chime, typing, parcel. More from ElevenLabs sound effects (about 17 credits each) or freesound.org / Pixabay with licence check |
| 8 | **Voice** | comes from the footage | the presenter's own voice is used. A separate clean voice recording (`voice` in project.json) is fine. No voice cloning, no AI voice pretending to be the presenter |
| 9 | **Format and length** | ask if unclear | default 9:16 reel, 1080×1920, 45-75 s |
| 10 | **Outro** | optional | the preset's outro, or none |

Connectors: generated music or effects need an ElevenLabs tool in the session (in Claude: Settings → Connectors → ElevenLabs; in Antigravity: the ElevenLabs MCP server in the MCP settings). Without one, use the bundled sounds.

## Step C: confirm and estimate
Before starting, tell the user in a few lines: what you will make, which items are missing and how you will cover each, and the time. On an i5 laptop with 8 GB RAM, for a 1-minute reel from about 3 minutes of footage:

| Stage | Time |
|---|---|
| Analysis of clips and references | 3-5 min |
| Bangla transcription | about 4 × footage length (3 min of footage ≈ 12-15 min) |
| Plan (needs the user's yes) | waits for the user |
| Draft render (540×960) | 3-8 min |
| Person cut-out for text-behind (per 2-4 s span) | 2-3 min each, cached |
| Final render 1080×1920 + QA | 10-15 min |
| **Total** | **about 45-75 min**, plus the user's review |

Then work through SKILL.md steps 2-7. Keep the user posted at each stage in one line.

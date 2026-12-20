# project.json

One file describes one finished video. Paths are absolute or relative to the file. Coordinates are in a 1080x1920 frame whatever the output size.

```json
{
  "preset": "pure-dryfruits",
  "size": [1080, 1920], "fps": 25, "loudness": -14,
  "grade": "eq=contrast=1.06:saturation=1.12",
  "segments": [
    { "id": "hook", "src": "D:/raw/C0101.MP4", "in": 12.40, "out": 15.92 },
    { "id": "intro", "src": "D:/raw/C0102.MP4", "in": 3.10, "out": 9.84, "zoom": [1, 1.06], "crop": { "x": 0.5, "y": 0.35, "scale": 1.15 } }
  ],
  "broll": [
    { "seg": "intro", "at": 5.2, "dur": 2.0, "src": "D:/raw/C0110.MP4", "in": 4.0 },
    { "seg": "intro", "at": 7.2, "dur": 1.2, "src": "img/almond.png", "fit": "contain", "bg": "white", "zoom": [1, 1.08] }
  ],
  "hooks": [ { "seg": "hook", "start": 12.40, "end": 15.0, "lines": ["বিচি ছাড়া", "খুরমা খেজুর"] } ],
  "captions": [
    { "seg": "hook", "start": 12.5, "end": 14.1,
      "lines": [ [ { "w": "খেজুর", "t": 12.5 }, { "w": "খেতে", "t": 12.9 } ], [ { "w": "ভালোবাসেন", "t": 13.3, "hl": true } ] ] }
  ],
  "labels": [ { "seg": "intro", "start": 7.2, "end": 8.4, "text": "কাঠবাদাম" } ],
  "cards": [ { "start": 50, "end": 54, "lines": ["01923134103", "www.example.com"] } ],
  "music": { "src": "music.mp3", "gain": -20 },
  "sfx": [ { "seg": "intro", "at": 7.2, "src": "pop.wav", "gain": -16 } ],
  "behind": [ { "seg": "hook", "start": 12.45, "end": 15.0, "lines": ["বিচি ছাড়া", "খুরমা খেজুর"], "size": 130, "top": 230 } ],
  "flashes": [ { "seg": "intro", "start": 5.2, "end": 5.36 } ]
}
```

## Times

With `"seg"`, every time in that entry (`start`, `end`, `at`, word `t`) is in seconds **of that segment's source file**: the numbers read straight from the transcript. Changing another cut then moves nothing out of sync, so use `seg` for everything tied to speech. Without `seg`, times are seconds of the finished video.

## Fields

| Field | Meaning |
|---|---|
| `segments[]` | Main track, in order. `in`/`out` source seconds. Optional `speed`, `gain` (dB), `audio: false`, `flip`, `rotate` (90, -90, 180: for phones filmed sideways with no rotation tag) |
| `broll[]` | Picture laid over the main track; main sound continues. `at`, `dur` in seconds; `in` is the source start. Takes `rotate`, `crop`, `zoom`, `grade` like a segment. Ends within 3 frames of the next b-roll or a segment edge snap to it |
| `crop` | `x`,`y` 0-1 pick the part kept, `scale` above 1 punches in |
| `zoom` | `[from, to]` slow move across the shot, e.g. `[1, 1.06]`. Both at least 1 |
| `fit` | `cover` (default) or `contain` with `bg`: `blur`, or a colour name |
| `grade` | ffmpeg filter for the whole video; on a segment or b-roll it replaces the global one, `""` turns it off |
| `captions[]` | Words start dim and light up at `t`. `hl: true` puts the word in the accent box; neighbours join |
| `labels[]` | Product name, rises in. `look`: `box` or `plain` |
| `cards[]` | Typed-in contact or address card. Optional `size`, `bottom`, `cps` |
| `hooks[]` | Big opening headline in boxes, drawn over everything. It can cover a face: prefer `behind` for a talking head |
| `behind[]` | Big words drawn **behind the person**: `start`, `end`, `lines` (1-2), optional `size`, `top`, `cutout: false`. The person is cut out of that span with `hyperframes remove-background` (about 0.7 frames a second on a laptop CPU, cached) and laid back over the words. Line 1 uses `behind.color`, line 2 `behind.color2` at 0.82 of the size. Captions, labels and hooks hide while it shows. Set `top` so the lower part of the letters goes behind the head yet the words stay readable; check a frame |
| `flashes[]` | `start`, `end`: a white flash fading from 55 %, about 0.16 s, on a b-roll cut |
| `voice` | Separate voice recording `{src, at, gain}`; replaces the sound of all segments |
| `music` | Loops, ducks under the voice, fades before the outro |
| `sfx[]` | `at`, `src`, `gain`; optional `dur` cuts a long effect short with a fade |
| `outro: false` | Leaves out the preset's outro |
| `voiceFilter` | Replaces the default speech cleanup; `""` for none |
| `crf`, `x264Preset` | Final encode, default 18 and `medium` |
| `style` | Overrides preset values |

## style.json (a preset, or `style` in a project)

`font` (.ttf/.otf), `logo {src,x,y,w,round}`, `bar {src,h}`, `outro {src,gain}`, `caption {look,size,line,bottom,color,dim,accent,accentText,active}` (`look: "pop"`: each word pops in when spoken, the latest one in `active` colour, outlined; default look: the whole caption shows dim and words light up), `behind {top,size,color,color2}`, `label {size,bottom,color,accent,look}`, `card {size,bottom,bg,color,cps}`, `hook {top,size,bg,color,bg2,color2}`. `bottom` is the y position of the lower edge.

To make a preset for another brand: folder `presets/<name>/` with `style.json`, the images it names, and `GUIDE.md`.


Full real examples: `examples/return-guarantee-project.json` (talking head with b-roll, ~60 s) and `examples/kismis-five-varieties-project.json` (five product varieties, reading parts covered with stock, ~2 min; its caption fixes in `examples/kismis-fixes.json`).

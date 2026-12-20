# Editing craft

## Choosing the take
A presenter usually says a line several times; the last complete take is often the best, but check it. Rank takes by: the sentence is complete and correct, no stumble or "আবার বলি", clear sound, eyes on camera, hands and product steady. Reject takes that start mid-word or where someone talks off camera. Note every rejected take with its time, so the user can ask for another one.

## Where to cut
- In point 0.08-0.15 s before the first sound of the sentence; out point 0.15-0.25 s after the last. Tighter clips consonants, looser drags.
- Between sentences leave 0.1-0.3 s. Remove pauses over about 0.5 s, repeated words and "উম", unless a pause gives a product action time to finish.
- Two pieces of the same framing joined directly make a jump. Cover the join with b-roll, or change the size of the second piece by at least 15% (`crop.scale` 1.15-1.25).
- Cut on an action: the hand enters the dates, the packet starts to pour.
- **Never join two parts of one sentence across a long pause** to shorten it ("এই হল আমাদের পাঁচ … ধরনের কিশমিশের সংগ্রহ"). The voice changes pitch and breath across the pause and the join sounds broken even when no word is cut. Cut between sentences, or drop the sentence, or start at a later phrase that begins after a clean silence.
- To find a clean silence, measure loudness every 50 ms (`astats` RMS); speech sits around -10 to -25 dB, a real gap below -45 dB for at least 0.2 s. Transcript word times inside a phrase are estimates and can be 0.3 s off.
- Whisper phrase times can be off by a few tenths. Set cut points against the pause list in `analysis.md`, which is measured.

## B-roll
- Show the thing while its name is spoken, starting 0-0.2 s before the word.
- 1.2-3 s for moving shots, 0.8-1.2 s for pictures in a fast product list.
- Keep the face on screen for the greeting, for a promise and for the call to act.
- Do not show the wrong product. When the right shot does not exist, stay on the presenter and tell the user what to film.
- Do not use the same shot twice within 20 s.

## Reading from a paper
Presenters often read the longer lines from a paper or a cardboard sheet held low: the eyes drop, the head bends. Those seconds look weak, so:
- Keep the voice and cover the whole stretch with b-roll, from its first to its last frame; split it into shots of 1.5-3 s, each matched to what is being said (the variety named, the box being opened, a close-up for "দেখতে খুব সুন্দর").
- Keep the presenter on screen where he talks into the lens or shows the product in his hands; add one short product insert there at most.
- Clips often go: talks to camera, bends away (dead seconds, cut them), then reads. Split such a clip into two segments.
- A hook spoken while reading becomes a montage of the strongest product shots under the voice.

## Shots taken from finished videos
They already carry a logo, a bar and perhaps captions.
- Use only moments without captions or labels, or crop the caption out (`crop.scale` 1.35 or more with `y: 0`), and look at the result.
- At `scale` 1 with the same preset, the new logo and bar cover the old ones exactly. Any other crop or a `zoom` makes the old ones show beside the new.
- They are compressed once already, so prefer raw footage.

## Captions
- Write what is actually said, with the spelling of the user's script. Whisper often misspells Bangla and product names; never paste its text unread.
- 2-5 words a line, at most 2 lines, broken where the speaker breathes. Split a caption that stays over 3 s.
- Highlight one idea per caption: product name, benefit, price, offer. Highlighting everything highlights nothing.
- Keep prices, phone numbers, addresses and weights exactly as the user gave them, and compare them digit by digit.

## Hook
The first 2 seconds decide whether people stay. Open on the most attractive product movement or the strongest sentence, not on a greeting, with a headline of 2-5 words placed behind the presenter (`behind`), never over the face.

## Colour
Shop tube lights give a grey-green cast. Start with `eq=contrast=1.06:saturation=1.12,colorbalance=gm=-0.03:rm=0.02`, compare a frame before and after, and judge by skin and by products whose colour is known. Product colour must stay true; buyers complain about the opposite.

## Sound
Voice leads. Music starts near -20 dB gain and goes lower if any word becomes harder to follow. Put effects only on visible events: a label appearing, a card, a transition. Use music and effects the user supplied or whose licence allows commercial use, because ads with unlicensed songs get muted or taken down. With neither, deliver without music and say so.

## Claims
Health claims ("রোগ সারায়", "ওজন কমায়") can get food ads rejected and can mislead buyers. Do not add any that the presenter did not say, do not put them in a headline, and point out risky ones to the user.

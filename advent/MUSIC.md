# Advent page music

All three tracks are by Kevin MacLeod (incompetech.com), licensed CC BY 4.0
(https://creativecommons.org/licenses/by/4.0/). Retrieved 2026-11-28.
Licence statement: https://incompetech.com/music/royalty-free/licenses/ ("Free use requires
attribution (CC BY 4.0)"; also https://incompetech.com/llms.txt). Catalogue data:
https://incompetech.com/music/royalty-free/pieces.json. Audio downloaded from
https://incompetech.com/music/royalty-free/mp3-royaltyfree/<filename>.

Compositions: Adeste Fideles (trad., PD), Sugar Plum Fairy (Tchaikovsky, PD), We Wish You a Merry
Christmas (trad., PD). Recordings/arrangements: Kevin MacLeod, CC BY 4.0.
Instrumental status comes from the catalogue instrument lists (no vocals listed); not listened to.

Attribution block (required, show on the page; one per track):

| File | Title | Source | Attribution line |
|---|---|---|---|
| music-01 | Adeste Fideles Waltz (Music Box, Cello, Trumpet; ISRC USUAN2100021) | https://incompetech.com/music/royalty-free/index.html?isrc=USUAN2100021 | "Adeste Fideles Waltz" Kevin MacLeod (incompetech.com) Licensed under Creative Commons: By Attribution 4.0 License http://creativecommons.org/licenses/by/4.0/ |
| music-02 | Dance of the Sugar Plum Fairies (Full Orchestra, Celesta; ISRC USUAN1100270) | https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100270 | "Dance of the Sugar Plum Fairies" Kevin MacLeod (incompetech.com) Licensed under Creative Commons: By Attribution 4.0 License http://creativecommons.org/licenses/by/4.0/ |
| music-03 | We Wish You a Merry Christmas (Oboe, Celesta, Strings, Glockenspiel, light drum kit; ISRC USUAN1100369) | https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100369 | "We Wish You a Merry Christmas" Kevin MacLeod (incompetech.com) Licensed under Creative Commons: By Attribution 4.0 License http://creativecommons.org/licenses/by/4.0/ |

Changes made (CC BY asks for this to be indicated): trimmed silence, loudness-normalised, faded in/out, re-encoded.

## ffmpeg commands

Per track (`$f` = downloaded mp3, `$n` = music-0N):

```
ffmpeg -y -i $f.mp3 -af "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.1,areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.1,areverse,loudnorm=I=-18:TP=-2:LRA=11" -ar 48000 -ac 2 -c:a pcm_s16le t_$n.wav
# $fo = wav duration - 3
ffmpeg -y -i t_$n.wav -af "afade=t=in:d=1.5,afade=t=out:st=$fo:d=3" -ac 2 -c:a aac -b:a 128k -movflags +faststart $n.m4a
ffmpeg -y -i t_$n.wav -af "afade=t=in:d=1.5,afade=t=out:st=$fo:d=3" -ac 2 -c:a libopus -b:a 96k $n.ogg
```

music-03 measured -15.3 LUFS after single-pass loudnorm, so its final encodes add `volume=-2.7dB,`
before the fades (fo = 126.25), giving about -17.9 LUFS / -4.2 dBTP. Measured integrated loudness:
music-01 -17.6, music-02 -17.4, music-03 -17.9 LUFS.

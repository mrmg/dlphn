# Advent calendar texture art

## Generation

The PNG artwork was generated with OpenAI's built-in `image_gen` tool. The tool did not report a model ID. Each door was redrawn from its matching numbered crop. The pediment used its own crop, and the sprites used selected door crops as style references.

## Base style prompt

> Chunky hand-painted carved wooden toy bas-relief with subtle chisel marks. Honey-orange wood and navy, red, green, cream, and gold paint matched to the crop. Soft, even, slightly top-left studio lighting with gentle ambient occlusion. Perfectly straight-on orthographic flat texture.

The door prompts specified an edge-to-edge face with square corners, gold trim, no brass hinges or knob, and a rounded cream plaque with the correct bold navy serif numeral. The cover on 07 reads “NOW THAT’S WHAT I CALL THURSDAY.” The robot sign on 14 reads “SORRY.” Door 25 has a gold arch inset into its tall red face.

ImageMagick was used for final sizing, a narrow edge trim on the doors, the contact sheet, pediment alpha cleanup, and a wraparound blend on the wood tile. The tile was visually checked in a 2×2 repeat.

## Reference differences

- Door 19 simplifies the small objects around the market stall.
- Door 23 makes the transparent bottle and cork hull more prominent than in the reference.
- Wood grain and the width of the carved trim vary slightly across the set.

## Festive backdrop and additional sprites

- `backdrop.png` (3072×2048) and `backdrop-portrait.png` (2048×3072) are separately composed painted-wood winter scenes. The prompts placed the garland, moon, stars and snowflakes near the edges, with snowy pines and warm-windowed cottages along the bottom and dark navy-to-evergreen wood through the middle. Both were generated with the built-in ImageGen tool using the pediment and door 24 as style references, then enlarged 2× with ImageMagick Lanczos.
- Added `sprite-train-engine.png`, `sprite-train-wagon.png`, `sprite-penguin.png`, `sprite-reindeer.png`, `sprite-sleigh.png`, `sprite-bauble-red.png`, `sprite-bauble-gold.png`, `sprite-bauble-navy.png`, `sprite-bell.png`, `sprite-gingerbread.png`, `sprite-candle.png`, `sprite-elf-dolphin.png`, `sprite-mouse.png` and `sprite-snowflake.png`. ImageGen used the existing sprites as carving and paint references, with a straight-on view, soft top-left light, and transparent backgrounds. ImageMagick cleared faint alpha residue and centered each cutout in a 1024×1024 RGBA PNG. The sprites were checked on light and dark backgrounds.
- The landscape and portrait backdrops vary in ornament and cottage placement. The baubles have slightly different engraving and body widths. The centered engine and wagon wheel baselines differ by about 24 pixels, so a coupled train needs per-sprite vertical offsets.

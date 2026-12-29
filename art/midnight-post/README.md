# Prism Post · Midnight Post

These are the private source paintings for the [night mail iteration](../../docs/milestones/02-midnight-post.md). Built-in OpenAI ImageGen generated them on 2026-12-29 from the game brief. The backgrounds and sprite use no third-party artwork, fonts or stock assets. This set carries no new publication or redistribution approval.

| Source | Pixels | Bytes | Format |
| --- | --- | ---: | --- |
| [city-wide.png](city-wide.png) | 1672 × 941 | 2,071,026 | RGB |
| [courier.png](courier.png) | 1254 × 1254 | 2,589,857 | RGBA |
| [city-tall.png](city-tall.png) | 941 × 1672 | 1,991,018 | RGB |

Use the landscape or portrait painting as a whole. The clock face sits near 88% across and halfway down each painting. Keep fine, high-contrast elements inside x = 30–69% for a consistently dark backdrop. A sliver of the right lantern reaches just inside the 70% line. On the wide painting, leave room for the brass weather vane near the upper right. The owl faces right. Its pixels with alpha above 20 occupy x = 12–1243 and y = 70–1186 inclusive, with a top-left origin. Maximum alpha at the image boundary is 2 out of 255.

## Generation record

The following are the exact inputs to `image_gen__imagegen`. Only the courier used `transparent_background: true`. Each reference was supplied via `referenced_image_paths`. The landscape and courier were generated independently from text. The first portrait pass was an intermediate reference and is omitted from the source set. Retain the final PNGs for exact pixels because generations can vary.

### Landscape

```text
Use case: illustration-story
Asset type: finished full-bleed painted background for an original 2D game. Very wide landscape, aspect ratio 16:9.
A midnight airmail route high over a sleepy European canal town. Two banks of wonderfully eccentric steep blue slated roofs, crooked dormer windows, chimneys, copper finials and slender celadon spires enter from the extreme left and right edges and rise from the two lower corners. On the FAR RIGHT, centered at 87% of the width and halfway down, a memorable whimsical postal clock tower with a curving teal roof, a winged envelope weather vane and a warm luminous dial using only ticks and hands. On the far left a single delicate broken gold flight trail curls in a small airy loop over the chimneys. Tiny warm honey-lit windows and lanterns, bronze glints, subtle touches of vermilion, blue mist between layers of rooftops, moonlight coming from out of frame. A few pinprick stars in a rich, deep petrol navy sky.
Composition is vital: the central 40 percent of the picture from the VERY TOP to the VERY BOTTOM is calm, empty, deep midnight blue. Sky melts into soft shadowy haze and then dark, still blue canal water with no visible horizon across this opening. All architectural shapes, highlights, stars of any size and the golden trail are confined to the outer side areas. Keep both upper corners dark. Asymmetric, spacious and legible, with strong interesting silhouettes. No bridge or bright reflections across the middle.
An exquisite hand-painted children's book endpaper, layered matte gouache and delicate colored pencil on fine paper, bold shapes with intentional dry-brush edges, velvety lilac shadows and a few luminous accents. Moody but inviting, full of craft and quiet wonder. Restrained detail, no visual clutter. No characters or animals, no visible moon, no central object, no type, numerals, words, signage, logos, borders, panels or interface. Scenery only.
```

### Courier

```text
Use case: illustration-story
Asset type: one finished isolated full-body mascot sprite for an original 2D game. True transparent background with clean alpha. Near square canvas.
A single adorable plump young barn owl postal courier joyfully flying forward toward the viewer's RIGHT, face in three-quarter view, round and compact with an unmistakable silhouette. Big warm ivory heart-shaped facial disk, two large expressive glossy ink eyes with tiny catchlights, tiny amber beak and faint peach blush. Short, deep dark teal wings swept out in flight, layered scalloped feather tips. A jaunty midnight petrol postman's peaked cap with a thin gleaming copper trim and a small gold winged-envelope pin. A bright vermilion red scarf blows out to the left in a graceful taper. A little chestnut leather mail satchel with brass clasp at the hip on a slim crossbody strap. Two tiny golden feet clutch ONE oversized pale ivory envelope in front of the belly, flap side facing us with a clearly visible round vermilion wax seal. Keep face, wing shapes, cap and letter very clear at tiny game sizes.
Beautifully art-directed hand-painted children's book character, layered opaque gouache with delicate colored pencil accents and soft dry-brush textures. Rich midnight petrol, celadon and lilac shadows, luminous honey edge lighting on the silhouette. Charming, confident, tender and alive. Strong clean outer contours without sticker outline. Center the entire owl and fill the frame leaving just a small clear margin on every side, all wing tips, cap, satchel, feet, scarf and envelope fully inside the image. No scenery, floor, shadow on the ground, floating particles, backdrop, border, letters of the alphabet, words, numbers, watermark or UI. Only the single owl and its accessories on transparency.
```

### Portrait composition

Image 1 was `city-wide.png`. This pass yielded a 1024 × 1536 portrait.

```text
Use case: illustration-story
Asset type: finished full-bleed painted PORTRAIT background for the phone version of an original 2D game. Tall narrow canvas, 9:16 aspect ratio.
Use Image 1 as the exact setting, color, lighting, texture and architectural design reference. Repaint this same midnight canal town as a new portrait composition. Preserve the richly painted gouache surfaces, cobalt roofs, petrol blue velvet sky, lilac mist, honey windows, whimsical celadon postal clock tower with glowing tick-mark dial and winged letter weather vane on the far right, and the fine looping golden dashed flight trail on the left. Retain the warm hand-painted children's book quality. Keep true proportions of the buildings. Design for a much taller view with deep blue sky above, the clock at around 88% of width and 52% of height, slate roofs, gables and chimneys stacked down the two side edges and into the lower corners, dark blue canal coming towards us at the bottom. Keep the top quarter deep navy with only a few tiny stars toward the sides. The highest point of the weather vane must be below the top quarter.
Maintain the same completely open and quiet central 40% of the width, top to bottom, as a natural uninterrupted expanse of midnight sky fading seamlessly into blue haze and dark still water. No bright reflections, crossing structures, lights or shapes through this area. Windows and bright details only along outer edges. Keep upper corners dark. Only scenery. No moon, characters, animals, typography, numbers, logos, signage, interface or border. A single seamless vertical illustration.
```

### Portrait extension

Image 1 was the preceding 1024 × 1536 portrait. The final output has the requested approximate 9∶16 ratio at 941 × 1672.

```text
Recompose this same European postal town for a much TALLER and narrower phone wallpaper, 9:16 portrait, 1152 pixels wide by 2048 pixels high. Use the reference as the source for every shape, texture, color and motif. Keep all details and the loose painterly gouache style. Extend the dark blue sky at the top and the dark canal water and foreground rooftops at the bottom, keeping the clock face about halfway down the right edge. Slightly widen the empty deep blue central channel, leaving the central 40% of the width clear of any lights, shapes or buildings from top to bottom. Keep the small golden looping trail on the left. Keep upper corners dark. Only scenery. No writing, type, numbers, logos, signage, visible moon, characters, animals, interface or border. Very tall 9:16 full-bleed painting.
```

## File handling

The selected PNGs were copied byte for byte. There was no resampling, matting, crop or color correction. From this directory with `GEN_DIR` pointing to the ImageGen output folder for the run, the equivalent commands are

```sh
cp -n "$GEN_DIR/exec-d705aa16-6150-4d69-b8c8-52c0c217e490.png" city-wide.png
cp -n "$GEN_DIR/exec-fad50952-2efd-4631-bfc0-2501885418d6.png" courier.png
cp -n "$GEN_DIR/exec-9312ccee-f13c-4d91-973c-779755aced30.png" city-tall.png
file *.png
wc -c *.png
shasum -a 256 *.png
```

The PNGs decode independently. Alpha and brightness checks used FFmpeg's raw RGBA stream in memory. No game code or runtime dependency is needed to open these sources.

## Runtime exports

Run from the repository root with libwebp. The original paintings and prompts stay outside the served directory. Both backdrops retain their full resolution. The owl uses a transparent 640 px square.

```sh
mkdir -p public/art
cwebp -quiet -m 6 -q 81 art/midnight-post/city-wide.png -o public/art/city-wide.webp
cwebp -quiet -m 6 -q 81 art/midnight-post/city-tall.png -o public/art/city-tall.webp
cwebp -quiet -m 6 -q 87 -resize 640 640 -alpha_q 95 art/midnight-post/courier.png -o public/art/courier.webp
```

# The two new places: San Francisco and Nazaré

What you see around the water. Garda has its own pipeline (`tools/terra.py`) and is unchanged. The new places share one pipeline, `tools/luoghi.py`, and one folder each, `data/luoghi/<id>/`, downloaded only when the place is chosen.

## Coordinates
Game metres: x east, y north, origin and turn (`giro`) in `js/luoghi.js`. The wind of the game always comes from the south, so every place is turned: game north is 75° true at San Francisco, 160° true at Nazaré. Everything is brought into game coordinates at the first step.

## How a place is made
`python3 tools/luoghi.py <id> <stage>`. The source pictures are plain PNG screenshots of open map services, listed in `tools/luoghi_dati.py`; they go in `$LUOGHI/raw`, the sums in `$LUOGHI/<id>`.

| Stage | What it does |
|---|---|
| `quote`, `colori` | Heights and colours on three grids each: fine near the water, coarse far away. Haze is taken out of the photographs |
| `terreno` | Heights above sea level, sharp shoreline. At Nazaré it also carves the cliff (below) |
| `edifici`, `scatole`, `tipi` | Buildings become turned boxes with a kind of front, a wall colour and a roof |
| `superficie`, `visti` | What covers the view, and how big every building looks from where one sails |
| `bosco`, `alberi`, `fronde` | Trees read from the photographs: the near ones become single trees, the others are baked. `fronde` draws the eight tree shapes of that place |
| `luce` | Shadow of the hills and share of open sky, for the sun of `js/luoghi.js` |
| `mappa`, `maglia` | A fan of rays from the middle of the sailing area. Columns and rows go where the eye needs them: ridges and shores fall exactly on mesh lines |
| `cuoci` | Ray-casts the colour of every texel as seen from the water: sun, sky, rock, trees. Eight sectors of 2048 x 1024 |
| `alcatraz` | The island is near, so it has its own mesh |
| `distanza` | Map of the distance from the shore, for the white water against rocks and beaches |
| `barche` | Moored boats, where the photograph shows them |
| `scrivi` | Writes `terra.json` and the textures |

Preview: `cuoci 01234567 2 2` then `scrivi 2`. Final: `cuoci 01234567 4 1` then `scrivi 1`.

If the sun of a place changes in `js/luoghi.js`, change `sole` in `SCHEDE` and run again from `luce`. The light colours are in two places that must agree: `js/paesaggi/luce.js` and `LUCI` in the tool.

### The cliff of Nazaré
The open height model has a point every 15 m: it turns a wall of 100 m into a slope. The Portuguese hillshade has a point every 2 m, but it is a picture, not heights. Where the ground falls towards the sea the direction of the slope is known, so the grey of the hillshade gives its steepness. A least-squares sum then finds the heights that fit the steepness, the shoreline (zero) and the edge of the cliff (heights by hand). Black parts are steeper than 48° and take what is left. The hillshade of the result can be laid over the original.

## In the game
- `js/paesaggi/luce.js`: one row of numbers per place (sun, sky, haze, water) and the shader text made from them. The fog of San Francisco is here too: five curtains standing across the strait, one behind the other. Everything that is drawn (land, bridge, water, sky) asks how many curtains are in front of it, so nothing has to be sorted and it costs nothing on this side of the bridge.
- `js/paesaggi/forme.js`: simple solids in one mesh with one material, which draws windows, steel, brick and tiles.
- `js/paesaggi/citta.js`: the buildings, one draw call.
- `goldengate.js`, `monumenti_sf.js`, `isola.js`, `nazare_cose.js`: what is made by hand, in real sizes.
- `js/paesaggi/<id>.js`: puts a place together.
- `js/world.js`: `vai(id)` loads a place without touching what is on screen, then swaps. `suolo(x, y)` is the height of the ground.

## Pictures without the game
`test/luogo.html` through `test/terra.py`: `PAGINA=luogo LUOGO=nazare python3 test/terra.py <folder> name:x:y:heading:fov:height:pitch`. `ACQUA=1` uses the real water.

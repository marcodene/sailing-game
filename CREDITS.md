# Credits

| What | Source | Licence |
|---|---|---|
| Colours of the land around the lake, 1 to 4 m per pixel; relief of the western cliffs | Ortofoto Digitale 2015 - PAT and LiDAR survey 2014/2018, Ufficio Sistemi Informativi - Servizio Geologico, Provincia Autonoma di Trento. Processed | CC BY 2.5 IT (orthophoto), CC BY 4.0 (LiDAR: general licence of the Province's portal, the page of the data does not state one) |
| Heights | [TINITALY 1.1](https://doi.org/10.13127/tinitaly/1.1), INGV. Processed | CC BY 4.0 |
| Colours of the land further away | [Sentinel-2 cloudless](https://s2maps.eu) by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016 & 2017) | CC BY 4.0 |
| San Francisco, colours of the land, 0.6 to 16 m per pixel | [NAIP](https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer) aerial photographs, U.S. Department of Agriculture, served by the U.S. Geological Survey. Processed | Public domain |
| San Francisco, heights, 0.5 to 30 m | [3D Elevation Program](https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer), U.S. Geological Survey. Processed | Public domain |
| San Francisco, shape, place and height of 9,400 buildings | [Building Footprints](https://data.sf.gov/resource/ynuv-fyni), DataSF, City and County of San Francisco. Processed | PDDL 1.0 |
| Nazaré, colours of the land, 1 to 4 m per pixel | [Ortofotos 2018](https://www.dgterritorio.gov.pt), Direção-Geral do Território (DGT). Processed: cut, turned, haze removed, light and shadow computed again, houses read from the roofs | CC BY 4.0 |
| Nazaré, shape of the cliff and of the headland | Hillshade of the terrain model of the coast, 2 m, 2014-2015, Direção-Geral do Território (DGT). Processed: slopes read from the shading | CC BY 4.0 |
| Nazaré, heights | [Terrain Tiles](https://registry.opendata.aws/terrain-tiles) on AWS. Europe terrain data produced using Copernicus data and information funded by the European Union - EU-DEM layers; global ETOPO1 terrain data, U.S. National Oceanic and Atmospheric Administration. Processed | Open, with these credits |
| Bodies of the helm and the crew: shape, joints, weights, masks of the skin | [MakeHuman](http://www.makehumancommunity.org), through [MPFB 2](https://github.com/makehumancommunity/mpfb2) 2.0.18 for Blender | CC0 (the add-on's own code is GPL 3 and is not in the game) |
| Captured movements under some gestures of the crew: sitting down and getting up (13_04, 13_05), crouched steps (139_14), crawl and breaststroke (126_10, 125_01), climbing down a wall, also read backwards to climb up (81_14), falling backwards (90_18) | [Carnegie Mellon University Graphics Lab Motion Capture Database](http://mocap.cs.cmu.edu), in the BVH conversion by B. Hahne (cgspeed). Cut, adapted to our sailors and to the boat | Free to use, also in products that are sold; the data may not be resold by itself, not even converted |
| Font Titillium Web | Accademia di Belle Arti di Urbino | SIL Open Font License 1.1, text in `fonts/OFL.txt` |
| 3D library three.js | three.js authors | MIT, text in `vendor/three.LICENSE.txt` |

The Golden Gate Bridge, Fort Point, Alcatraz's buildings, the towers of San Francisco, the Bay Bridge, the fort, the lighthouse and the church of Nazaré are modelled for this game by code (`js/paesaggi`), from public dimensions and from the aerial photographs above. No third-party models. Photographs on Wikimedia Commons were only looked at.

The two sailors' wetsuits, vests, shorts, harness, boots, gloves, caps and hair, and all their textures, skin included, were made for this game with the scripts in `tools/velista`. No scans or photographs of people.

The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217. The files themselves are not in this repository: `tools/mosse` says which ones are used and how they become `js/mosse_dati.js` and `js/acqua_dati.js`.

All the other movements of the crew (trapeze, hiking, sheets, halyard, hanging from the rail, standing on the daggerboard) are posed by hand for this game. The order and the timing of the gestures come from public videos, which were only watched: they are listed in `docs/manovre`. No footage, image or captured motion from them is in the game.

The boat was modelled for this game from the public dimensions of the 29er class. This is not an official 29er class product.

The three boats in `data/barche` (49er, ILCA 7, Optimist) were modelled for this game with the scripts in `tools/barche`: shapes, colours and textures are ours, no third-party models, scans or photographs. The dimensions come from class rules and public sources, listed in each boat's `.json`; what is estimated is marked there. They carry no logos or trademarks and are not official products of those classes.

## Sounds

The music is original: written and played by the scripts in `tools/musica` for this game, nothing sampled from songs. Only some drum hits are recordings: the drum kit by menegass (freesound.org 100051 to 100067) and the hats and snap that come with [Sonic Pi](https://github.com/sonic-pi-net/sonic-pi/tree/dev/etc/samples), CC0; tambourine by Samulis (375721, 375715) and shaker by marvman (51318), CC0.

The people watching, the horns, the gulls and the engine are real recordings, cut and cleaned by `tools/musica/gente.py`. The licences are the ones written in the lists of the projects that carry the files (last column) or, for ESC-50, in its own `LICENSE`, clip by clip.

| What | Recording | Author | Licence | Read in |
|---|---|---|---|---|
| Applause of a few people | cheering and clapping crowd 1, freesound.org 221568 | AlaskaRobotics | CC0 | ESC-50 |
| Applause of a few people, one of them shouting | Small Crowd Clapping 2, freesound.org 138114 | snakebarney | CC0 | ESC-50 |
| Applause of a crowd | Applause, enthusiastic, short, freesound.org 196091 | peridactyloptrix | CC0 | karaoke-app |
| Claps, one by one | Clapping.mp3, freesound.org 425663 | Camo1018 | CC0 | rochasaurus-rex |
| A shout | whoooo.mp3, freesound.org 361074 | Topschool | CC0 | rochasaurus-rex |
| A group cheering | Group_Yay_Cheer.wav, freesound.org 393402 | Stevedrums | CC0 | rochasaurus-rex |
| A group cheering | BerlinGameScene.com Crowd Cheer 1, freesound.org 267249 | BerlinGameScene | CC0 | karaoke-app |
| A group cheering | G29-44-Fight Crowd Yelling, freesound.org 438404 | craigsmith | CC0 | 1---7 |
| "Oooh" | Crowd Oooh.wav, freesound.org 324890 | Adam_N | CC0 | karaoke-app |
| "Oooh" | Soccer stadium Oehh, freesound.org 494362 | Sandermotions | CC0 | kokpar_app |
| Laughter | Man's laugh, freesound.org 670839 | quavosh | CC0 | rochasaurus-rex |
| Laughter | Crowd laugh.wav, freesound.org 324894 | Adam_N | CC0 | karaoke-app |
| Whistles | freesound.org 411638 | taure | CC0 | space-station-14 |
| Horn of the committee boat | S026_Airhorn_Bright_Sound_Mono.wav, freesound.org 385922 | Pól | CC0 | pass-the-aux |
| Hand-held air horn | Air Horn Hype, freesound.org 581334 | zar.265 | CC0 | 1---7 |
| Boat horn | airhorn-short.wav, freesound.org 68999 | guitarguy1985 | CC0 | karaoke-app |
| Ship horn | freesound.org 181949 | qubodup | CC0 | jupixels/game-sounds |
| Gulls | freesound.org 353416 | squashy555 | CC0 | AntumMT/mod-sounds |
| Outboard engine | River boat with outboard engine (at a constant speed), freesound.org 690161 | nomadas | CC0 | Redline |
| A big crowd, for the championships | [Free Crowd Cheering Sounds](https://opengameart.org/content/free-crowd-cheering-sounds) | Gregor Quendel | CC BY 4.0, shortened and filtered | horse-racing |
| Whistles, two of them; single hand claps | [OpenGameArt](https://opengameart.org) | OwlishMedia; TokyoGeisha | CC0 | zuujis-cc0 |
| Gulls | Solo Seagull, [OpenGameArt](https://opengameart.org) | Rango Mango | CC0 | zuujis-cc0 |

The people watching are one light body made from the helm's (MakeHuman, CC0) by `tools/pubblico/persona.py`; their boats are modelled for this game in `js/pubblico.js`.

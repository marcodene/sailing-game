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

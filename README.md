# New York wallpaper

Two interactive New York wallpapers for Windows, made for the free [Lively Wallpaper](https://github.com/rocksdanister/lively).

![Times Square and Manhattan](times-square/preview.png)

## times-square
Drive a taxi through a detailed Times Square, or fly over all of Manhattan. It needs no account and no internet.

Build the zip, then drag it into Lively:

```bash
cd times-square && npm ci && npm run zip
```

- `src/`: the code. `app.js` is built from it.
- `city.js`, `manhattan.js`, `materials.js`: prepared map and surface data.
- `tests/`: browser checks (`npm test`, needs Playwright).
- `tools/`: scripts that made the data files. They run from `tools/` and expect the raw city downloads, which are not kept here.

## nyc-wallpaper
A flyover of the real city using Google's 3D tiles through Cesium ion. It needs internet and your own free Cesium ion token, which you paste into Lively's **Customise** panel. Never put the token in this repository.

To install it, zip the files in `nyc-wallpaper/` (without `tests` and `tools`) and drag the zip into Lively.

## Credits
- Buildings, streets and trees: City of New York
- Shop names and streets: © OpenStreetMap contributors
- Surfaces: Poly Haven
- 3D engines: three.js, CesiumJS
- Brand names and logos belong to their owners; the versions here are redrawn for personal use.

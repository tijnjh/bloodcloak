# bloodcloak

frontend for SoundCloud. this is a port of [soundcloak](https://git.maid.zone/stuff/soundcloak) from Go to [blood](https://blood-lang.org). it is based on upstream commit `663dbc5`

the port follows the Go source file by file. the URLs, cookies, preferences and functions are the same as in the original. the name and the look are different: the look comes from [blood-lang.org](https://blood-lang.org)

use it at https://bloodcloak.tijn.dev

## build and run

you need blood 0.0.26 and python3

```sh
./build.sh
cp bloodcloak.example.json bloodcloak.json # then remove the comments and change the values
./bloodcloak
```

- `build.sh` downloads `hls.min.js` if it is absent, writes the static files and the build info as blood source, then builds
- run `build.sh` again after each change in `static/`
- the main page shows the commit and the origin of this git repository. `COMMIT` and `REPO` in the environment replace them
- run the tests with `blood test`. run `build.sh` one time before

## configuration

the keys and the environment variables are those of the [upstream guide](https://git.maid.zone/stuff/soundcloak/src/branch/main/docs/INSTANCE_GUIDE.md). [lib/cfg/init.blood](lib/cfg/init.blood) lists them all with the defaults

the config file is `bloodcloak.json`, or the path in `BLOODCLOAK_CONFIG`. if these are absent, bloodcloak uses `soundcloak.json` and `SOUNDCLOAK_CONFIG`

## deploy

a push to `main` deploys to https://bloodcloak.tijn.dev through Cloudflare Workers Builds. it makes the image from the `Dockerfile` and runs `npx wrangler@4 deploy`

`worker/index.js` passes each request to one container, and holds its configuration. the container stops after 10 minutes without requests, so the first request after that is slower

to deploy your own copy, change `routes` in `wrangler.jsonc` and `REPO` in the `Dockerfile`

## layout

| path | content |
|---|---|
| `main.blood` | `main.go` |
| `lib/{api,cfg,instances,misc,preferences,proxy_images,proxy_streams,restream,sc,textparsing}` | the Go package with the same name |
| `templates` | the templ files, written with the `html` package of blood: `html"..."` escapes each value for its place in the page |
| `static` | the stylesheet, scripts and fonts. `player.js`, `search.js` and `comments.js` are from upstream with small changes |
| `templates/layout.blood` | the side bar, the page heads and the player bar |
| `templates/lists.blood` | the lists of tracks, playlists and users |
| `templates/templates_tests.blood` | makes each page with hostile texts. a malformed template gives an empty page without an error, so add new templates there |
| `templates/brand.blood` | the logo, the ink filters and the sound button |
| `worker`, `Dockerfile`, `wrangler.jsonc` | the Cloudflare deploy |
| `lib/app` | the values that are global variables in Go |
| `lib/gostd` | the parts of the Go standard library that blood does differently: `net/url`, `html`, `encoding/json`, `encoding/xml`, `time` |
| `lib/fasthttp`, `lib/fiber` | the parts of fasthttp and fiber that soundcloak uses |
| `lib/restream/id3v2.blood` | the part of `bogem/id3v2` that soundcloak uses |

## differences from the original

- the main page has a short introduction above the links
- the layout and the measures are close to those of Spotify: a side bar, 56px track rows with plays and duration, cards for playlists and users, and a player bar that stays at the bottom
- a playlist has a play button, and the player bar has a button for the next track
- a page that fails gives only the error page. the original sends the first part of the failed page before it
- buttons make a soft click, but not while a track plays. the speaker button at the top right stops it
- if the build has no repository, error pages tell people to report to the operator, not to the soundcloak authors
- `SpoofTLS` and `DialDualStack` have no effect: blood sends its own TLS hello, not the one of Firefox
- blood has TLS 1.3 only, and its authors have not had it audited
- `SoundcloudApiProxy` is not supported. the server refuses to start if you set it
- `Prefork` has no effect: one process uses all cores
- no brotli for the responses, only zstd, gzip and deflate
- at most 200 requests are active at the same time. more requests wait
- the texts of network errors and of JSON errors from SoundCloud are different, and log lines have no date
- the debug routes `/_/cachedump/*` are absent

## faults of the original that stay

- a download of AAC audio with metadata has no tags and no header, so most players cannot play it. the tag library cannot save the first part of an HLS stream, and the Go code ignores the error. `download_aac` in [lib/restream/init.blood](lib/restream/init.blood) says which line corrects this
- `/_/api/v2` answers a client without gzip with a plain body, but the `Content-Encoding: gzip` header stays

## licence

AGPL-3.0, as the original, see [LICENSE](LICENSE). the original is by the soundcloak authors (maid.zone). if you run a changed version for other people, you must offer them its source

`global.css`, `ink.js`, `ui.js` and `templates/brand.blood` contain parts of the [blood website](https://github.com/anomalyco/blood) (MIT). the typeface is OpenMono and the logo is made from Anton (both OFL 1.1). the texts are in [licenses](licenses)

not affiliated with SoundCloud

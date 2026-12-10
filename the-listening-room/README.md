# The Listening Room

A static listening room that crossfades between tracks as you move through the playlist. Everything runs in the browser.

## Run locally

1. Open a terminal in the folder that contains `index.html`.
2. Run `python3 -m http.server 3000`. On Windows, you can use `py -m http.server 3000`.
3. Open [http://localhost:3000/](http://localhost:3000/). Choose Phone or PC, then press Play.

Use the local server so the browser can fetch the audio files. Use the HTTPS version of your published site when trying motion controls on an iPhone.

## Update the room on GitHub

1. In the repository, add your background and audio files to `the-listening-room/assets/`.
2. Edit `the-listening-room/room-config.js`. Set `background` to the fallback image. Each track needs a `title`, `file`, and `position`. Give a track a `backgroundVideo` path for its own silent MP4 or WebM loop. Use `theme` to set its dark `surface` and light `accent` colors. Add `artist` or `cover` for a credit or separate artwork.
3. Keep the tracks in left-to-right order with distinct positions between `-1` and `1`. Positions near `0` are closest to the centre.
4. Use relative paths such as `./assets/my-room.jpg` and match the filename capitalization. Change the version in the `room-config.js` script URL in `index.html` so returning visitors load your updates. Commit the changes to `main` to publish on GitHub Pages.

An example track with its own video and colors:

```js
{
  title: 'Night Drive',
  file: './assets/my-night-drive.mp3',
  backgroundVideo: './assets/my-night-drive.mp4',
  theme: { surface: '#171f37', accent: '#9fbaff' },
  position: -0.82,
},
```

## Publish to GitHub Pages

1. Extract the ZIP. In the GitHub repository you want to use, switch to `main`, then use **Add file → Upload files** to upload the project contents. Put `index.html`, `room-config.js`, `.nojekyll`, the other source files, and `assets/` directly at the repository root. Commit the files to `main`. You can also copy them into a local checkout and commit and push from Git.
2. Go to **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**. Choose **main** and **/ (root)**, then click **Save**.
3. When the Pages deployment finishes, open the URL shown on the Pages settings screen. For a project repository, it is usually `https://USERNAME.github.io/REPOSITORY/`. Choose a mode, press Play, and try moving between tracks.

## How movement changes the sound

Phone mode remembers your first motion reading. A turn or sideways tilt moves the viewing direction relative to that starting point. Tap **Recenter** to reset it. If motion is unavailable, drag or swipe the room. PC mode supports pointer movement, dragging, and the left and right arrow keys. You can also tap a song card or a dot above the player.

The background pans as you move across the song cards. On PC, the card closest to the cursor is in focus. Moving away softens the current track. When focus changes, the old track slows slightly and fades out while the new track fades in.

Between two track positions, the videos overlap and their theme colors blend. At a track's position its video and colors are fully visible. Clips loop silently. If a track has no clip, it uses the room-wide video if one is configured, or the room photo. Reduced motion uses the still photo and the closest track's colors.

The bundled DM Sans and Instrument Serif fonts use the SIL Open Font License. Their license files are in `assets/`.

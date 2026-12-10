# The Listening Room

A static listening room that crossfades between tracks as you move through the playlist. Everything runs in the browser.

## Run locally

1. Open a terminal in the folder that contains `index.html`.
2. Run `python3 -m http.server 3000`. On Windows, you can use `py -m http.server 3000`.
3. Open [http://localhost:3000/](http://localhost:3000/). Choose Phone or PC, then press Play.

Use the local server so the browser can fetch the audio files. Use the HTTPS version of your published site when trying motion controls on an iPhone.

## Update the room on GitHub

1. In the repository, add your background and audio files to `the-listening-room/assets/`.
2. Edit `the-listening-room/room-config.js`. Set `background` to an image path and optionally set `backgroundVideo` to an MP4 or WebM path for a silent loop. Each track needs a `title`, `file`, and `position`. Add `artist` or `cover` if you want to show a credit or separate artwork.
3. Keep the tracks in left-to-right order with distinct positions between `-1` and `1`. Positions near `0` are closest to the centre.
4. Use relative paths such as `./assets/my-room.jpg` and match the filename capitalization. Change the version in the `room-config.js` script URL in `index.html` so returning visitors load your updates. Commit the changes to `main` to publish on GitHub Pages.

For example, save `my-night-drive.mp3` in `assets/` and update the first entry of `tracks` to:

```js
{
  title: 'Night Drive',
  file: './assets/my-night-drive.mp3',
  position: -0.82,
},
```

## Publish to GitHub Pages

1. Extract the ZIP. In the GitHub repository you want to use, switch to `main`, then use **Add file → Upload files** to upload the project contents. Put `index.html`, `room-config.js`, `.nojekyll`, the other source files, and `assets/` directly at the repository root. Commit the files to `main`. You can also copy them into a local checkout and commit and push from Git.
2. Go to **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**. Choose **main** and **/ (root)**, then click **Save**.
3. When the Pages deployment finishes, open the URL shown on the Pages settings screen. For a project repository, it is usually `https://USERNAME.github.io/REPOSITORY/`. Choose a mode, press Play, and try moving between tracks.

## How movement changes the sound

Phone mode remembers your first motion reading. A turn or sideways tilt moves the viewing direction relative to that starting point. Tap **Recenter** to reset it. If motion is unavailable, drag or swipe the room. PC mode supports pointer movement, dragging, and the left and right arrow keys. You can also tap a song card or a dot above the player.

The background pans as you move across the song cards. On PC, the card closest to the cursor is in focus. Moving away softens the current track. When focus changes, the old track slows slightly and fades out while the new track fades in. The background video loops silently, and the room uses the still image when reduced motion is enabled.

The bundled DM Sans and Instrument Serif fonts use the SIL Open Font License. Their license files are in `assets/`.

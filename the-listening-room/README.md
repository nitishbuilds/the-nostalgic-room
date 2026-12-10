# The Listening Room

A static music website that mixes three looping songs as you look left, centre, and right. Everything runs in the browser. The demo includes the room photograph, cover art, and three original instrumental loops.

## Run locally

1. Open a terminal in the folder that contains `index.html`.
2. Run `python3 -m http.server 3000`. On Windows, you can use `py -m http.server 3000`.
3. Open [http://localhost:3000/](http://localhost:3000/). Choose Phone or PC, then press Play.

Use the local server so the browser can fetch the audio files. Use the HTTPS version of your published site when trying motion controls on an iPhone.

## Change the defaults for everyone

1. Copy your JPG or WebP and your MP3 files into `assets/`.
2. Open `room-config.js`. Set `background` to your image path. To play a muted video loop over the image, put an MP4 or WebM in `assets/` and set `backgroundVideo` to its path. For each of the three tracks, set its `title` and `file`. You can also change its `cover` artwork.
3. Keep the tracks in left-to-right order. Positions range from `-1` at the left edge of the viewing range to `1` at the right edge. Use `0` for the centre.
4. Use relative paths such as `./assets/my-room.jpg`. Check that the spelling and capitalization match the filenames.

For example, save `my-night-drive.mp3` in `assets/` and update the first entry of `tracks` to:

```js
{
  title: 'Night Drive',
  file: './assets/my-night-drive.mp3',
  cover: './assets/amber-hour.webp',
  position: -0.82,
},
```

**Customize room** lets visitors try their own background image or video, audio, and titles in the open tab. These files stay on their device and are cleared when they reload or close the tab. **Restore demo room** returns to the defaults in `room-config.js`.

## Publish to GitHub Pages

1. Extract the ZIP. In the GitHub repository you want to use, switch to `main`, then use **Add file → Upload files** to upload the project contents. Put `index.html`, `room-config.js`, `.nojekyll`, the other source files, and `assets/` directly at the repository root. Commit the files to `main`. You can also copy them into a local checkout and commit and push from Git.
2. Go to **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**. Choose **main** and **/ (root)**, then click **Save**.
3. When the Pages deployment finishes, open the URL shown on the Pages settings screen. For a project repository, it is usually `https://USERNAME.github.io/REPOSITORY/`. Choose a mode, press Play, and try looking toward all three cards.

## How movement changes the sound

Phone mode remembers your first motion reading. A turn or sideways tilt moves the viewing direction relative to that starting point. Tap **Recenter** to reset it. If motion is unavailable, drag or swipe the room. PC mode supports pointer movement, dragging, and the left and right arrow keys. You can also tap a song card or a dot above the player.

The background and song cards move as one scene. On PC, the card closest to the cursor is in focus. Moving away softens the current track. When focus changes, the old track slows slightly and fades out while the new track fades in. The background video loops silently, and the room uses the still image when reduced motion is enabled.

The bundled DM Sans and Instrument Serif fonts use the SIL Open Font License. Their license files are in `assets/`.

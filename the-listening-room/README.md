# The Listening Room

A static listening room on GitHub Pages. Look around a 3D screening room to bring a song into focus. A silent concert video loops on the screen while the playlist crossfades independently.

## Run locally

1. Open a terminal at the repository root.
2. Run `python3 -m http.server 3000`. On Windows, use `py -m http.server 3000`.
3. Open [the Listening Room](http://localhost:3000/the-listening-room/) and press the audio Play button.

Serve the files over HTTP so the browser can fetch the audio and load the 3D modules. Mobile browsers may require HTTPS for motion controls.

## Explore the room

- Move the pointer, drag or swipe the room, use the left and right arrow keys, or choose a track below the player.
- Open the mode menu and choose **Phone** to enable motion controls when supported. Tap **Recenter** to reset the viewing direction.
- Flip the **Lights** switch on the left wall to darken the room and enlarge the concert screen. The playlist stays available with the lights on or off.
- Use the controls in the bottom right of the scene to pause the concert loop or enter fullscreen. With reduced motion enabled, the concert starts paused and track changes skip the animated camera movement.
- The bundled concert uses the original 1920 × 1080, 50 fps AV1 video stream. It was copied into a silent MP4 so the playlist can play independently. Browser playback requires AV1 support. The screen can open a local video if the bundled clip fails to load.

## Update the room

1. Add audio and video files to `the-listening-room/assets/`.
2. Edit `the-listening-room/room-config.js`. Set `backgroundVideo` to the default concert loop. Each track needs a `title`, `file`, and `position`. Add `artist` for a credit, `backgroundVideo` for a track-specific silent loop, or `theme.accent` for the UI outlines. Set `videoTitle` if the clip needs a different label from the track title.
3. Keep tracks in left-to-right order with distinct positions between -1 and 1. Positions near 0 are closest to the center.
4. Use relative paths such as `./assets/my-track.mp3` and match filename capitalization. Update the version in the configuration script URL in `index.html` when you change it.

```js
{
  title: 'Night Drive',
  file: './assets/my-night-drive.mp3',
  backgroundVideo: './assets/my-night-drive.mp4',
  theme: { accent: '#9fbaff' },
  position: -0.82,
}
```

## Publish to GitHub Pages

In **Settings → Pages**, choose **Deploy from a branch**, then select **main** and **/ (root)**. Deployments from the repository root serve this app at `/the-nostalgic-room/the-listening-room/`.

Visitors fetch public HTML, scripts, and media directly from GitHub Pages. The app runs entirely in the browser and has no login or session. GitHub account permissions govern repository updates and publishing.

The track-specific loops may use MP4, WebM, or HLS. The larger clips are packaged into HLS segments without re-encoding so they can be served by GitHub Pages. The bundled hls.js library uses the Apache 2.0 license in `vendor/hls/LICENSE`.

Three.js is distributed under the MIT license in `vendor/three/LICENSE`. The bundled DM Sans and Instrument Serif fonts use the SIL Open Font License. Their license files are in `assets/`.

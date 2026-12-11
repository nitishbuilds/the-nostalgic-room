// Paths are relative to index.html. Position ranges from -1 (left) to 1 (right).
// List tracks from left to right.
// Set backgroundVideo inside a track to give that track its own muted loop.
// Set compatibleVideo to a broadly supported MP4 if the original uses another codec.
const compatibleLoops = './assets/loops/compatible/';
const defaultVideo = './assets/loops/mary-on-a-cross/master.m3u8';
const defaultCompatibleVideo = compatibleLoops + 'mary-on-a-cross.mp4';

window.ROOM_CONFIG = {
  backgroundVideo: defaultVideo,
  compatibleVideo: defaultCompatibleVideo,
  tracks: [
    {
      title: 'Skyfall',
      artist: 'Adele',
      file: './assets/skyfall.mp3',
      backgroundVideo: './assets/loops/skyfall.webm',
      compatibleVideo: compatibleLoops + 'skyfall.mp4',
      position: -0.90,
      theme: { accent: '#9fbaff' },
    },
    {
      title: 'Set Fire to the Rain × Another Love',
      artist: 'Adele & Tom Odell',
      file: './assets/set-fire-to-the-rain-x-another-love.mp3',
      backgroundVideo: './assets/loops/another-love/master.m3u8',
      compatibleVideo: compatibleLoops + 'another-love.mp4',
      videoTitle: 'Another Love',
      position: -0.675,
      theme: { accent: '#ff9a98' },
    },
    {
      title: 'Forever Young',
      artist: 'Alphaville',
      file: './assets/forever-young.mp3',
      backgroundVideo: './assets/loops/forever-young/master.m3u8',
      compatibleVideo: compatibleLoops + 'forever-young.mp4',
      position: -0.45,
      theme: { accent: '#ffe08e' },
    },
    {
      title: 'Mary on a Cross',
      artist: 'Ghost',
      file: './assets/mary-on-a-cross.mp3',
      backgroundVideo: defaultVideo,
      compatibleVideo: defaultCompatibleVideo,
      position: -0.225,
      theme: { accent: '#d0b1ff' },
    },
    {
      title: 'Judas',
      artist: 'Lady Gaga',
      file: './assets/judas.mp3',
      backgroundVideo: './assets/loops/judas.mp4',
      compatibleVideo: compatibleLoops + 'judas.mp4',
      position: 0.90,
    },
  ],
};

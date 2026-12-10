// Paths are relative to index.html. Position ranges from -1 (left) to 1 (right).
// List tracks from left to right.
// Set backgroundVideo inside a track to give that track its own muted loop.
window.ROOM_CONFIG = {
  backgroundVideo: './assets/suki-waterhouse-omeara.mp4',
  tracks: [
    {
      title: 'Skyfall',
      artist: 'Adele · Edit audio',
      file: './assets/skyfall.mp3',
      backgroundVideo: './assets/loops/skyfall.webm',
      position: -0.9,
      theme: { accent: '#9fbaff' },
    },
    {
      title: 'Set Fire to the Rain × Another Love',
      artist: 'Sped-up mashup',
      file: './assets/set-fire-to-the-rain-x-another-love.mp3',
      backgroundVideo: './assets/loops/another-love/master.m3u8',
      videoTitle: 'Another Love',
      position: -0.7,
      theme: { accent: '#ff9a98' },
    },
    {
      title: 'Forever Young',
      artist: 'Alphaville · TikTok version',
      file: './assets/forever-young.mp3',
      backgroundVideo: './assets/loops/forever-young/master.m3u8',
      position: -0.5,
      theme: { accent: '#ffe08e' },
    },
    {
      title: 'Mary on a Cross',
      artist: 'Ghost · TikTok version',
      file: './assets/mary-on-a-cross.mp3',
      backgroundVideo: './assets/loops/mary-on-a-cross/master.m3u8',
      position: -0.3,
      theme: { accent: '#d0b1ff' },
    },
    {
      title: 'Good Looking',
      artist: 'Suki Waterhouse · Ramon Dino edit',
      file: './assets/good-looking.mp3',
      position: -0.1,
      theme: { accent: '#bde5a0' },
    },
    {
      title: 'After Dark',
      artist: 'Chris Bumstead edit',
      file: './assets/after-dark.mp3',
      backgroundVideo: './assets/loops/after-dark.mp4',
      position: 0.1,
      theme: { accent: '#f799e0' },
    },
    {
      title: 'Faded',
      artist: 'David Laid edit',
      file: './assets/faded.mp3',
      position: 0.3,
      theme: { accent: '#8aebef' },
    },
    {
      title: 'Outside',
      artist: 'David Laid edit',
      file: './assets/outside.mp3',
      position: 0.5,
      theme: { accent: '#ffb179' },
    },
    {
      title: 'Washing Machine Heart',
      artist: 'Mitski · Slowed + reverb',
      file: './assets/washing-machine-heart.mp3',
      position: 0.7,
      theme: { accent: '#f8c5d3' },
    },
    {
      title: 'Judas',
      artist: 'Gojo vs. Sukuna edit',
      file: './assets/judas.mp3',
      backgroundVideo: './assets/loops/judas.mp4',
      position: 0.9,
    },
  ],
};

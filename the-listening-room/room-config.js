// Paths are relative to index.html. Position ranges from -1 (left) to 1 (right).
// List tracks from left to right. Use a cover path to override the room icon.
// Set backgroundVideo inside a track to give that track its own muted loop.
window.ROOM_CONFIG = {
  background: './assets/listening-room.webp',
  backgroundVideo: '', // Optional muted MP4 or WebM loop. The image serves as the fallback.
  tracks: [
    {
      title: 'Skyfall',
      artist: 'Adele · Edit audio',
      file: './assets/skyfall.mp3',
      position: -0.9,
      theme: { surface: '#171f37', accent: '#9fbaff' },
    },
    {
      title: 'Set Fire to the Rain × Another Love',
      artist: 'Sped-up mashup',
      file: './assets/set-fire-to-the-rain-x-another-love.mp3',
      position: -0.7,
      theme: { surface: '#351920', accent: '#ff9a98' },
    },
    {
      title: 'Forever Young',
      artist: 'Alphaville · TikTok version',
      file: './assets/forever-young.mp3',
      position: -0.5,
      theme: { surface: '#342814', accent: '#ffe08e' },
    },
    {
      title: 'Mary on a Cross',
      artist: 'Ghost · TikTok version',
      file: './assets/mary-on-a-cross.mp3',
      position: -0.3,
      theme: { surface: '#281c39', accent: '#d0b1ff' },
    },
    {
      title: 'Good Looking',
      artist: 'Suki Waterhouse · Ramon Dino edit',
      file: './assets/good-looking.mp3',
      position: -0.1,
      theme: { surface: '#1c2b21', accent: '#bde5a0' },
    },
    {
      title: 'After Dark',
      artist: 'Chris Bumstead edit',
      file: './assets/after-dark.mp3',
      position: 0.1,
      theme: { surface: '#361731', accent: '#f799e0' },
    },
    {
      title: 'Faded',
      artist: 'David Laid edit',
      file: './assets/faded.mp3',
      position: 0.3,
      theme: { surface: '#152c35', accent: '#8aebef' },
    },
    {
      title: 'Outside',
      artist: 'David Laid edit',
      file: './assets/outside.mp3',
      position: 0.5,
      theme: { surface: '#382316', accent: '#ffb179' },
    },
    {
      title: 'Washing Machine Heart',
      artist: 'Mitski · Slowed + reverb',
      file: './assets/washing-machine-heart.mp3',
      position: 0.7,
      theme: { surface: '#332733', accent: '#f8c5d3' },
    },
    {
      title: 'Judas',
      artist: 'Gojo vs. Sukuna edit',
      file: './assets/judas.mp3',
      position: 0.9,
    },
  ],
};

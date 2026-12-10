// Paths are relative to index.html. Position ranges from -1 (left) to 1 (right).
// Keep three tracks in order, with a negative, a central, and a positive position.
window.ROOM_CONFIG = {
  background: './assets/listening-room.webp',
  backgroundVideo: '', // Optional muted MP4 or WebM loop. The image serves as the fallback.
  tracks: [
    {
      title: 'Amber Hour',
      file: './assets/amber-hour.mp3',
      cover: './assets/amber-hour.webp',
      position: -0.82,
    },
    {
      title: 'Blue in the Dark',
      file: './assets/blue-in-the-dark.mp3',
      cover: './assets/blue-in-the-dark.webp',
      position: 0,
    },
    {
      title: 'Velvet Static',
      file: './assets/velvet-static.mp3',
      cover: './assets/velvet-static.webp',
      position: 0.82,
    },
  ],
};

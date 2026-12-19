import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_SPOTIFY_URL, parseMusicEmbed } from './siteContent.ts';

test('parseMusicEmbed parses the user Spotify playlist URL', () => {
  const pl = parseMusicEmbed(DEFAULT_SPOTIFY_URL);
  assert.equal(pl.kind, 'iframe');
  assert.equal(
    pl.src,
    'https://open.spotify.com/embed/playlist/37i9dQZF1EJtovd1dCMwBI?utm_source=generator'
  );
  assert.equal(pl.height, 152);
});

test('parseMusicEmbed parses YouTube playlist, SoundCloud, direct mp3, and rejects invalid', () => {
  const tr = parseMusicEmbed('https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC');
  assert.equal(tr.kind, 'iframe');
  assert.equal(tr.height, 80);

  const yt = parseMusicEmbed('https://www.youtube.com/playlist?list=PL1234567890');
  assert.equal(yt.kind, 'iframe');
  assert.equal(yt.src, 'https://www.youtube.com/embed/videoseries?list=PL1234567890');

  const sc = parseMusicEmbed('https://soundcloud.com/artist/track-name');
  assert.equal(sc.kind, 'iframe');

  const mp3 = parseMusicEmbed('https://example.com/song.mp3');
  assert.equal(mp3.kind, 'audio');

  assert.equal(parseMusicEmbed('javascript:alert(1)').kind, 'none');
  assert.equal(parseMusicEmbed('').kind, 'none');
});

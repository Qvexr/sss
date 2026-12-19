import test from 'node:test';
import assert from 'node:assert/strict';
import type { Album, PhotoItem } from './archiveTypes';
import {
  DAY_ONE_ALBUM_ID,
  ZEROTH_ALBUM_ID,
  addPhotosToAlbumRecord,
  buildPhotoStoragePaths,
  createAlbumRecord,
  deleteAlbumRecord,
  deletePhotoFromAlbumRecord,
  detectAlbumIdFromPhotoName,
  formatFileSize,
  formatPhotoCounter,
  getAlbumPhotoCounts,
  getNextPhotoIndex,
  getPhotosByCategory,
  getPrevPhotoIndex,
  isValidImageFile,
  normalizeImageUrl,
  parseBulkImageUrls,
  renameAlbumRecord,
  setAlbumPublishedRecord,
  titleFromImageUrl,
  updateAlbumCoverRecord,
  validateAlbumName,
  validateOriginalFileSize,
} from './archive';

const baseAlbum: Album = {
  id: 'album-1',
  name: 'Monsoon Coast',
  coverUrl: '/cover.jpg',
  published: true,
  digicamCount: 1,
  phoneCount: 1,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  photos: [
    {
      id: 'p1',
      albumId: 'album-1',
      category: 'DIGICAM',
      title: 'Dusk Shoreline',
      thumbnailUrl: '/p1-thumb.jpg',
      originalUrl: '/p1.jpg',
      published: true,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'p2',
      albumId: 'album-1',
      category: 'PHONE',
      title: 'Train Window',
      thumbnailUrl: '/p2-thumb.jpg',
      originalUrl: '/p2.jpg',
      published: true,
      createdAt: '2026-01-02T00:00:00.000Z',
    },
  ],
};

test('validateAlbumName rejects empty and overly long names', () => {
  assert.equal(validateAlbumName('   ').valid, false);
  assert.equal(validateAlbumName('A'.repeat(65)).valid, false);
  assert.equal(validateAlbumName('Autumn Walk').valid, true);
});

test('validateOriginalFileSize protects storage limit without compressing originals', () => {
  assert.equal(validateOriginalFileSize(0).valid, false);
  assert.equal(validateOriginalFileSize(6 * 1024 * 1024).valid, true);
  assert.equal(validateOriginalFileSize(45 * 1024 * 1024).valid, false);
});

test('isValidImageFile accepts mime types and known extensions', () => {
  assert.equal(isValidImageFile({ type: 'image/jpeg', name: 'DSC001.JPG' }), true);
  assert.equal(isValidImageFile({ type: '', name: 'IMG_4201.heic' }), true);
  assert.equal(isValidImageFile({ type: 'application/pdf', name: 'notes.pdf' }), false);
});

test('buildPhotoStoragePaths separates untouched originals and thumbnails', () => {
  const paths = buildPhotoStoragePaths('monsoon-coast', 'DIGICAM', 'p1', 'DSC_001.JPG');
  assert.equal(paths.originalPath, 'albums/monsoon-coast/DIGICAM/originals/p1_DSC_001.JPG');
  assert.equal(paths.thumbnailPath, 'albums/monsoon-coast/DIGICAM/thumbs/p1.jpg');
});

test('formatFileSize renders readable original byte metadata', () => {
  assert.equal(formatFileSize(undefined), null);
  assert.equal(formatFileSize(512), '512 B');
  assert.equal(formatFileSize(450 * 1024), '450 KB');
  assert.equal(formatFileSize(4.8 * 1024 * 1024), '4.8 MB');
});

test('album CRUD helpers create, rename, publish toggle, update cover, and delete immutably', () => {
  const created = createAlbumRecord(
    [baseAlbum],
    'Winter Kyoto',
    '/kyoto.jpg',
    '2026-02-01T00:00:00.000Z',
    false
  );
  assert.equal(created.length, 2);
  assert.equal(created[0].name, 'Winter Kyoto');
  assert.equal(created[0].published, false);

  const publishedUpdated = setAlbumPublishedRecord(created, 'album-1', false);
  const draftAlbum = publishedUpdated.find((a) => a.id === 'album-1');
  assert.equal(draftAlbum?.published, false);
  assert.equal(draftAlbum?.photos.every((p) => p.published === false), true);

  const renamed = renameAlbumRecord(publishedUpdated, 'album-1', 'Late Monsoon', '2026-02-02T00:00:00.000Z');
  assert.equal(renamed.find((a) => a.id === 'album-1')?.name, 'Late Monsoon');

  const recovered = updateAlbumCoverRecord(renamed, 'album-1', '/new-cover.jpg', '2026-02-03T00:00:00.000Z');
  assert.equal(recovered.find((a) => a.id === 'album-1')?.coverUrl, '/new-cover.jpg');

  const deleted = deleteAlbumRecord(recovered, 'album-1');
  assert.equal(deleted.length, 1);
  assert.equal(deleted[0].name, 'Winter Kyoto');
});

test('photo category filtering, counts, addition, and deletion stay synchronized', () => {
  const counts = getAlbumPhotoCounts(baseAlbum);
  assert.deepEqual(counts, { digicam: 1, phone: 1, total: 2 });
  assert.equal(getPhotosByCategory(baseAlbum, 'DIGICAM').length, 1);
  assert.equal(getPhotosByCategory(baseAlbum, 'PHONE').length, 1);

  const addedPhoto: PhotoItem = {
    id: 'p3',
    albumId: 'album-1',
    category: 'PHONE',
    title: 'Coffee Table',
    thumbnailUrl: '/p3-thumb.jpg',
    originalUrl: '/p3.jpg',
    published: true,
    createdAt: '2026-01-03T00:00:00.000Z',
  };

  const withAdded = addPhotosToAlbumRecord([baseAlbum], 'album-1', [addedPhoto]);
  assert.deepEqual(getAlbumPhotoCounts(withAdded[0]), { digicam: 1, phone: 2, total: 3 });

  const afterDelete = deletePhotoFromAlbumRecord(withAdded, 'album-1', 'p2');
  assert.deepEqual(getAlbumPhotoCounts(afterDelete[0]), { digicam: 1, phone: 1, total: 2 });
});

test('lightbox index navigation wraps cleanly and formats counter', () => {
  assert.equal(getNextPhotoIndex(0, 3), 1);
  assert.equal(getNextPhotoIndex(2, 3), 0);
  assert.equal(getPrevPhotoIndex(0, 3), 2);
  assert.equal(getPrevPhotoIndex(2, 3), 1);
  assert.equal(getNextPhotoIndex(0, 0), -1);
  assert.equal(formatPhotoCounter(0, 5), '01 / 05');
  assert.equal(formatPhotoCounter(9, 12), '10 / 12');
  assert.equal(formatPhotoCounter(-1, 0), '00 / 00');
});

test('normalizeImageUrl converts GitHub blob, Drive, Dropbox, and flat filenames cleanly', () => {
  assert.equal(
    normalizeImageUrl('https://github.com/u/r/blob/main/IMG_1352.jpg'),
    'https://raw.githubusercontent.com/u/r/main/IMG_1352.jpg'
  );
  assert.equal(
    normalizeImageUrl('https://drive.google.com/file/d/abc123_XY/view?usp=sharing'),
    'https://lh3.googleusercontent.com/d/abc123_XY'
  );
  assert.equal(
    normalizeImageUrl('https://www.dropbox.com/s/xyz/photo.jpg?dl=0'),
    'https://www.dropbox.com/s/xyz/photo.jpg?raw=1'
  );
  assert.equal(normalizeImageUrl('IMG_1352.jpg'), '/IMG_1352.jpg');
  assert.equal(normalizeImageUrl('javascript:alert(1)'), null);
});

test('parseBulkImageUrls parses multi-line URLs and skips invalid lines', () => {
  const res = parseBulkImageUrls(
    'https://example.com/1352.jpg\nIMG_1353.png\njavascript:evil()\nhttps://github.com/u/r/blob/main/1401.jpg'
  );
  assert.equal(res.validUrls.length, 3);
  assert.equal(res.invalidCount, 1);
  assert.equal(titleFromImageUrl(res.validUrls[0]), '1352');
});

test('detectAlbumIdFromPhotoName sorts 1352-1377 to day one and 1401-1504 to zeroth', () => {
  assert.equal(detectAlbumIdFromPhotoName('IMG_1352.JPG'), DAY_ONE_ALBUM_ID);
  assert.equal(detectAlbumIdFromPhotoName('https://example.com/1377.png'), DAY_ONE_ALBUM_ID);
  assert.equal(detectAlbumIdFromPhotoName('IMG_1401.JPG'), ZEROTH_ALBUM_ID);
  assert.equal(detectAlbumIdFromPhotoName('https://example.com/DSC_1504.jpg?v=1'), ZEROTH_ALBUM_ID);
  assert.equal(detectAlbumIdFromPhotoName('vacation.jpg'), null);
});

import type { Album } from './archiveTypes';
import { DAY_ONE_ALBUM_ID, ZEROTH_ALBUM_ID } from './archive';

const DAY_ONE_COVER = '/cover_monsoon_goa_1797699900321.jpg';
const ZEROTH_COVER = '/cover_kyoto_quiet_1797699900479.jpg';

/**
 * Starter albums matching the user's exact structure:
 * - "day one" (photos 1352–1377)
 * - "zeroth" (photos 1401–1504)
 *
 * Photos uploaded from phone or pasted as URLs automatically replace these
 * preview covers when the user sets their own photo as the album cover.
 */
export const SEED_ALBUMS: Album[] = [
  {
    id: DAY_ONE_ALBUM_ID,
    name: 'day one',
    coverUrl: DAY_ONE_COVER,
    published: true,
    digicamCount: 0,
    phoneCount: 0,
    createdAt: '2026-10-01T10:00:00.000Z',
    updatedAt: '2026-10-01T10:00:00.000Z',
    photos: [],
  },
  {
    id: ZEROTH_ALBUM_ID,
    name: 'zeroth',
    coverUrl: ZEROTH_COVER,
    published: true,
    digicamCount: 0,
    phoneCount: 0,
    createdAt: '2026-09-01T10:00:00.000Z',
    updatedAt: '2026-09-01T10:00:00.000Z',
    photos: [],
  },
];

// sampul/reviews.json dan sampul/lists.json (docs/kontrak-data-sampul.md). Ditulis Sampul, hanya dibaca di sini.
import { SAMPUL, parseFile, bool, day, id, int, list, oneOf, slug, stamp, text, unique, work } from './check.js';
import { readLists } from './lists.js';

export const REVIEWS = 'sampul/reviews.json';
export const LISTS = 'sampul/lists.json';

const creators = (ctx, at, r) => ({ creators: text(ctx, `${at}.creators`, r.creators, { max: 300, empty: true }) });

/** Hasilnya berbentuk sama dengan review Cinescope, supaya halaman tidak perlu tahu app pengirimnya. */
export function parseReviews(json) {
  const { ctx, raw } = parseFile(REVIEWS, json, 'sampul-blog', 1);
  const posts = list(ctx, 'posts', raw.posts, { max: 5000 }, (r, at) => ({
    id: id(ctx, `${at}.id`, r.id),
    slug: slug(ctx, `${at}.slug`, r.slug),
    ...work(ctx, at, r, SAMPUL),
    ...creators(ctx, at, r),
    rating: int(ctx, `${at}.rating`, r.rating, 10, 100, true),
    liked: bool(ctx, `${at}.liked`, r.liked),
    rewatch: bool(ctx, `${at}.repeat`, r.repeat),
    watchMode: null,
    status: oneOf(ctx, `${at}.status`, r.status, ['completed', 'ongoing', 'dropped']),
    watchedOn: day(ctx, `${at}.finishedOn`, r.finishedOn),
    review: text(ctx, `${at}.review`, r.review, { max: 10_000 }),
    spoiler: bool(ctx, `${at}.spoiler`, r.spoiler),
    publishedAt: stamp(ctx, `${at}.publishedAt`, r.publishedAt),
    updatedAt: stamp(ctx, `${at}.updatedAt`, r.updatedAt),
  }));
  unique(ctx, 'posts', posts, 'id');
  unique(ctx, 'posts', posts, 'slug');
  return ctx.done(posts);
}

export const parseLists = json => readLists(LISTS, json, 'sampul-lists', SAMPUL, creators);

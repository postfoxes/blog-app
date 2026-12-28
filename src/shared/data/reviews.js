// cinescope/reviews.json (docs/kontrak-data-cinescope.md). Ditulis Cinescope, hanya dibaca di sini.
import { CINESCOPE, parseFile, bool, day, id, int, list, oneOf, slug, stamp, text, unique, work } from './check.js';

export const FILE = 'cinescope/reviews.json';

export function parseReviews(json) {
  const { ctx, raw } = parseFile(FILE, json, 'cinescope-blog', 2);
  const posts = list(ctx, 'posts', raw.posts, { max: 5000 }, (r, at) => ({
    id: id(ctx, `${at}.id`, r.id),
    slug: slug(ctx, `${at}.slug`, r.slug),
    ...work(ctx, at, r, CINESCOPE),
    rating: int(ctx, `${at}.rating`, r.rating, 10, 100, true),
    liked: bool(ctx, `${at}.liked`, r.liked),
    rewatch: bool(ctx, `${at}.rewatch`, r.rewatch),
    watchMode: oneOf(ctx, `${at}.watchMode`, r.watchMode, ['binge', 'live'], true),
    status: oneOf(ctx, `${at}.status`, r.status, ['completed', 'watching', 'dropped']),
    watchedOn: day(ctx, `${at}.watchedOn`, r.watchedOn),
    review: text(ctx, `${at}.review`, r.review, { max: 10_000 }),
    spoiler: bool(ctx, `${at}.spoiler`, r.spoiler),
    publishedAt: stamp(ctx, `${at}.publishedAt`, r.publishedAt),
    updatedAt: stamp(ctx, `${at}.updatedAt`, r.updatedAt),
  }));
  unique(ctx, 'posts', posts, 'id');
  unique(ctx, 'posts', posts, 'slug');
  return ctx.done(posts);
}

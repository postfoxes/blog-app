// cinescope/lists.json (docs/kontrak-data-cinescope.md). Ditulis Cinescope, hanya dibaca di sini.
import { CINESCOPE, parseFile, bool, id, int, list, oneOf, slug, stamp, text, unique, work } from './check.js';

export const FILE = 'cinescope/lists.json';

export const parseLists = json => readLists(FILE, json, 'cinescope-lists', CINESCOPE);

/** List dari app mana pun. `extra` membaca kolom judul yang hanya dimiliki app itu. */
export function readLists(file, json, format, app, extra = () => ({})) {
  const { ctx, raw } = parseFile(file, json, format, 1);
  const lists = list(ctx, 'lists', raw.lists, { max: 500 }, (r, at) => {
    const showRatings = bool(ctx, `${at}.showRatings`, r.showRatings);
    const items = list(ctx, `${at}.items`, r.items, { min: 1, max: 1000 }, (x, where) => {
      const item = { ...work(ctx, where, x, app), ...extra(ctx, where, x) };
      if (showRatings) item.rating = int(ctx, `${where}.rating`, x.rating, 10, 100, true);
      else if (Object.hasOwn(x, 'rating')) ctx.fail(`${where}.rating`, 'tidak boleh ada karena showRatings mati');
      return item;
    });
    unique(ctx, `${at}.items`, items, 'titleId');
    return {
      id: id(ctx, `${at}.id`, r.id),
      slug: slug(ctx, `${at}.slug`, r.slug),
      title: text(ctx, `${at}.title`, r.title, { max: 60 }),
      kind: oneOf(ctx, `${at}.kind`, r.kind, ['ranked', 'plain']),
      showRatings,
      items,
      publishedAt: stamp(ctx, `${at}.publishedAt`, r.publishedAt),
      updatedAt: stamp(ctx, `${at}.updatedAt`, r.updatedAt),
    };
  });
  unique(ctx, 'lists', lists, 'id');
  unique(ctx, 'lists', lists, 'slug');
  return ctx.done(lists);
}

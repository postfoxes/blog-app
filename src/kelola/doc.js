// Bentuk tulisan di editor, dan perubahannya dari dan ke blok yang disimpan (docs/design/rencana.md).
import { Schema } from './vendor/prosemirror-model.js';
import { Ctx } from '../shared/data/check.js';
import { block, isHref } from '../shared/data/post.js';

const PICTURE = ['type', 'src', 'still', 'alt', 'caption', 'width', 'height'];
const PLAYLIST = ['title', 'link', 'note', 'cover', 'tracks'];
/** Gambar dan playlist hanya dikenali dari salinan editor ini sendiri. Yang dari halaman lain tidak ikut tertempel. */
const reader = (attribute, types) => dom => {
  try {
    const raw = JSON.parse(dom.getAttribute(attribute));
    const ctx = new Ctx('');
    const b = block(ctx, raw, '');
    return ctx.problems.length || !types.includes(b?.type) ? false : b;
  } catch { return false; }
};

export const schema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: { group: 'block', content: 'inline*', parseDOM: [{ tag: 'p' }], toDOM: () => ['p', 0] },
    heading: { group: 'block', content: 'inline*', defining: true, parseDOM: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].map(tag => ({ tag })), toDOM: () => ['h2', 0] },
    quote: { group: 'block', content: 'paragraph+', defining: true, parseDOM: [{ tag: 'blockquote' }], toDOM: () => ['blockquote', 0] },
    bullet_list: { group: 'block', content: 'list_item+', parseDOM: [{ tag: 'ul' }], toDOM: () => ['ul', 0] },
    ordered_list: { group: 'block', content: 'list_item+', parseDOM: [{ tag: 'ol' }], toDOM: () => ['ol', 0] },
    list_item: { content: 'paragraph', defining: true, parseDOM: [{ tag: 'li' }], toDOM: () => ['li', 0] },
    picture: {
      group: 'block', atom: true, draggable: true,
      attrs: Object.fromEntries(PICTURE.map(k => [k, { default: null }])),
      parseDOM: [{ tag: 'figure[data-gambar]', getAttrs: reader('data-gambar', ['image', 'gif']) }],
      toDOM: node => ['figure', { 'data-gambar': JSON.stringify(node.attrs) }],
    },
    playlist: {
      group: 'block', atom: true, draggable: true,
      attrs: Object.fromEntries(PLAYLIST.map(k => [k, { default: null }])),
      parseDOM: [{ tag: 'section[data-playlist]', getAttrs: reader('data-playlist', ['playlist']) }],
      toDOM: node => ['section', { 'data-playlist': JSON.stringify({ type: 'playlist', ...node.attrs }) }],
    },
    text: { group: 'inline' },
    hard_break: { group: 'inline', inline: true, selectable: false, parseDOM: [{ tag: 'br' }], toDOM: () => ['br'] },
  },
  marks: {
    link: {
      attrs: { href: {} },
      inclusive: false,
      parseDOM: [{ tag: 'a[href]', getAttrs: dom => { const href = dom.getAttribute('href'); return isHref(href) ? { href } : false; } }],
      toDOM: mark => ['a', { href: mark.attrs.href }, 0],
    },
    bold: { parseDOM: [{ tag: 'strong' }, { tag: 'b', getAttrs: dom => dom.style.fontWeight !== 'normal' && null }, { style: 'font-weight', getAttrs: v => /^(bold(er)?|[6-9]\d{2})$/.test(v) && null }], toDOM: () => ['strong', 0] },
    italic: { parseDOM: [{ tag: 'i' }, { tag: 'em' }, { style: 'font-style=italic' }], toDOM: () => ['em', 0] },
  },
});

const { nodes: N, marks: M } = schema;

function inline(runs) {
  return runs.flatMap(r => {
    const marks = [r.href && M.link.create({ href: r.href }), r.b && M.bold.create(), r.i && M.italic.create()].filter(Boolean);
    return r.t.split('\n').flatMap((t, i) => [i && N.hard_break.create(null, null, marks), t && schema.text(t, marks)].filter(Boolean));
  });
}

const p = runs => N.paragraph.create(null, inline(runs));

/** Blok tersimpan menjadi dokumen editor. */
export function toDoc(body) {
  const blocks = body.map(b => {
    switch (b.type) {
      case 'p': return p(b.text);
      case 'h2': return N.heading.create(null, inline(b.text));
      case 'quote': return N.quote.create(null, [p(b.text)]);
      case 'ul': case 'ol': return N[b.type === 'ul' ? 'bullet_list' : 'ordered_list'].create(null, b.items.map(x => N.list_item.create(null, [p(x)])));
      case 'image': case 'gif': return N.picture.create(b);
      case 'playlist': return N.playlist.create(b);
      default: throw new Error('Jenis blok tidak dikenal.');
    }
  });
  return N.doc.create(null, blocks.length ? blocks : [p([])]);
}

/** Potongan teks dari satu atau beberapa paragraf, dipisah baris baru. Potongan bersebelahan yang formatnya sama digabung. */
function runs(...paragraphs) {
  const out = [];
  paragraphs.forEach((node, i) => { if (i) add('\n', []); node.forEach(child => add(child.isText ? child.text : '\n', child.marks)); });
  return out;

  function add(t, marks) {
    const run = { t };
    for (const m of marks) {
      if (m.type === M.bold) run.b = true;
      if (m.type === M.italic) run.i = true;
      if (m.type === M.link) run.href = m.attrs.href;
    }
    const last = out.at(-1);
    if (last && last.b === run.b && last.i === run.i && last.href === run.href) last.t += t; else out.push(run);
  }
}

const children = node => Array.from({ length: node.childCount }, (_, i) => node.child(i));

/** Dokumen editor menjadi blok. Paragraf di dalam satu kutipan digabung dengan baris baru. */
export function fromDoc(doc) {
  return children(doc).map(node => {
    switch (node.type) {
      case N.paragraph: return { type: 'p', text: runs(node) };
      case N.heading: return { type: 'h2', text: runs(node) };
      case N.quote: return { type: 'quote', text: runs(...children(node)) };
      case N.bullet_list: case N.ordered_list:
        return { type: node.type === N.bullet_list ? 'ul' : 'ol', items: children(node).map(li => runs(li.firstChild)) };
      case N.picture: {
        const { still, ...rest } = node.attrs;
        return still ? { ...rest, still } : rest;
      }
      case N.playlist: return { type: 'playlist', ...node.attrs };
      default: throw new Error('Jenis blok tidak dikenal.');
    }
  });
}

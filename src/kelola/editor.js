// Bidang isi tulisan dan tombol formatnya.
import { baseKeymap, chainCommands, exitCode, lift, setBlockType, toggleMark, wrapIn } from './vendor/prosemirror-commands.js';
import { history, redo, undo } from './vendor/prosemirror-history.js';
import { inputRules, textblockTypeInputRule, wrappingInputRule } from './vendor/prosemirror-inputrules.js';
import { keymap } from './vendor/prosemirror-keymap.js';
import { liftListItem, splitListItem, wrapInList } from './vendor/prosemirror-schema-list.js';
import { EditorState, Plugin, TextSelection } from './vendor/prosemirror-state.js';
import { Fragment, Slice } from './vendor/prosemirror-model.js';
import { EditorView } from './vendor/prosemirror-view.js';
import { fromDoc, schema, toDoc } from './doc.js';
import { serviceOf } from '../shared/data/post.js';
import { h } from './dom.js';

const { nodes: N, marks: M } = schema;

const inside = (state, ...types) => {
  const { $from } = state.selection;
  for (let d = $from.depth; d > 0; d--) if (types.includes($from.node(d).type)) return true;
  return false;
};
const markActive = (state, type) => {
  const { from, to, empty, $from } = state.selection;
  return empty ? !!type.isInSet(state.storedMarks || $from.marks()) : state.doc.rangeHasMark(from, to, type);
};

const toggleHeading = (state, dispatch) => setBlockType(inside(state, N.heading) ? N.paragraph : N.heading)(state, dispatch);
const toggleQuote = (state, dispatch) => (inside(state, N.quote) ? lift : wrapIn(N.quote))(state, dispatch);
const toggleList = (state, dispatch) => (inside(state, N.list_item) ? liftListItem(N.list_item) : wrapInList(N.bullet_list))(state, dispatch);
const hardBreak = chainCommands(exitCode, (state, dispatch) => {
  dispatch?.(state.tr.replaceSelectionWith(N.hard_break.create()).scrollIntoView());
  return true;
});

const TOOLS = [
  { label: 'Tebal', text: 'B', cls: 'b', run: toggleMark(M.bold), active: s => markActive(s, M.bold) },
  { label: 'Miring', text: 'I', cls: 'i', run: toggleMark(M.italic), active: s => markActive(s, M.italic) },
  { label: 'Subjudul', text: 'H', cls: 'b', run: toggleHeading, active: s => inside(s, N.heading) },
  { label: 'Kutipan', text: '”', cls: 'b big', run: toggleQuote, active: s => inside(s, N.quote) },
  { label: 'Daftar', text: '•', cls: 'b big', run: toggleList, active: s => inside(s, N.list_item) },
  { label: 'Urungkan', text: '↶', cls: 'big', run: undo },
];

const placeholder = new Plugin({
  props: {
    attributes: ({ doc }) => (doc.childCount === 1 && doc.firstChild.type === N.paragraph && !doc.firstChild.childCount ? { class: 'blank-doc' } : {}),
  },
});

/** Batas tautan di sekitar kursor, supaya seluruh tautannya bisa diubah tanpa memilih teksnya. */
function linkAt(state) {
  const { $from, from, to, empty } = state.selection;
  if (!empty) return { from, to, href: null };
  const at = $from.parent.childAfter($from.parentOffset);
  const near = at.node && M.link.isInSet(at.node.marks) ? at : $from.parent.childBefore($from.parentOffset);
  const mark = near.node && M.link.isInSet(near.node.marks);
  if (!mark) return { from, to, href: null };
  // Satu tautan bisa terpotong oleh tebal atau miring.
  let start = near.index;
  let end = near.index + 1;
  while (start > 0 && mark.isInSet($from.parent.child(start - 1).marks)) start--;
  while (end < $from.parent.childCount && mark.isInSet($from.parent.child(end).marks)) end++;
  let pos = $from.start();
  let a = pos;
  for (let i = 0; i < end; i++) { if (i === start) a = pos; pos += $from.parent.child(i).nodeSize; }
  return { from: a, to: pos, href: mark.attrs.href };
}

const still = window.matchMedia('(prefers-reduced-motion: reduce)');

/**
 * @param {{ body: object[], onChange: () => void, urlOf: (name: string) => string|undefined, onPicture: (attrs: object, edit: { change: (attrs: object) => void, remove: () => void, above: () => void }) => void, onPlaylist: (attrs: object, edit: object) => void }} options
 * @returns {{ dom: HTMLElement, toolbar: HTMLElement[], body: () => object[], focus: () => void, selected: () => { text: string, href: string|null }, link: (href: string|null, text?: string) => void, picture: (attrs: object) => void, playlist: (attrs: object) => void, destroy: () => void }}
 */
export function createEditor({ body, onChange, urlOf, onPicture, onPlaylist }) {
  const dom = h('div');
  const buttons = TOOLS.map(tool => h('button', {
    type: 'button', 'aria-label': tool.label, title: tool.label, class: tool.cls, 'aria-pressed': tool.active && 'false',
    // Menekan tombol tidak boleh memindahkan fokus, supaya papan ketik HP tetap terbuka.
    onpointerdown: e => e.preventDefault(), onmousedown: e => e.preventDefault(),
    onclick: () => { tool.run(view.state, view.dispatch, view); view.focus(); },
  }, tool.text));
  const paint = state => TOOLS.forEach((tool, i) => tool.active && buttons[i].setAttribute('aria-pressed', String(tool.active(state))));

  const view = new EditorView(dom, {
    state: EditorState.create({
      doc: toDoc(body),
      plugins: [
        inputRules({ rules: [
          textblockTypeInputRule(/^##?\s$/, N.heading),
          wrappingInputRule(/^\s*>\s$/, N.quote),
          wrappingInputRule(/^\s*[-*]\s$/, N.bullet_list),
          wrappingInputRule(/^1[.)]\s$/, N.ordered_list),
        ] }),
        keymap({
          'Mod-z': undo, 'Mod-y': redo, 'Shift-Mod-z': redo,
          'Mod-b': toggleMark(M.bold), 'Mod-i': toggleMark(M.italic),
          'Shift-Enter': hardBreak, Enter: splitListItem(N.list_item),
        }),
        keymap(baseKeymap),
        history(),
        placeholder,
      ],
    }),
    // Gambar dari draf lain tidak ada di sini, jadi tidak ikut tertempel.
    transformPasted: slice => {
      let known = true;
      slice.content.descendants(n => { if (lost(n)) known = false; });
      return known ? slice : withoutUnknown(slice);
    },
    nodeViews: { picture: pictureView, playlist: playlistView },
    attributes: { class: 'read', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Isi tulisan' },
    dispatchTransaction(tr) {
      const state = view.state.apply(tr);
      view.updateState(state);
      paint(state);
      if (tr.docChanged) onChange();
    },
  });
  paint(view.state);

  function lost(n) {
    const name = n.type === N.picture ? n.attrs.src : n.type === N.playlist ? n.attrs.cover : null;
    return !!name && !urlOf(name);
  }
  /** Gambar yang tidak dikenal dibuang. Playlist tetap ikut, hanya sampulnya yang dilepas. */
  function withoutUnknown(slice) {
    const keep = [];
    slice.content.forEach(n => {
      if (!lost(n)) keep.push(n);
      else if (n.type === N.playlist) keep.push(N.playlist.create({ ...n.attrs, cover: null }));
    });
    return new Slice(Fragment.from(keep), keep[0]?.isAtom ? 0 : Math.min(slice.openStart, keep.length), keep.at(-1)?.isAtom ? 0 : Math.min(slice.openEnd, keep.length));
  }

  // Dideklarasikan sebagai function karena EditorView sudah memakainya saat dibuat.
  function editButton(node, getPos, open) {
    return h('button.btn.on', { type: 'button', onclick: () => open(node.attrs, {
      change: attrs => view.dispatch(view.state.tr.setNodeMarkup(getPos(), null, { ...node.attrs, ...attrs })),
      remove: () => { const at = getPos(); view.dispatch(view.state.tr.delete(at, at + 1)); },
      above: () => { addParagraph(getPos()); view.focus(); },
    }) }, 'Ubah');
  }

  function pictureView(node, _view, getPos) {
    const a = node.attrs;
    const edit = editButton(node, getPos, onPicture);
    return {
      dom: h('figure', null,
        h(`img${a.width >= 400 && a.width >= a.height ? '.fill' : ''}`, { src: urlOf(a.still && still.matches ? a.still : a.src), alt: a.alt, width: a.width, height: a.height, draggable: 'false' }),
        a.caption && h('figcaption', null, a.caption), edit),
      stopEvent: e => edit.contains(e.target),
    };
  }

  /** Pratinjau kartu. Daftar lagunya diubah lewat lembar Ubah, jadi di sini hanya jumlahnya. */
  function playlistView(node, _view, getPos) {
    const a = node.attrs;
    const edit = editButton(node, getPos, onPlaylist);
    return {
      dom: h('section.pl', null, h('div.plh', null,
        a.cover && h('img.plbg', { src: urlOf(a.cover), alt: '', draggable: 'false' }),
        a.cover ? h('img.plart', { src: urlOf(a.cover), alt: '', draggable: 'false' }) : h('span.plart', { 'aria-hidden': 'true' }, '♫'),
        h('div', null,
          h('p.small', null, ['Playlist', serviceOf(a.link), a.tracks.length && `${a.tracks.length} lagu`].filter(Boolean).join(' · ')),
          h('h2', null, a.title), a.note && h('p', null, a.note))), edit),
      stopEvent: e => edit.contains(e.target),
    };
  }

  /** Memasang blok di bawah blok tempat kursor berada, lalu memindahkan kursor ke bawahnya. */
  function place(node) {
    const { $from, to } = view.state.selection;
    const { tr } = view.state;
    const blank = $from.depth === 1 && $from.parent.type === N.paragraph && !$from.parent.childCount;
    const at = blank ? $from.before(1) : $from.depth ? $from.after(1) : to;
    if (blank) tr.delete(at, $from.after(1));
    tr.insert(at, node);
    if (tr.doc.nodeAt(at + 1)?.type !== N.paragraph) tr.insert(at + 1, N.paragraph.create());
    view.dispatch(tr.setSelection(TextSelection.create(tr.doc, at + 2)).scrollIntoView());
    view.focus();
  }

  /** Paragraf kosong baru dengan kursor di dalamnya. */
  function addParagraph(at) {
    const tr = view.state.tr.insert(at, N.paragraph.create());
    view.dispatch(tr.setSelection(TextSelection.create(tr.doc, at + 1)).scrollIntoView());
  }

  return {
    dom,
    toolbar: buttons,
    body: () => fromDoc(view.state.doc),
    focus: () => view.focus(),
    selected() {
      const { from, to, href } = linkAt(view.state);
      return { text: view.state.doc.textBetween(from, to, ' ', ' '), href };
    },
    /** Memasang tautan di teks yang dipilih atau di tautan pada kursor; tanpa keduanya, `text` disisipkan. null melepas tautan. */
    link(href, text = '') {
      if (view.state.selection.node) addParagraph(view.state.selection.to);
      const { from, to } = linkAt(view.state);
      let { tr } = view.state;
      if (from === to && href) {
        const node = schema.text(text || href, [M.link.create({ href })]);
        tr = tr.replaceWith(from, to, node).removeStoredMark(M.link);
      } else {
        tr = tr.removeMark(from, to, M.link);
        if (href) tr = tr.addMark(from, to, M.link.create({ href }));
      }
      view.dispatch(tr.scrollIntoView());
      view.focus();
    },
    picture: attrs => place(N.picture.create(attrs)),
    playlist: attrs => place(N.playlist.create(attrs)),
    destroy: () => view.destroy(),
  };
}

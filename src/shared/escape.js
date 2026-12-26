// Satu-satunya jalan teks data masuk ke HTML, baik isi elemen maupun nilai atribut berkutip.
const MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => MAP[c]);

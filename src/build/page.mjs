// Kerangka HTML halaman publik. Halaman publik tidak memuat JavaScript sama sekali, dan CSP melarangnya.
import { esc } from '../shared/escape.js';

export const PUBLIC_CSP = "default-src 'none'; img-src 'self' https://s4.anilist.co https://image.tmdb.org; style-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'";

/**
 * @param {{ root: string, title: string, description?: string, body: string }} p
 *   root: jalan relatif ke akar situs ('' atau '../../'); body: HTML yang sudah aman.
 */
export function page({ root, title, description = '', body }) {
  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${PUBLIC_CSP}">
<meta name="referrer" content="no-referrer">
<meta name="color-scheme" content="light dark">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="stylesheet" href="${root}style.css">
</head>
<body>
${body}
</body>
</html>
`;
}

/* Parch icon artwork as SVG strings. Used to render the app icon and the PDF document icon. */
const PALETTES = {
  ink:    { name: 'Ink',    bg: '#17181c', page: '#ffffff', accent: '#e5484d', line: '#dcdcd8', band: '#e5484d', bandText: '#ffffff' },
  walnut: { name: 'Walnut', bg: '#33261c', page: '#f3e7cf', accent: '#d0702f', line: '#dccba8', band: '#d0702f', bandText: '#ffffff' },
  forest: { name: 'Forest', bg: '#143a2e', page: '#f6f1e4', accent: '#e0aa3e', line: '#d6d0bd', band: '#143a2e', bandText: '#f0c463' },
  cobalt: { name: 'Cobalt', bg: '#1f44e0', page: '#ffffff', accent: '#0b1f73', line: '#d3dcfa', band: '#1f44e0', bandText: '#ffffff' },
  paper:  { name: 'Paper',  bg: '#f1eee7', page: '#17181c', accent: '#e5484d', line: '#3b3d45', band: '#17181c', bandText: '#ffffff' },
};
/* Each mark is drawn in a 1024 box. */
const MARKS = {
  corner: p => `<path fill="${p.page}" d="M348 232H582L712 362V756a36 36 0 0 1-36 36H348a36 36 0 0 1-36-36V268a36 36 0 0 1 36-36Z"/>
    <path fill="${p.accent}" d="M582 232L712 362H618a36 36 0 0 1-36-36Z"/>
    <rect fill="${p.line}" x="372" y="470" width="280" height="30" rx="15"/><rect fill="${p.line}" x="372" y="544" width="280" height="30" rx="15"/><rect fill="${p.line}" x="372" y="618" width="170" height="30" rx="15"/>`,
  letter: p => `<path fill="${p.page}" fill-rule="evenodd" d="M326 212H604L734 342V540a36 36 0 0 1-36 36H476V776a36 36 0 0 1-36 36H326a36 36 0 0 1-36-36V248a36 36 0 0 1 36-36ZM476 368V452H584a16 16 0 0 0 16-16V384a16 16 0 0 0-16-16Z"/>
    <path fill="${p.accent}" d="M604 212L734 342H640a36 36 0 0 1-36-36Z"/>`,
  curl: p => `<path fill="${p.page}" d="M338 222H686a36 36 0 0 1 36 36V632L552 802H338a36 36 0 0 1-36-36V258a36 36 0 0 1 36-36Z"/>
    <path fill="${p.accent}" d="M722 632L552 802V668a36 36 0 0 1 36-36Z"/>
    <rect fill="${p.line}" x="372" y="330" width="280" height="30" rx="15"/><rect fill="${p.line}" x="372" y="404" width="280" height="30" rx="15"/><rect fill="${p.line}" x="372" y="478" width="170" height="30" rx="15"/>`,
};
const appSvg = (mark, pal) => { const p = PALETTES[pal]; return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><rect x="64" y="64" width="896" height="896" rx="206" fill="${p.bg}"/>${MARKS[mark](p)}</svg>`; };
/* Document icon for PDF files: a white sheet with a folded corner, the Parch mark, and a PDF band. */
const docSvg = (mark, pal) => { const p = PALETTES[pal];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
    <path fill="#ffffff" stroke="#c9ccd1" stroke-width="14" stroke-linejoin="round" d="M236 56H628L828 256V912a56 56 0 0 1-56 56H236a56 56 0 0 1-56-56V112a56 56 0 0 1 56-56Z"/>
    <path fill="#e4e6ea" stroke="#c9ccd1" stroke-width="14" stroke-linejoin="round" d="M628 56L828 256H684a56 56 0 0 1-56-56Z"/>
    <g transform="translate(236 150) scale(.36)"><rect x="64" y="64" width="896" height="896" rx="206" fill="${p.bg}"/>${MARKS[mark](p)}</g>
    <rect x="108" y="596" width="808" height="248" rx="44" fill="${p.band}"/>
    <text x="512" y="786" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="196" letter-spacing="10" fill="${p.bandText}">PDF</text></svg>`; };
module.exports = { PALETTES, MARKS, appSvg, docSvg };

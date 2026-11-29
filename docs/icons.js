// Each icon uses a 24 × 24 viewBox and inherits the current text color.
const paths = {
 layout:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M10 4v16"/>',
 book:'<path d="M12 5c-3-2-6-2-9-1v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-6-1-9 1zm0 0v15"/>',
 help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 0 1 5 0c0 2-2.5 2-2.5 4m0 3h.01"/>',
 cap:'<path d="m2 9 10-5 10 5-10 5zm4 3v5c4 3 8 3 12 0v-5m4-3v7"/>',
 image:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1.5"/><path d="m3 17 5-5 4 4 4-6 5 7"/>',
 upload:'<path d="M6.4 18H6a4.5 4.5 0 0 1-1-8.9A7 7 0 0 1 18.4 8 5 5 0 0 1 19 18h-1.5M12 20V9m-4 4 4-4 4 4"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9h.01"/>',
 expand:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>',
 left:'<path d="m14.5 6-6 6 6 6"/>',right:'<path d="m9.5 6 6 6-6 6"/>',down:'<path d="m6 9 6 6 6-6"/>',
 fileimage:'<path d="M5 3h9l5 5v13H5zM14 3v6h5M8 17l3-4 2 2 2-3 2 5"/>',
 circlecheck:'<circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16 9"/>',
 shield:'<path d="m12 3 8 3v6c0 5-4 7-8 9-4-2-8-4-8-9V6z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-13 4h2m4 0h2m-8 3h2"/>',
 edit:'<path d="m14.5 5.5 4 4M4 20l4.5-1 12-12a2 2 0 0 0-4-4l-12 12z"/>',
 checklist:'<path d="m2.5 6 1.5 1.5L7 4m3 2h11M2.5 13l1.5 1.5 3-3.5m3 2h11M3 19h4m3 0h11"/>',
 warn:'<path d="m10.4 4-8 14A1.4 1.4 0 0 0 4 20h16a1.4 1.4 0 0 0 1.5-2l-8-14a1.8 1.8 0 0 0-3.1 0z"/><path d="M12 8v5m0 3h.01"/>',
 download:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/>',
 sheet:'<path d="M5 3h10l4 5v13H5zM14 3v6h5m-11 3h8v6H8zm0 3h8m-4-3v6"/>',
 code:'<path d="m8 8-4 4 4 4m8-8 4 4-4 4m-3-11-2 14"/>',
 arrowup:'<path d="M6 18 18 6M7 6h11v11"/>',
 x:'<path d="m6 6 12 12M6 18 18 6"/>',
 scan:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M2 12h20"/>',
 trash:'<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
 check:'<path d="m4 12 5 5L20 6"/>'
};
export function icon(name) {
 return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(paths[name]||'')+'</svg>';
}
export function paintIcons(root=document) {
 root.querySelectorAll('[data-icon]').forEach(el=>{el.innerHTML=icon(el.getAttribute('data-icon'));});
}

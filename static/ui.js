export const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths={
 map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2z M9 3v16m6-14v16',
 mic:'M9 5a3 3 0 016 0v7a3 3 0 01-6 0z M5 11v1a7 7 0 0014 0v-1m-7 8v3m-4 0h8',
 clipboard:'M8 5H5v16h14V5h-3 M9 3h6v4H9z M8 13l3 3 5-6',
 grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 settings:'M4 6h8m4 0h4M4 12h2m4 0h10M4 18h10m4 0h2 M12 3v6m-6 0v6m8 0v6',
 layers:'M2 8l10-5 10 5-10 5z M3 13l9 5 9-5M4 18l8 4 8-4',
 route:'M5 19H3v-3h4v4H5z M18 4h3v4h-4V4z M7 18h5a3 3 0 000-6H9a3 3 0 010-6h8',
 file:'M5 3h10l4 4v14H5z M14 3v6h5M8 13h8m-8 4h5',
 check:'M3 12l6 6L21 6', plus:'M12 4v16M4 12h16', sound:'M3 9h4l5-5v16l-5-5H3z M16 8q4 4 0 8m3-11q7 7 0 14',
 clock:'M21 12a9 9 0 11-18 0 9 9 0 0118 0z M12 6v6l4 2',
 pin:'M19 9c0 5-7 12-7 12S5 14 5 9a7 7 0 1114 0z M14 9a2 2 0 11-4 0 2 2 0 014 0z',
 users:'M15 7a4 4 0 11-8 0 4 4 0 018 0z M3 21v-2a8 8 0 0116 0v2',
 send:'M3 11l18-8-6 18-4-7z M11 14L21 3',play:'M7 4l13 8-13 8z',refresh:'M3 10a9 9 0 111 8M3 4v6h6',
 flag:'M5 22V3q5-3 8 0t7 0v10q-4 3-8 0t-7 0'
};
export const icon=k=>'<i data-icon="'+k+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+(paths[k]||paths.grid)+'"/></svg></i>';
export function hydrate(){document.querySelectorAll('i[data-icon]:empty').forEach(el=>el.outerHTML=icon(el.dataset.icon))}
export const wave='<div class="wave" aria-hidden="true">'+[8,14,9,20,26,12,19,29,16,23,13,27,19,11,18,26,13,22,10,16,8].map(h=>'<b style="height:'+h+'px"></b>').join('')+'</div>';
export const names={school:'School Bridge',market:'Market Bridge'};
export const label=b=>names[b]||'Location unresolved';
export function wardMap(ward,sim){
 const area='0 0 726 358',points=ward.points;
 const roads=ward.edges.map(([a,b,bridge])=>{
 const [x,y]=points[a],[u,v]=points[b];
 const d='M'+x+' '+y+' L'+u+' '+v;
 const closed=Boolean(bridge&&sim?.bridge===bridge);
 const detour=sim?.bridge==='market'&&(a==='Station Road'||b==='Station Road');
 const stroke=closed?'#f1a775':detour?'#c7ef88':'#a4a6ae';
 return '<path d="'+d+'" stroke="#111318" stroke-width="9"/><path d="'+d+'" stroke="'+stroke+'" stroke-width="'+(detour?4:3.5)+'"'+(closed?' stroke-dasharray="7 6"':'')+'/>';
 }).join('');
 const nodes=Object.entries(points).map(([n,[x,y]])=>{
 const clinic=ward.clinics.includes(n),lost=sim?.affected.includes(n);
 const marker=clinic?'<rect x="-8" y="-8" width="16" height="16" rx="4" fill="#b7ebc9"/><path d="M-4 0h8M0-4v8" stroke="#21362c" stroke-width="2"/>':'<circle r="5" fill="'+(lost?'#f4a17d':'#9a9ba6')+'" stroke="#292b33" stroke-width="2"/>';
 return '<g transform="translate('+x+' '+y+')">'+marker+'<text y="'+(clinic?-14:20)+'" class="placename">'+n+'</text></g>';
 }).join('');
 const badges=Object.entries({school:[372,139],market:[372,211]}).map(([k,[x,y]])=>'<g role="button" tabindex="0" aria-label="Simulate '+label(k)+'" data-map="'+k+'" transform="translate('+x+' '+y+')"><rect x="-54" y="-13" width="108" height="26" rx="6" fill="'+(sim?.bridge===k?'#694231':'#24262f')+'" stroke="#666873"/><text text-anchor="middle" y="4" font-size="12" fill="'+(sim?.bridge===k?'white':'#e3e4e8')+'" font-weight="650">'+label(k)+'</text></g>').join('');
 return '<svg viewBox="'+area+'" role="group" aria-label="Fictional Ward 07 vehicle network"><defs><pattern id="blocks" width="76" height="61" patternUnits="userSpaceOnUse" patternTransform="rotate(-15)"><rect width="76" height="61" fill="#202128"/><path d="M0 0h76M0 0v61M0 39h76" stroke="#33343e" stroke-width="5"/><path d="M11 9h20v12H11zM39 7h24v22H39zM9 46h35v7H9z" fill="#292a33" stroke="#30313c" stroke-width=".8"/></pattern></defs><style>.placename{font:600 12px Arial,sans-serif;text-anchor:middle;fill:#ededf0;paint-order:stroke;stroke:#202127;stroke-width:4px;stroke-linejoin:round}</style><rect width="726" height="358" fill="url(#blocks)"/><path d="M304-20Q405 61 362 151T370 281Q394 322 344 380" fill="none" stroke="#30394f" stroke-width="73"/><path d="M304-20Q405 61 362 151T370 281Q394 322 344 380" fill="none" stroke="#273247" stroke-width="60"/><text x="340" y="54" font-size="10" letter-spacing="2" fill="#a3b5d5" transform="rotate(46 340 54)">CANAL</text>'+roads+nodes+badges+'<g transform="translate(680 35)"><path d="M0-12l-5 16 5-3 5 3z" fill="#c0c3ce"/><text y="16" text-anchor="middle" fill="#c0c3ce" font-size="9">N</text></g></svg>';
}

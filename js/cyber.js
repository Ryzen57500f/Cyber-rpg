// Киберпанк-значки для меню, боя и карты. Подключается после game.js.
(()=>{
const C='35e6ff',M='ff2e88',A='ffb02e',G='5dffa0';
const P={
sword:['M20 2l2 2-11 11-2-2zM6 12l6 6-2 1-2-1-4 4-2-2 4-4-1-2z',C],
shield:['M12 2l9 4v6c0 5-4 8-9 10-5-2-9-5-9-10V6zM12 6l4 6-4 6-4-6z',C],
potion:['M14 2l8 8-2 2-1-1-9 9H6l-3 3-2-2 3-3v-4l9-9-1-1zM9 12l3 3',G],
heart:['M12 21L3 12V7l4-3 5 3 5-3 4 3v5zM5 12h4l2-3 2 6 2-3h4',M],
star:['M12 2l3 7h7l-6 5 3 8-7-5-7 5 3-8-6-5h7z',A],
coin:['M7 7h10v10H7zM10 2v5M14 2v5M10 17v5M14 17v5M2 10h5M2 14h5M17 10h5M17 14h5',A],
tower:['M5 2h14v20H5zM5 8h14M5 14h14M8 5h2M8 11h2M8 18h2',C],
map:['M3 5l6-2 6 3 6-2v15l-6 2-6-3-6 2zM9 3v15M15 6v15',C],
hero:['M5 11a7 8 0 0114 0v7l-4 4H9l-4-4zM6 11h12l-2 4H8z',C],
bag:['M6 8h12l2 13H4zM9 8V4h6v4M9 14h6',A],
tent:['M3 21v-9l9-8 9 8v9zM9 21v-6h6v6',G],
scroll:['M4 3h16v18H4zM8 8h8M8 12h8M8 16h4',C],
book:['M4 3h14l2 2v16H4zM8 3v18M12 8h4',M],
flame:['M13 2l-1 7 6-3c4 8 1 16-6 16S3 14 9 8l1 4z',A],
boot:['M7 2h8v11l6 4v5H5V12zM5 18h16',C],
orb:['M12 2l9 5v10l-9 5-9-5V7zM12 8v8M8 10l8 4M16 10l-8 4',M],
drone:['M9 9h6l2 4-3 3h-4l-3-3zM7 9L3 6M17 9l4-3M1 6h6M17 6h6M11 12h2',M],
virus:['M12 6a6 6 0 100 12 6 6 0 000-12zM12 1v5M12 18v5M1 12h5M18 12h5M4 4l4 4M16 16l4 4M20 4l-4 4M8 16l-4 4',G],
cyborg:['M6 3h12v12l-3 6H9l-3-6zM8 9h4v3H8zM14 10h3M10 17h4',M],
wrench:['M21 6l-4 4-3-3 4-4a6 6 0 00-7 8l-8 8 2 2 8-8a6 6 0 008-7z',A],
target:['M12 4a8 8 0 100 16 8 8 0 000-16zM12 1v7M12 16v7M1 12h7M16 12h7',M],
wolf:['M3 3l6 4h6l6-4-1 10-8 9-8-9zM7 11l3 2M17 11l-3 2M10 18h4',M],
skull:['M12 2c12 0 10 13 5 15v5H7v-5C2 15 0 2 12 2zM7 9h4v3H7zM13 9h4v3h-4zM10 22v-3M14 22v-3',G],
boss:['M2 3l6 5 4-6 4 6 6-5-2 13-8 6-8-6zM7 12l4 2M17 12l-4 2M9 17h6',M],
bot:['M5 8h14v12H5zM12 8V3M10 3h4M8 12h2M14 12h2M9 17h6',M],
city:['M2 22V9h6v13M8 22V2h8v20M16 22V12h6v10M11 6h2M11 10h2M11 14h2M1 22h22',C],
gear:['M10 2h4l1 3 3-1 2 3-2 3 3 2-1 4-3 1v4l-4 1-2-3-3 2-3-3 1-3-4-1V9l4-1-1-4 4-1zM12 9a3 3 0 100 6 3 3 0 000-6z',A],
factory:['M2 22V9l6 4V9l6 4V3h6l2 19zM6 18h2M12 18h2',A],
bolt:['M14 1L4 14h7l-2 9 11-14h-7z',A],
lock:['M5 10h14v12H5zM8 10V7a4 4 0 018 0v3M12 14v4',M],
flag:['M5 22V2l15 4-6 4 6 4H5',G]};
const IMG={};
for(const k in P){
 const u='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="#0d1a26" stroke="#${P[k][1]}" stroke-width="1.6" stroke-linejoin="round"><path d="${P[k][0]}"/></svg>`);
 document.documentElement.style.setProperty('--i-'+k,`url("${u}")`);
 IMG[k]=new Image();IMG[k].src=u;
}
const FACE={'🤖':'drone','🛩️':'drone','🦠':'virus','🦾':'cyborg','👮':'cyborg','🔧':'wrench','🛡️':'shield','🎯':'target','🐺':'wolf','🧟':'skull','👹':'boss','😈':'boss'};
const ZONE={slums:'city',old_city:'city',downtown:'city',scrap_yard:'gear',factory:'factory',sewers:'virus',power_plant:'bolt',outpost:'flag',data_hub:'orb',research_lab:'potion',black_zone:'skull',core_access:'lock',server_omega:'boss'};
window.zoneEmoji=id=>{const p=MAP_POS[id];mapCtx.drawImage(IMG[ZONE[id]||(id.startsWith('server')?'tower':'gear')],p.x-10,p.y-10,20,20);return''};
const battle=window.renderBattle;
window.renderBattle=function(...a){
 const r=battle.apply(this,a),e=STATE.enemy;
 if(e){document.getElementById('battleEnemyName').textContent=e.name;
  document.getElementById('battleEnemyName').parentElement.style.setProperty('--face',`var(--i-${FACE[e.icon]||'bot'})`)}
 return r};
const go=window.goToLocation;
window.goToLocation=function(...a){
 const r=go.apply(this,a);
 document.querySelectorAll('#locEnemies .name').forEach(n=>{
  const k=Object.keys(FACE).find(k=>n.textContent.includes(k));if(!k)return;
  const i=document.createElement('i');i.className='ic';i.style.backgroundImage=`var(--i-${FACE[k]})`;
  n.textContent=n.textContent.replace(k,'').trim();n.prepend(i)});
 return r};
})();

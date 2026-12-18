// @ts-check
/** @param {string} id */
export const el=id=>/** @type {any} */(document.getElementById(id));
/** @param {string} tag @param {string} [text] @param {string} [cls] @returns {any} */
export function node(tag,text='',cls=''){
  const n=document.createElement(tag);
  n.className=cls;
  n.textContent=text;
  return n;
}
export const kinds={booking_list:'Booking list',refund_options:'Refund options',refund_summary:'Quote',message_box:'Message box',note:'Information'};
const paths={
  booking_list:'M5 5h14v14H5z M8 9h8 M8 12h8 M8 15h4',
  refund_options:'M5 10a8 8 0 1 1 2 8 M5 5v5h5 M15 9h-4v3h4v3h-4 M13 7v2 M13 15v2',
  refund_summary:'M4 12a8 8 0 1 0 16 0a8 8 0 1 0-16 0 M8 12l3 3 5-6',
  message_box:'M4 16V11a8 8 0 0 1 16 0v6a4 4 0 0 1-4 4h-4 M4 11h4v6H4z M16 11h4v6h-4z',
  note:'M6 3h8l4 4v14H6z M9 11h6 M9 15h4'
};
/** @param {string} tag @param {Record<string,any>} attrs */
function svg(tag,attrs){
  const n=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [k,v] of Object.entries(attrs)) n.setAttribute(k,String(v));
  return n;
}
const width=238, view=el('viewport'), plane=el('plane'), wires=el('wires'), cards=el('cards');
/** @param {any} api */
export function graph(api){
  let x=0,y=0,z=1;
  /** @type {any} */
  let drag;
  const tiles=new Map();
  function transform(){
    plane.style.transform=`translate(${x}px,${y}px) scale(${z})`;
    el('zoom').textContent=Math.round(z*100)+'%';
  }
  function fit(){
    const all=[...tiles.values()];
    if(!all.length || !view.clientWidth || !view.clientHeight) return;
    const left=Math.min(...all.map(t=>t.offsetLeft))-77,top=Math.min(...all.map(t=>t.offsetTop))-21;
    const w=Math.max(...all.map(t=>t.offsetLeft+width))+77-left;
    const h=Math.max(...all.map(t=>t.offsetTop+t.offsetHeight))+21-top;
    z=Math.min(1.15,view.clientWidth/w,view.clientHeight/h);
    x=(view.clientWidth-w*z)/2-left*z;
    y=(view.clientHeight-h*z)/2-top*z;
    transform();
  }
  function zoom(factor,cx=view.clientWidth/2,cy=view.clientHeight/2){
    const next=Math.min(2,Math.max(.16,z*factor));
    x=cx-(cx-x)*next/z;
    y=cy-(cy-y)*next/z;
    z=next;
    transform();
  }
  el('plus').onclick=()=>zoom(1.2);
  el('minus').onclick=()=>zoom(.83);
  el('fit').onclick=fit;
  view.onwheel=e=>{
    e.preventDefault();
    const r=view.getBoundingClientRect();
    zoom(e.deltaY<0?1.1:.91,e.clientX-r.left,e.clientY-r.top);
  };
  new ResizeObserver(()=>{draw();fit();}).observe(view);

  function lines(){
    const {draft,selection,live}=api.read();
    wires.replaceChildren();
    for(const [id,color] of [['normal','#8490a5'],['chosen','#ffda39'],['visited','#6de2b4']]){
      const m=svg('marker',{id,markerWidth:7,markerHeight:7,refX:6,refY:3,orient:'auto',viewBox:'0 0 7 6'});
      m.append(svg('path',{d:'M0 0L7 3L0 6Z',fill:color}));
      wires.append(m);
    }
    for(const s of draft.scenes){
      const source=tiles.get(s.id);
      s.actions.forEach((a,i)=>{
        const dest=tiles.get(a.to);
        if(!dest) return;
        const dx=dest.offsetLeft-source.offsetLeft;
        const vertical=Math.abs(dx)<width+50;
        const sign=vertical?(source.offsetLeft<160?-1:1):Math.sign(dx);
        const port=source.querySelectorAll('.port')[i];
        port.classList.toggle('left',sign<0);
        const button=port.parentElement;
        const x1=source.offsetLeft+(sign>0?width:0),y1=source.offsetTop+button.offsetTop+button.offsetHeight/2;
        const x2=dest.offsetLeft+((vertical?sign>0:sign<0)?width:0);
        const y2=dest.offsetTop+dest.firstChild.offsetHeight/2+(vertical?Math.min(i,2)*5:0);
        let d;
        if(vertical){
          const outer=(sign>0?Math.max(x1,x2):Math.min(x1,x2))+sign*(47+24*i);
          d=`M${x1} ${y1} C${outer} ${y1} ${outer} ${y2} ${x2} ${y2}`;
        }else{
          const mid=(x1+x2)/2;
          d=`M${x1} ${y1} C${mid} ${y1} ${mid} ${y2} ${x2} ${y2}`;
        }
        const chosen=live?live.step?.from===s.id && live.step?.action?.name===a.name && live.step?.result?.ok:selection.id===s.id && selection.index===i;
        const type=chosen?(live?'visited':'chosen'):'normal';
        const hit=svg('path',{d,class:'hit'});
        hit.addEventListener('click',()=>{if(!live)api.select(s.id,i);});
        wires.append(hit,svg('path',{d,class:'wire '+type,'marker-end':`url(#${type})`}));
      });
    }
  }
  function draw(){
    const {draft,selection,live}=api.read();
    tiles.clear();
    cards.replaceChildren();
    for(const s of draft.scenes){
      const active=live?.screen.scene===s.id;
      const tile=node('article','','tile'+(active?' active':!live && selection.id===s.id?' selected':''));
      tile.dataset.id=s.id;
      tile.style.left=s.x+'px';
      const compact=live && view.clientWidth<=760 && view.clientHeight<430;
      const spacing=Math.max(.49,...draft.scenes.map(t=>(52+28*t.actions.length)/(135+50*t.actions.length)));
      tile.style.top=s.y*(compact?spacing:1)+'px';
      const head=node('div','','tileHead');
      const badge=node('span','','glyph '+s.shows);
      const icon=svg('svg',{width:23,height:23,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.6,'stroke-linejoin':'round','stroke-linecap':'round'});
      icon.append(svg('path',{d:paths[s.shows]}));
      badge.append(icon);
      const title=node('div','','title');
      title.append(node('b',s.title || 'Untitled'),node('div',kinds[s.shows],'subtitle'));
      head.append(badge,title);
      if(active || draft.start===s.id) head.append(node('span',active?'● Here':'Start','start'));
      if(!live){
        head.role='button';head.tabIndex=0;
        head.setAttribute('aria-label','Edit '+s.title);
        head.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();api.select(s.id);}};
        head.onclick=()=>{if(!drag?.moved)api.select(s.id);};
      }
      tile.append(head);
      s.actions.forEach((a,i)=>{
        const offered=active && live.screen.actions.includes(a.name);
        const cls=live?(offered?' on':' off'):selection.id===s.id && selection.index===i?' chosen':'';
        const button=node(live?'div':'button','','tool'+cls);
        const info=node('div');
        info.append(node('span',a.label),node('code',a.name));
        const dot=node('i','','port');
        dot.dataset.index=i;
        dot.setAttribute('aria-hidden','true');
        if(!live)dot.title='Drag to change destination';
        button.append(info,dot);
        button.title=a.name+' → '+draft.scenes.find(t=>t.id===a.to)?.title;
        if(!live)button.onclick=()=>api.select(s.id,i);
        tile.append(button);
      });
      if(!live){
        const add=node('button','＋ Add button','tileNew');
        add.onclick=()=>api.add(s.id);
        tile.append(add);
      }
      cards.append(tile);
      tiles.set(s.id,tile);
    }
    lines();
  }
  view.onpointerdown=e=>{
    if(e.button!==0) return;
    drag=null;
    const tile=e.target.closest('.tile');
    const port=e.target.closest('.port');
    const {draft,live}=api.read();
    if(!live && tile && !port && !e.target.closest('.tileHead'))return;
    if(e.target.closest('.hit'))return;
    const screen=tile && !live?draft.scenes.find(s=>s.id===tile.dataset.id):null;
    drag={screen,port:!live && port,px:e.clientX,py:e.clientY,x:screen?screen.x:x,y:screen?screen.y:y,tile};
  };
  view.onpointermove=e=>{
    if(!drag || !e.buttons) return;
    const dx=e.clientX-drag.px,dy=e.clientY-drag.py;
    if(!drag.moved && Math.hypot(dx,dy)<4)return;
    if(!drag.moved)view.setPointerCapture(e.pointerId);
    drag.moved=true;
    if(drag.port){
      const r=plane.getBoundingClientRect();
      const point=drag.port.getBoundingClientRect();
      wires.querySelector('.preview')?.remove();
      wires.append(svg('path',{class:'wire chosen preview',d:`M${(point.x+point.width/2-r.x)/z} ${(point.y+point.height/2-r.y)/z} L${(e.clientX-r.x)/z} ${(e.clientY-r.y)/z}`}));
      const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('.tile');
      for(const t of tiles.values())t.classList.toggle('target',target===t);
    }else if(drag.screen){
      drag.tile.style.left=drag.x+dx/z+'px';
      drag.tile.style.top=drag.y+dy/z+'px';
      lines();
    }else{x=drag.x+dx;y=drag.y+dy;transform();}
  };
  view.onpointerup=e=>{
    if(!drag?.moved)return;
    const {screen,port,tile}=drag;
    if(port){
      const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('.tile');
      if(target)api.rewire(screen.id,Number(port.dataset.index),target.getAttribute('data-id'));
      else draw();
    }else if(screen)api.move(screen.id,tile.offsetLeft,tile.offsetTop);
    drag=null;
  };
  view.onpointercancel=()=>{drag=null;draw();};
  return {draw,fit};
}

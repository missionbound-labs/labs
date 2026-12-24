// @ts-check
import {say} from './lang.mjs';
import {position,duration,lanes,rng} from './world.mjs';
/** @typedef {import('./engine.mjs').Sector} Sector */
/** @typedef {import('./world.mjs').Flight} Flight */
/** @typedef {import('./world.mjs').Storm} Storm */
/** @typedef {CanvasRenderingContext2D} Context */
const pi=Math.PI, tau=2*pi;
export const colors=['#61c1ff','#c09aff','#47e1bc','#ffbf68','#ff95b5','#c4ec82'];
const red='#ff676e';
const jet=new Path2D('M14 0 Q13 -2 8 -2.1 L3 -2.4 -4 -12 -7 -12 -4 -2 -10 -1.4 -13 -5 -15 -5 -14 0 -15 5 -13 5 -10 1.4 -4 2 -7 12 -4 12 3 2.4 8 2.1 Q13 2 14 0Z');
/** @param {Context} ctx @param {string} color */
function line(ctx,color,x=0,y=0,u=0,v=0,width=1){
  ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
}
/** @param {Context} ctx */
function circle(ctx,x=0,y=0,r=1,color='',border='',w=1){
  ctx.beginPath();ctx.arc(x,y,r,0,tau);
  if(color){ctx.fillStyle=color;ctx.fill()}
  if(border){ctx.strokeStyle=border;ctx.lineWidth=w;ctx.stroke()}
}
/** @param {Context} c */
function terrain(c){
  const random=rng(402);
  c.fillStyle='#071723';c.fillRect(0,0,660,300);
  // Fictitious coastline, ridges and sparse town lights.
  for(const [a,b,angle] of [[69,21,-.4],[147,249,.15],[579,277,-.8],[485,-4,.4]]){
    c.save();c.translate(a,b);c.rotate(angle);
    for(let k=0;k<10;k++){
      c.beginPath();
      for(let j=0;j<180;j++){
        const t=j*tau/180, r=(132-12*k)*(1+.15*Math.cos(4*t)+.1*Math.sin(7*t)+.05*Math.cos(19*t)+.013*Math.sin(t*62));
        c.lineTo(r*1.45*Math.cos(t),r*.79*Math.sin(t));
      }
      c.closePath();c.lineWidth=.8;c.strokeStyle=k?'#2750526b':'#346366b5';c.stroke();
      c.fillStyle=k?'#2854521f':'#102b35';c.fill();
    }
    for(let i=0;i<240;i++){
      const x=(random()+random()+random()-1.5)*100,y=(random()+random()-1)*53;
      c.fillStyle=i%4?'#fed69046':'#fffaca8a';c.fillRect(x,y,1.6,1.3);
    }
    c.restore();
  }
  for(let x=10;x<660;x+=40)line(c,'#6aa5bc16',x,0,x,300);
  for(let y=30;y<300;y+=40)line(c,'#6aa5bc16',0,y,660,y);
  for(let r=50;r<351;r+=50)circle(c,330,150,r,'','#66b5ce29');
  for(let i=0;i<72;i++){
    const t=i*tau/72,r=i%3?145:140;
    line(c,'#74aab955',330+Math.cos(t)*r,150+Math.sin(t)*r,330+Math.cos(t)*149,150+Math.sin(t)*149);
  }
  c.setLineDash([4,6]);
  for(const y of lanes){
    line(c,'#749eac44',0,y,660,300-y);
    line(c,'#749eac33',0,y,660,y);
  }
  c.setLineDash([]);
  for(const y of lanes)for(const x of [8,330,652]){
    c.save();c.translate(x,y);c.rotate(pi/4);c.strokeStyle='#82c6d38a';c.strokeRect(-3,-3,6,6);c.restore();
  }
}
/** @param {Context} c @param {Storm} storm */
function cell(c,storm,t=0){
  if(t<storm.from-18||t>storm.to)return;
  const {x,y,r}=storm,active=t>=storm.from;
  c.save();c.translate(x,y);c.setLineDash([4,4]);
  circle(c,0,0,r,active?'#faad3824':'#e6bc4611',active?'#ffb752':'#e3b561aa',1.5);c.setLineDash([]);
  if(active){
    for(let k=0;k<4;k++){
      c.beginPath();
      for(let i=0;i<72;i++){
        const a=i*tau/72,rr=r*(.83-k*.17)*(1+.09*Math.sin(a*6+t*.24)+.065*Math.cos(a*11-t*.17));
        c.lineTo(rr*Math.cos(a),rr*Math.sin(a));
      }
      c.fillStyle=['#c0902f55','#f2aa3766','#f0783377','#ef573f88'][k];c.fill();
    }
  }
  c.fillStyle='#ffdb83';c.font='bold 14px monospace';c.textAlign='center';
  c.fillText(active?'ϟ':'ϟ '+Math.ceil(storm.from-t)+say('s','с'),0,5);c.restore();
}
/** @param {Context} c @param {Flight} f */
function path(c,f,color='',w=1){
  c.beginPath();c.moveTo(f.east?0:660,lanes[f.entry]);c.lineTo(330,lanes[f.lane]);c.lineTo(f.east?660:0,lanes[f.exit]);
  c.strokeStyle=color;c.lineWidth=w;c.stroke();
}
const bg=document.createElement('canvas');bg.width=1320;bg.height=600;
const background=/** @type {Context} */ (bg.getContext('2d'));
background.scale(2,2);terrain(background);
/** @param {HTMLCanvasElement} canvas @param {Pick<Sector,'mode'|'events'|'flights'|'pending'|'incidents'>} s @param {Storm[]} storms */
export function draw(canvas,s,storms,t=0){
  const c=/** @type {Context} */ (canvas.getContext('2d'));
  if(canvas.width!==1320){canvas.width=1320;canvas.height=600}
  c.setTransform(2,0,0,2,0,0);
  c.drawImage(bg,0,0,660,300);
  // Keep labels and aircraft legible even when a wide window flattens the map.
  const px=660/Math.max(1,canvas.clientWidth),py=300/Math.max(1,canvas.clientHeight);
  const scale=Math.min(1.6,Math.max(.83,px*.8)),stretch=py/px;
  const accent=colors[s.mode];
  c.save();c.translate(330,150);c.rotate(t*.43);
  const sweep=c.createLinearGradient(0,-120,0,0);
  sweep.addColorStop(0,'#39838e00');sweep.addColorStop(1,'#68eaed15');
  c.fillStyle=sweep;c.beginPath();c.moveTo(0,0);c.arc(0,0,380,-.42,0);c.closePath();c.fill();
  line(c,'#7cf4ed38',0,0,380,0);c.restore();
  for(const st of storms)cell(c,st,t);
  const flights=s.flights.filter(f=>f.start<=t&&f.start+duration>t);
  const recent=s.events.at(-1);
  if(recent?.kind==='block'&&(s.pending||t-recent.t<3)&&recent.path){
    c.setLineDash([7,5]);path(c,recent.path,'#ff9962d9',2);c.setLineDash([]);
    const y=lanes[recent.path.lane];
    line(c,red,322,y-8,338,y+8,3);line(c,red,322,y+8,338,y-8,3);
  }
  const danger=new Set();
  for(const hit of s.incidents){
    const age=t-hit.time;
    if(age<0||age>4)continue;
    danger.add(hit.id);danger.add(hit.other);
    circle(c,hit.x,hit.y,22+10*(age%1),'#ff55551f',red,2);
    circle(c,hit.x,hit.y,39,'','#ff677270',1.4);
  }
  const visible=flights.map(f=>({f,...position(f,t)}));
  for(const {f,x,y} of visible){
    path(c,f,accent+'53',1.3);
    const prev=position(f,Math.max(f.start,t-3.6));
    line(c,accent+'85',prev.x,prev.y,x,y,2);
    for(let j=1;j<5;j++){
      if(t-f.start<j)break;
      const p=position(f,t-j);circle(c,p.x,p.y,2.7-j*.28,accent);
    }
  }
  /** @type {number[][]} */
  const labels=[];
  for(const {f,x,y} of visible){
    const color=danger.has(f.id)?red:accent;
    const dx=f.east?1:-1;
    const dir=position(f,t+.01);
    const size=15*scale,w=size*3.08,h=size*1.37*stretch;
    let best=Infinity,bx=0,by=0;
    for(const sy of [-1,1,-2,2])for(const sx of [dx,-dx]){
      const u=Math.max(2,Math.min(658-w,x+(sx>0?14:-14-w))),v=Math.max(2,Math.min(298-h,y+sy*25*scale*stretch-h/2));
      let penalty=Math.abs(sy);
      for(const [a,b] of labels)if(Math.abs(a-u)<w+3&&Math.abs(b-v)<h+3)penalty+=10;
      for(const p of visible)if(p.x>=u-15&&p.x<=u+w+15&&p.y>=v-14&&p.y<=v+h+14)penalty+=9;
      if(penalty<best){best=penalty;bx=u;by=v}
    }
    labels.push([bx,by]);line(c,color+'88',x,y,bx+w/2,by+h/2);
    c.fillStyle='#04101ded';c.beginPath();c.roundRect(bx,by,w,h,4);c.fill();
    c.save();c.scale(1,stretch);
    c.font='bold '+size+'px monospace';c.fillStyle=color;c.textAlign='center';c.fillText(f.id,bx+w/2,(by+h*.76)/stretch);
    c.restore();
    c.save();c.translate(x,y);c.scale(1,stretch);c.rotate(Math.atan2((dir.y-y)/stretch,dir.x-x));
    c.scale(scale,scale);c.fillStyle=color;c.strokeStyle='#04121c';c.lineWidth=2.5;c.stroke(jet);c.fill(jet);c.restore();
  }
}

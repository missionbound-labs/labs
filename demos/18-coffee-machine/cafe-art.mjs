// @ts-check
import {say} from './lang.mjs';
// Original little storefronts, drawn in the same 600 x 360 coordinate space.
/** @typedef {import('./cafe.mjs').Shop} Shop */
import {positions,recipes} from './cafe.mjs';
const ink='#372632',cream='#fff1ca',caramel='#d48746';
const skin=['#f6b784','#a5633c','#e79c65','#874532','#ffca96'];
const coats=['#c15039','#e2a532','#397d89','#9077c5','#528653','#d86585','#4265a4'];
const hair=['#4b2a25','#f2b44c','#382638','#a54d2c','#352e33','#ebe0d1'];
const clamp=(v=0)=>Math.max(0,Math.min(1,v));
const ease=(v=0)=>clamp(v)**2*(3-2*clamp(v));
/** @param {HTMLCanvasElement} canvas @param {boolean} purple */
export function storefront(canvas,purple){
  const accent=purple?'#804478':'#116452',dark=purple?'#502e59':'#123e3b',light=purple?'#cb85ab':'#6eb498';
  const ratio=2;
  canvas.width=600*ratio;canvas.height=360*ratio;
  const ctx=/** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  ctx.scale(ratio,ratio);
  /** @param {number} x @param {number} y @param {number} w @param {number} h @param {string|CanvasGradient} color */
  function box(x,y,w,h,color,r=0,border=''){
    ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();
    if(border){ctx.lineWidth=1.7;ctx.strokeStyle=border;ctx.stroke()}
  }
  function oval(x=0,y=0,w=1,h=1,c=ink,a=0){
    ctx.beginPath();ctx.ellipse(x,y,w,h,a,0,Math.PI*2);ctx.fillStyle=c;ctx.fill();
  }
  function line(x=0,y=0,u=0,v=0,c=ink,w=2){
    ctx.strokeStyle=c;ctx.lineWidth=w;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke();
  }
  function text(s='',x=0,y=0,size=14,c=cream,weight=700){
    ctx.fillStyle=c;ctx.textAlign='center';ctx.font=weight+' '+size+'px system-ui';ctx.fillText(s,x,y);
  }
  function plant(x=0,y=0,k=1){
    ctx.save();ctx.translate(x,y);ctx.scale(k,k);
    for(let i=-2;i<=2;i++){
      const h=23-Math.abs(i)*4;line(0,0,i*7,-h,'#35523d',2);
      oval(i*7,-h,5,11,i%2?'#81a65f':'#47774c',i*.48);
    }
    box(-10,-7,20,18,'#b25a3c',4,ink);box(-12,-9,24,6,'#ee965d',2,ink);ctx.restore();
  }
  function cup(x=0,y=0,k=1,c=cream){
    ctx.save();ctx.translate(x,y);ctx.scale(k,k);
    oval(8,0,6,6,ink);oval(8,0,4,4,c);oval(8,0,2,2,ink);
    box(-9,-6,18,14,c,5,ink);oval(0,-5,8,2.8,ink);oval(0,-5,5,1.8,caramel);
    ctx.restore();
  }
  function pastry(x=0,y=0,k=1){
    ctx.save();ctx.translate(x,y);ctx.scale(k,k);
    for(let i=-2;i<=2;i++){
      const n=Math.abs(i),h=9-n*1.5;
      oval(i*5,n*n*1.4,5,h,'#803b24',-i*.46);
      oval(i*5,n*n*1.4,4,h-1,'#e68b2f',-i*.46);
      oval(i*5,n*n*1.4-3,2.3,2,'#ffda77');
    }
    ctx.restore();
  }
  function backdrop(){
    box(0,0,600,360,'#efba83');
    for(let j=0;j<12;j++)for(let i=0;i<26;i++)
      box(i*25-12*(j%2),11+j*12,24,11,(i*7+j)%4?'#f5d598':'#efcb91',1);
    // Sunlit arched windows and a miniature city.
    for(const x of [190,399]){
      ctx.save();ctx.beginPath();ctx.roundRect(x-54,22,108,130,[52,52,0,0]);ctx.clip();
      const sky=ctx.createLinearGradient(0,30,0,120);
      sky.addColorStop(0,'#91c9d1');sky.addColorStop(1,'#ffedbd');box(x-54,22,108,130,sky);
      oval(x+20,59,14,14,'#fff6bd');
      for(let i=-3;i<4;i++){
        const h=43+Math.cos(i*2)*13;
        box(x+18*i,133-h,18,60,i%2?'#a4baba':'#cea88c');
        for(let w=0;w<2;w++)for(let j=0;j<3;j++)box(x+18*i+4+w*7,137-h+j*9,3,5,'#fff1bc');
        oval(x+16*i,128,20,22+(i%3)*5,i%2?'#768b50':'#7ca677');
      }
      line(x-41,120,x+15,34,'#ffffff55',10);line(x-22,121,x+27,46,'#ffffff55',4);
      box(x-2,18,4,120,'#734433');box(x-54,76,108,4,'#734433');ctx.restore();
      ctx.lineWidth=5;ctx.strokeStyle='#744232';ctx.beginPath();ctx.roundRect(x-54,22,108,130,[52,52,0,0]);ctx.stroke();
    }
    // Shelves.
    for(const x of [10,475]){
      for(const y of [68,108]){
        box(x,y+4,115,7,'#7a432f55');box(x,y,115,6,'#995139',2,ink);
        for(let i=0;i<5;i++){
          if(i===0&&y===68){plant(x+14,y-9,.75);continue}
          if(y===108){cup(x+12+i*21,y-7,.75,i%2?cream:light);continue}
          box(x+i*21+6,y-20,15,19,i%2?'#ae6040':'#89503a',3,ink);
          box(x+i*21+5,y-22,17,5,cream,2,ink);box(x+i*21+9,y-13,9,6,cream,1);
        }
      }
    }
    box(254,32,80,75,'#a35a31',5,ink);box(259,37,70,65,dark,2,ink);
    ctx.save();ctx.font='italic bold 19px Georgia';ctx.fillStyle=cream;ctx.textAlign='center';ctx.fillText('Crema',294,59);ctx.restore();
    for(let j=0;j<3;j++){line(268,69+j*10,295+j*4,69+j*10,cream,2);line(313,69+j*10,320,69+j*10,light,2)}
    for(const x of [125,461]){
      line(x,0,x,38,ink);oval(x,49,10,11,'#fff7b3');
      box(x-5,32,10,11,ink,3);oval(x,46,17,8,dark);
      box(x-18,46,36,5,caramel,2,ink);
      const glow=ctx.createRadialGradient(x,56,2,x,56,32);
      glow.addColorStop(0,'#fff3acaa');glow.addColorStop(1,'#fff3ac00');box(x-32,24,64,64,glow);
    }
    box(0,0,600,23,'#68353050');
    for(let i=0;i<20;i++){
      box(i*30,-10,30,32,i%2?dark:'#dda36d',10);
      box(i*30,-13,30,32,i%2?accent:cream,10);
    }
    box(0,146,600,36,'#9c5838');box(0,152,600,6,'#71391f');
    box(0,216,600,150,'#cf9364');
    for(let j=0;j<4;j++)for(let i=-1;i<13;i++)box(i*52+j%2*26,219+38*j,51,37,(i+j)%2?'#efc591':'#e6b788');
    box(0,225,600,19,'#713e3433');box(0,181,600,54,dark);
    for(let i=0;i<37;i++)box(i*17,185,15,41,accent,1);
    box(0,185,600,4,'#341f3033');box(0,228,600,4,caramel);
    box(0,165,600,19,'#b9693d',2,ink);box(0,165,600,11,'#f2b76c',2,ink);
    for(const x of [114,297,470])box(x-62,194,124,25,dark,6,'#edb774');
    plant(26,153,1.1);plant(574,154,1.35);
    for(let i=0;i<3;i++)pastry(207+i*12,162-i%2*7,.85);
    oval(220,170,29,4,'#905a3e');box(190,168,60,3,cream,1);
    box(191,132,57,35,'#fff7df33',13,'#fff7dacc');
  }
  function person(x=0,y=0,id=0,barista=false,motion=0,arm=0,sad=false){
    const face=skin[id%skin.length],color=barista?cream:coats[id%coats.length],mane=hair[id%hair.length];
    ctx.save();ctx.translate(x,y);
    if(!barista){
      oval(0,1,24,6,'#56271e33');
      for(const side of [-1,1]){
        line(side*7,-20,side*(7+motion*5),-5+motion*side*3,'#3c3a53',9);
        oval(side*(7+motion*5),-4+motion*side*3,7,4,ink);
      }
    }
    ctx.translate(0,-Math.abs(motion)*2);
    box(-16,-43,32,28,color,8,ink);
    if(!barista){
      if(id%2)box(-14,-29,28,5,cream);
      else {line(-10,-42,9,-18,'#623d30',4);box(3,-30,15,12,'#a16237',3,ink)}
    }else{
      for(const side of [-1,1])line(side*9,-42,side*8,-32,accent,4);
      box(-12,-35,24,23,accent,4,ink);oval(0,-28,3,3,'#ffcb7b');
    }
    for(const side of [-1,1]){
      line(side*14,-36,side*19,-23+side*arm,ink,10);
      line(side*14,-36,side*19,-23+side*arm,color,7);
      oval(side*19,-21+side*arm,4.5,5,face);
    }
    if(id%3===0)oval(0,-53,24,24,mane);
    for(const side of [-1,1])oval(side*21,-54,4.5,6,face);
    box(-21,-74,42,36,face,15,ink);
    oval(0,-72,22,9,mane);oval(-13,-67,13,6,mane,-.65);
    if(id%3===1)oval(15,-67,12,6,mane,.83);
    if(id%3===2)for(let i=-2;i<=2;i++)oval(i*8,-72+i*i,7,8,mane);
    if(barista||id%5===4){
      box(-21,-84,42,16,barista?accent:color,8,ink);
      box(-23,-73,47,6,barista?light:cream,3,ink);
    }
    for(const side of [-1,1]){
      oval(side*9,-55,2,3,ink);oval(side*14,-49,3.5,1.8,'#e6795577');
      if(id%4===1&&!barista)box(side*9-7,-61,14,12,'#fff7e329',5,ink);
    }
    if(id%4===1&&!barista)line(-2,-56,2,-56);
    ctx.beginPath();ctx.moveTo(-4,-46);ctx.quadraticCurveTo(0,sad?-51:-41,4,-46);ctx.strokeStyle=ink;ctx.lineWidth=1.6;ctx.stroke();
    ctx.restore();
  }
  function machines(/** @type {Shop} */ shop,time=0){
    const hot=shop.oven;
    box(65,123,98,49,'#673e35',7,ink);
    box(70,128,72,39,hot?'#db6428':'#382c31',5,ink);
    if(hot){oval(105,150,31,12,'#ffac40');pastry(106,149,1.35)}
    line(77,133,135,133,cream,3);
    for(const y of [136,154]){oval(152,y,6,6,ink);oval(152,y,4,4,cream)}
    box(260,119,77,53,accent,6,ink);box(267,134,63,33,dark,2,ink);
    for(let i=0;i<3;i++)cup(276+20*i,113,.74);
    box(257,121,83,15,light,4,ink);
    for(const x of [267,326])oval(x,128,3,3,'#faf0b4');
    oval(294,128,8,8,cream);line(294,128,298,124);
    box(290,136,13,8,'#ac9480',2,ink);line(298,140,318,140,ink,4);
    if(shop.coffee){line(296,144,296,158,'#dc8038',3);cup(296,160,.9)}
    else cup(296,160,.75);
    box(435,158,76,14,'#705240',3,ink);box(458,143,25,16,'#5b4234',1,ink);
    box(444,124,56,31,'#383141',4,ink);box(449,128,46,20,'#c2e2c8',2);
    text('₪ '+shop.money,472,143,13,dark);
    if(shop.job?.kind==='serve')cup(523,161,1);
    for(const kind of /** @type {const} */ (['coffee','oven','serve'])){
      const x=positions[kind],cycle=kind==='serve'?shop.job?.kind==='serve'?shop.job:null:shop[kind];
      const label=kind==='coffee'?say('Coffee','Кофе'):kind==='oven'?say('Oven','Печь'):say('Till','Касса');
      if(cycle){
        const p=clamp((time-cycle.start)/(cycle.finish-cycle.start));
        box(x-60,196,120*p,21,'#f7b95566',4);
        text(label+' #'+cycle.id+' · '+Math.max(0,Math.ceil(cycle.finish-time))+say('s','с'),x,212,15);
        if(kind!=='serve')for(let i=0;i<3;i++){
          const age=(time*.47+i/3)%1;
          oval(x+i*13-14+Math.sin(age*6)*3,115-23*age,3+age*2,5+age*3,'rgba(255,255,250,'+(.72-age*.7)+')');
        }
      }else text(label,x,212,16);
    }
  }
  const background=document.createElement('canvas');
  background.width=canvas.width;background.height=canvas.height;
  backdrop();background.getContext('2d')?.drawImage(canvas,0,0);
  /** @param {Shop} shop @param {number} fraction */
  return function draw(shop,fraction){
    ctx.drawImage(background,0,0,600,360);
    const time=shop.now+fraction,j=shop.job;
    const position=(u=0)=>u+(u>400?-54:62);
    const x=j?position(j.from)+(position(positions[j.kind])-position(j.from))*ease((time-j.start)/Math.max(.01,j.work-j.start)):position(shop.x);
    const active=!!j&&time>=j.work;
    person(x,171+Math.sin(time*2)*1.4,purple?3:2,true,active?0:Math.sin(time*9),active?8*Math.sin(time*6):0);
    machines(shop,time);
    const crowd=shop.guests.reduce((sum,g)=>sum+(g.end<0?ease((time-g.ticket.at)/1.2):1-ease((time-g.end)/1.7)),0);
    const spacing=Math.min(92,465/Math.max(crowd-1,1));
    for(const g of shop.guests){
      const t=g.ticket,end=g.end;
      if(end>=0&&time-end>1.6)continue;
      const waiting=end<0;
      let ahead=0;
      for(const other of shop.guests){
        if(other.ticket.id===t.id)break;
        ahead+=other.end<0?1:1-ease(((waiting?time:end)-other.end)/1.7);
      }
      const age=time-t.at;
      const exit=waiting?0:ease((time-end)/1.6);
      const impatient=waiting&&t.until-time<12;
      const pos=530-spacing*ahead;
      const px=pos-Math.min(55,pos-36)*(1-ease(age/2))+exit*45,py=342+exit*100;
      ctx.save();ctx.globalAlpha=(1-exit)*(.3+.7*ease(age/1.2));
      const scale=Math.min(1,spacing/75);
      ctx.translate(px,229);ctx.scale(scale,scale);ctx.translate(-px,-229);
      person(px,py,t.id,false,(age<2||exit||ahead%1)?Math.sin(time*8):.14*Math.sin(time*2+t.id),0,impatient||g.status==='lost');
      if(waiting){
        const chosen=j?.id===t.id;
        box(px-36,229,72,28,chosen?'#ffe5a1':'#fffaf0',9,chosen?'#a46115':ink);
        text('#'+t.id,px-18,247,14,ink);
        if(recipes[t.recipe].coffee)cup(px+(t.recipe===3?5:15),241,.62,accent);
        if(recipes[t.recipe].oven)pastry(px+(t.recipe===3?24:15),241,.61);
        box(px-29,252,58,3,'#e3d7c7',1);
        box(px-29,252,58*(t.until-time)/(t.until-t.at),3,impatient?'#db4326':'#259269',1);
      }else{
        box(px-36,226,72,27,g.status==='lost'?'#a5372e':'#126247',8);
        text(g.status==='lost'?say('Left','Ушёл'):'+'+recipes[t.recipe].price+' ₪',px,245,15);
      }
      ctx.restore();
    }
  };
}

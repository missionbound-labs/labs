// @ts-check
// Finite Web Audio voices, timed against the same pour as the renderer.
import {flow} from './machine.mjs';

/** @param {AudioContext} ctx */
export function createSound(ctx){
  const master=ctx.createGain();
  master.gain.value=.58;
  master.connect(ctx.destination);
  const buffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
  const samples=buffer.getChannelData(0);
  for(let i=0;i<samples.length;i++)samples[i]=2*Math.random()-1;
  const active=new Set();
  const random=(a,b)=>a+Math.random()*(b-a);

  // The short release avoids clicks even if the machine is reset mid-pour.
  function envelope(source,signal,at,length,level,attack,release){
    const amp=ctx.createGain();
    amp.gain.setValueAtTime(0,at);
    amp.gain.linearRampToValueAtTime(level,at+attack);
    amp.gain.setValueAtTime(level,at+length-release);
    amp.gain.exponentialRampToValueAtTime(.00001,at+length);
    signal.connect(amp).connect(master);
    active.add(source);
    source.onended=()=>{active.delete(source);amp.disconnect()};
    source.start(at);
    source.stop(at+length+.005);
    return amp;
  }
  function tone(at,length,level,hz,end=hz,attack=.002,release=length-attack){
    const osc=ctx.createOscillator();
    osc.frequency.setValueAtTime(hz,at);
    osc.frequency.exponentialRampToValueAtTime(end,at+length);
    return envelope(osc,osc,at,length,level,attack,release);
  }
  function noise(at,length,level,hz,end=hz,q=1,attack=.002,release=length-attack){
    const source=ctx.createBufferSource();
    source.buffer=buffer;source.loop=true;source.playbackRate.value=random(.88,1.12);
    const filter=ctx.createBiquadFilter();
    filter.type='bandpass';filter.Q.value=q;
    filter.frequency.setValueAtTime(hz,at);
    filter.frequency.exponentialRampToValueAtTime(end,at+length);
    source.connect(filter);
    return envelope(source,filter,at,length,level,attack,release);
  }
  function click(at,pitch=1){
    noise(at,.047,.56,2900*pitch,800);
    tone(at,.055,.19,580*pitch,215*pitch);
    noise(at+.063,.035,.29,1800*pitch,1100);
  }
  function water(at,length){
    // A rising cavity resonance under the splashes as the cup fills.
    noise(at,length,.145,740,1480,.82,.105,.22);
    noise(at,length,.062,5100,3900,.68,.18,.23);
    for(let t=.03;t<length-.09;t+=random(.021,.073)){
      const f=random(350,965)*(1+.32*t/length);
      tone(at+t,.084,random(.032,.078),f,1.57*f);
      noise(at+t,.063,random(.085,.24),f*2.3,f*3.6,1.4);
    }
    tone(at+length+.075,.092,.07,694,1210);
    tone(at+length+.23,.088,.045,840,1440);
  }
  function pump(at,length){
    // Mains-frequency vibration, with a little case rattle.
    for(const [hz,level] of [[50,.055],[100,.115],[150,.057],[200,.026],[350,.017]]){
      const amp=tone(at,length,level,hz*1.014,hz,.065,.13);
      const wobble=ctx.createOscillator(),depth=ctx.createGain();
      wobble.frequency.value=8.7;depth.gain.value=level*.12;
      wobble.connect(depth).connect(amp.gain);
      active.add(wobble);wobble.onended=()=>active.delete(wobble);
      wobble.start(at+.07);wobble.stop(at+length-.13);
    }
    noise(at,length,.084,360,435,2,.05,.12);
  }
  /** @param {string} id @param {number} [durationMs] */
  function play(id,durationMs=0){
    const at=ctx.currentTime+.008,seconds=durationMs/1000;
    if(id==='power_off')reset();
    if(id.startsWith('size_')||id.startsWith('strength_')){
      const p=id.startsWith('size_')?1.22:.9;
      noise(at,.033,.43,3600*p,1150*p);
      tone(at,.032,.12,940*p,690*p);
    }else if(id==='power_on'){
      click(at);
      noise(at+.1,seconds-.1,.16,470,2470,1,.47,.37);
      tone(at+.1,seconds-.1,.045,100,102,.22,.3);
      click(at+seconds-.075,1.4);
    }else if(id==='power_off'){
      click(at,.74);
    }else if(id==='brew'){
      click(at);
      pump(at+.075,seconds*flow.end-.075);
      water(at+seconds*flow.start,seconds*(flow.end-flow.start));
      click(at+seconds-.08,.8);
    }else if(id==='frothing'){
      noise(at,seconds,.15,2600,4800,.78,.18,.35);
      noise(at,seconds,.18,430,750,1.1,.16,.31);
      water(at+seconds*flow.start,seconds*(flow.end-flow.start));
    }else if(id.startsWith('milk_')){
      click(at,1.3);
    }else if(id==='fill_water'||id.startsWith('refill_')){
      water(at,1.03);
    }else if(id==='add_beans'){
      for(let i=0;i<42;i++){
        const t=at+random(0,.58);
        noise(t,.046,.27,random(1400,4600),900,1.6);
        tone(t,.029,.061,random(390,870),320);
      }
    }else if(['place_cup','remove_cup','serve'].includes(id)){
      const scale=id==='place_cup'?1:.55;
      noise(at,.092,.32*scale,1500,490);
      for(const hz of [1530,2750,3920])tone(at,.32,.055*scale,hz);
    }
  }
  let muted=false;
  function mute(value){
    muted=value;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(value?0:.58,ctx.currentTime,.009);
  }
  function reset(){
    const now=ctx.currentTime;
    master.gain.setTargetAtTime(0,now,.004);
    for(const source of active)source.stop(now+.025);
    master.gain.setTargetAtTime(muted?0:.58,now+.03,.009);
  }
  return {play,mute,reset};
}

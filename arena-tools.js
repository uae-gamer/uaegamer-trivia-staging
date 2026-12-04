import QRCode from './vendor/qr/index.js';
import Level from './vendor/qr/QRErrorCorrectLevel.js';

/** Construct by text nodes only; session labels and questions are user content. */
export function node(tag, cls = '', ...children) {
  const element = document.createElement(tag);
  if (cls) element.className = cls;
  for (const child of children.flat()) {
    if (child !== undefined && child !== null && child !== false) element.append(child);
  }
  return element;
}

export function button(label, onClick, kind = '') {
  const b = node('button', 'ar-button', label);
  b.type = 'button';
  b.dataset.kind = kind;
  b.addEventListener('click', onClick);
  return b;
}

export function qrCanvas(value, label) {
  const code = new QRCode(0, Level.M);
  code.addData(new URL(value).href);
  code.make();
  const canvas = node('canvas', 'ar-qr');
  const width = code.getModuleCount();
  const scale = 8;
  canvas.width = canvas.height = (width + 8) * scale;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', label);
  const draw = canvas.getContext('2d');
  draw.fillStyle = 'white';
  draw.fillRect(0, 0, canvas.width, canvas.height);
  draw.fillStyle = 'black';
  for (let y = 0; y < width; y++)
    for (let x = 0; x < width; x++)
      if (code.isDark(y,x)) draw.fillRect((x+4)*scale,(y+4)*scale,scale,scale);
  return canvas;
}

export function safeColor(value) {
  return /^#[a-f0-9]{6}$/i.test(value || '') ? value : '#9076eb';
}

export function download(filename, content, type) {
  const url = URL.createObjectURL(new Blob([content], {type}));
  const link = node('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

/** Protect text fields when CSV exports open in a spreadsheet. */
export function csv(rows) {
  return '\uFEFF' + rows.map(row => row.map(value => {
    let text = String(value ?? '');
    if (/^[\s\u0000-\u001f]*[=+@-]/.test(text) && typeof value !== 'number') text = "'" + text;
    return '"' + text.replaceAll('"','""') + '"';
  }).join(',')).join('\r\n');
}

const sounds = {
  start:[392,523,659], start_match:[392,493], category:[349], card:[440,523],
  question:[392,587,784], answering:[294,349], fifth:[392,494,587,740,880],
  sudden:[196,233,196,277,392], pulse:[220], warning:[660], urgent:[784,988], locked:[784,392,784], correct:[523,659,784], incorrect:[330,247],
  expired:[294,220], victory:[392,494,587,784], champion:[392,523,659,784,1046]
};

export function soundboard({defaultOn=false, allowed=()=>true, signal}={}) {
  let ctx, loop = 0, volume = .22, effects = false;
  let stopped=false;
  try {effects=defaultOn && localStorage.getItem('trivia:effects-muted')!=='yes';} catch {effects=defaultOn;}
  function activate() {
    if (effects && allowed() && !stopped && ctx?.state!=='running') void board.unlock();
  }
  function tone(frequency, start, duration, gain) {
    if (!volume || !ctx || ctx.state !== 'running') return;
    const wave = ctx.createOscillator(), level = ctx.createGain();
    wave.type = 'sine';
    wave.frequency.value = frequency;
    level.gain.setValueAtTime(.0001,start);
    level.gain.exponentialRampToValueAtTime(Math.max(.0002,gain*volume),start+.015);
    level.gain.exponentialRampToValueAtTime(.0001,start+duration);
    wave.connect(level).connect(ctx.destination);
    wave.start(start);
    wave.stop(start+duration+.01);
    wave.onended = () => { wave.disconnect(); level.disconnect(); };
  }
  const board = {
    get effects() {return effects;},
    get music() {return Boolean(loop);},
    get volume() {return volume;},
    set volume(v) {volume = Math.max(0,Math.min(1,Number(v)||0));},
    async unlock() {
      try {
        if(stopped)return false;
        ctx ??= new (window.AudioContext || window.webkitAudioContext)();
        await ctx.resume(); return ctx.state === 'running';
      } catch { return false; }
    },
    enable(v) {
      effects = Boolean(v);
      try {if(effects)localStorage.removeItem('trivia:effects-muted');else localStorage.setItem('trivia:effects-muted','yes');} catch {}
    },
    play(key) {
      if (!allowed() || !effects || !volume || !ctx || !sounds[key]) return;
      for (const [i,pitch] of sounds[key].entries()) tone(pitch,ctx.currentTime+.02+i*.12,.16,.42);
    },
    background(on) {
      clearInterval(loop); loop = 0;
      if (!on || !ctx) return;
      const pattern = [131,196,247,196,147,220,262,220];
      let beat = 0;
      loop = setInterval(() => tone(pattern[beat++ % pattern.length],ctx.currentTime+.02,.36,.12),420);
    },
    stop() {stopped=true;clearInterval(loop); if(ctx) void ctx.close().catch(()=>{});}
  };
  if(signal){
    for(const event of ['click','keydown','pointerup'])document.addEventListener(event,activate,{capture:true,signal});
    if(navigator.userActivation?.isActive)activate();
  }
  return board;
}

export function countdownCue(seconds) {
  if (seconds === 0) return 'expired';
  if (seconds <= 2) return 'urgent';
  if (seconds <= 5) return 'warning';
  if (seconds === 8 || seconds === 10) return 'pulse';
}

export function answerProgress(t,selected,locked,revealed){
  const list=node('ol','answer-progress');
  list.setAttribute('aria-label',t('Answer progress','مراحل الإجابة'));
  const steps=[[t('Selected','اختيار'),selected||locked],[t('Locked','تثبيت'),locked],[t('Revealed','كشف'),revealed]];
  const current=revealed?2:locked?1:selected?0:-1;
  steps.forEach(([label,done],i)=>{
    const item=node('li','',done?'✓ ':'',label);
    if(done)item.dataset.done='true';
    if(i===current)item.setAttribute('aria-current','step');
    list.append(item);
  });
  return list;
}

export function celebrate(frame,finale=false){
  if(frame.dataset.motion==='false'||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
  frame.querySelector('.win-stream')?.remove();
  const stream=node('div','win-stream');stream.setAttribute('aria-hidden','true');
  const hues=['#ffb900','#14dcb1','#fa598f','#46b7ff','#af78ff'];
  for(let i=0;i<(finale?60:24);i++){
    const bit=node('i');bit.style.left=Math.random()*100+'%';
    bit.style.setProperty('--ink',hues[i%hues.length]);bit.style.setProperty('--drift',(Math.random()-.5)*24+'vw');
    bit.style.setProperty('--delay',Math.random()*.45+'s');stream.append(bit);
  }
  frame.append(stream);setTimeout(()=>stream.remove(),3200);
}

export function inviteActions(form,title,url,pin,t){
  const text=[title,url,pin?t('Team PIN','رمز الفريق')+' '+pin:''].filter(Boolean).join('\n');
  const status=node('small');status.setAttribute('role','status');
  const copy=async()=>{
    try{await navigator.clipboard.writeText(text);status.textContent=t('Invitation copied','تم نسخ الدعوة');}
    catch{const field=node('textarea');field.readOnly=true;field.value=text;form.append(field);field.select();}
  };
  if(navigator.share)form.append(button(t('Share invitation','مشاركة الدعوة'),async()=>{
    try{await navigator.share({text});}catch(e){if(e.name!=='AbortError')await copy();}
  }));
  form.append(button(t('Copy invitation','نسخ الدعوة'),copy),status);
}

import {colorPicker,identityMark} from './team-colors.js';
import {spectatorFit} from './spectator-fit.js';
import {countdownCue,answerProgress} from './arena-tools.js';
import {celebrate,inviteActions,node,button,qrCanvas,soundboard,safeColor} from './arena-tools.js';
import {resolveQuestionMedia} from './question-media.mjs';

const phases={
 lobby:['Waiting in the lobby','انتظار المشاركين في الردهة'],intro:['Get ready','استعدّوا'],
 active:['Answer now','وقت الإجابة'],paused:['Question paused','السؤال متوقف مؤقتاً'],
 closed:['Answers closed','أُغلق استقبال الإجابات'],revealed:['Answer reveal','كشف الإجابة'],
 leaderboard:['Leaderboard','لوحة الترتيب'],completed:['Final podium','منصة التتويج'],
 suspended:['Quiz suspended','المسابقة معلّقة'],cancelled:['Quiz ended','أُنهِيت المسابقة']
};
const symbols=['▲','●','◆','■','★','⬟'];
const letters={en:['A','B','C','D','E','F'],ar:['أ','ب','ج','د','هـ','و']};
const avatarChoices=['','🌴','🦅','🐪','🌊','⭐','🏁','🦋','🚀'];
const memory=new Map();
function read(key){try{return localStorage.getItem(key)||memory.get(key)||null;}catch{return memory.get(key)||null;}}
function write(key,value){if(value)memory.set(key,value);else memory.delete(key);try{if(value)localStorage.setItem(key,value);else localStorage.removeItem(key);}catch{/* Active tab retains its identity. */}}
function style(){if(!document.querySelector('link[data-live-arena]')){const css=node('link');css.rel='stylesheet';css.href=new URL('./live-arena.css',import.meta.url).href;css.dataset.liveArena='';document.head.append(css);}}
function bilingual(item,key){if(!item)return '';if(typeof item==='string')return item;return item[key]||((item[key==='ar'?'en':'ar'])?((key==='ar'?'[English] ':'[العربية] ')+item[key==='ar'?'en':'ar']):'');}
function dirText(text,tag='bdi',cls=''){const el=node(tag,cls,text||'');el.dir='auto';return el;}
function withColor(row,person){
 if(person.color)row.prepend(identityMark(person.color));row.classList.add('identity-color');row.style.setProperty('--identity-color',safeColor(person.color));return row;
}
function linkTo(route){const url=new URL(location.href);url.search='';url.hash='/'+route;return url.href;}

export async function mountLiveArena(ctx,route){
 style();
 const {root,t,rpc,sdk,lang}=ctx;
 const [prefix,rawCode,marker,rawTicket]=route.replace(/^#?\/?/,'').split('/');
 const view=prefix.replace('live-',''), code=(rawCode||'').toUpperCase();
 const basic=ctx.settings?.design==='basic';
 const host=view==='host', play=view==='play', watch=view==='watch';
 const area=node('section','arena live-quiz'), content=node('div','lq-sections');
 const notice=node('p','ar-error'),layer=node('div'),net=node('span','ar-connection');
 const announce=node('div','ar-live');announce.setAttribute('role','status');notice.setAttribute('role','alert');
 area.lang=lang;area.dir=lang==='ar'?'rtl':'ltr';area.dataset.role=view;
 area.append(content,notice,announce,layer);root.replaceChildren(area);
 if(![host,play,watch].includes(true)||!/^L[0-9A-F]{8}$/.test(code)){
  notice.textContent=t('Invalid quiz code. Open the link from your host.','رمز المسابقة غير صالح. افتح الرابط الذي أرسله المضيف.');return;
 }
 const numeric=new Intl.NumberFormat(lang==='ar'?'ar-AE':'en-AE',{maximumFractionDigits:1});
 const n=x=>numeric.format(Number(x)||0);
 const settings=()=>state?.settings||{};
 const label=()=>ctx.liveConfig?.[lang==='ar'?'nameAr':'nameEn']||t('Individual Fast','فردية سريعة');
 const phaseLabel=p=>phases[p]?t(...phases[p]):p;
 const badge=x=>node('span','ar-badge',x);
 const section=(title,...kids)=>node('section','lq-section',node('h2','',title),...kids);
 const action=(txt,handler,kind='')=>button(txt,()=>Promise.resolve().then(handler).catch(report),kind);
 const credentialKey='trivia:live:device:'+code;
 let device=play?read(credentialKey):null,ticket=play&&marker==='ticket'?rawTicket:null;
 if(ticket)history.replaceState(history.state,'',linkTo('live-play/'+code));
 let state=null,closed=false,busy=false,reading=false,again=false,channel=null,subscribed=false,failed=false;
 let timer=0,poll=0,debounce=0,anchor=0,serverAt=0,lastSeen=0,lastWake='',latestDigest='',previousPhase='';
 let previews=Promise.resolve();
 let chosen=null,questionKey='',clock=null,lock=null,selectedNumber=null,modal=null,lastWarning='';
 let fullRanks=false;
 let joinDraft={name:'',avatar:'',color:'#187c62'};
 const own=state=>state?.me;
 const scope=new AbortController();
 const audio=soundboard({defaultOn:ctx.settings?.autoEffects!==false,allowed:()=>ctx.settings?.sound!==false && settings().sound!==false,signal:scope.signal});
 audio.volume=Number(read('trivia:live:volume')??0.22);
 const alive=()=>!closed&&!ctx.signal?.aborted&&area.isConnected;
 if(watch)area.dataset.tv='on';
 const screen=watch?spectatorFit(area,content,scope.signal):null;
 function stop(){if(closed)return;closed=true;scope.abort();clearInterval(timer);clearTimeout(poll);clearTimeout(debounce);audio.stop();if(channel)void sdk.removeChannel(channel);if(modal?.open)modal.close();}
 ctx.signal?.addEventListener('abort',stop,{once:true});
 const errors=[[/COLOR_TAKEN|assigned_color/i,'That color has just been taken. Choose another.','اختير هذا اللون للتو. اختر لوناً آخر.'],
  [/DEVICE_UNAVAILABLE|device required|device revoked|invalid device|invalid token/i,'Device access expired or was revoked. Ask the host for a recovery link.','انتهى تصريح الجهاز أو أُلغِي. اطلب رابط استعادة من المضيف.'],
  [/[a-z]*(duplicate|taken)|name.*(exists|use)|unique constraint/i,'That name is already in this quiz. Choose another.','هذا الاسم مستخدم في المسابقة. اختر اسماً آخر.'],
  [/nickname|invalid.name|invalid.player|name.length/i,'Use a valid, distinct name and try again.','أدخل اسماً مميزاً وصالحاً ثم أعد المحاولة.'],
  [/capacity|limit|full|maximum/i,'A quiz limit has been reached. Check with the host.','بُلِغ الحد المسموح به. تواصل مع المضيف.'],
  [/ticket|credential/i,'This invitation is unavailable. Ask for a fresh link.','الدعوة غير متاحة. اطلب رابطاً جديداً.'],
  [/version|stale|changed|mismatch/i,'The quiz changed. Review the current screen before retrying.','تغيّرت حالة المسابقة. راجع الشاشة قبل إعادة المحاولة.'],
  [/late|expired|deadline|time.up/i,'The answering window has ended.','انتهت مهلة الإجابة.'],
  [/already|locked|closed/i,'This action is closed or has already been accepted.','أُغلق هذا الإجراء أو سبق قبوله.'],
  [/unavailable|forbidden|denied|required|unauthori[sz]ed|not.allowed/i,'This action is unavailable for your account, device or current phase.','هذا الإجراء غير متاح لحسابك أو جهازك أو في هذه المرحلة.'],
  [/state|phase|transition|action/i,'The quiz cannot perform that action in this phase.','يتعذّر تنفيذ هذا الإجراء في هذه المرحلة.'],
  [/network|failed to fetch|timeout/i,'Connection interrupted. Reconnecting…','انقطع الاتصال. جارٍ إعادة الاتصال…']
 ];
 function errorText(e){const msg=String(e?.message||e||'');const match=errors.find(x=>x[0].test(msg));return match?t(match[1],match[2]):t('Unable to complete the request. Check the details and retry.','تعذّر إتمام الطلب. تحقق من التفاصيل وأعد المحاولة.');}
 function report(e){if(alive())notice.textContent=errorText(e);}
 function liveNet(){net.textContent=failed||navigator.onLine===false?t('Connection interrupted · reconnecting','انقطع الاتصال · جارٍ إعادة الاتصال'):subscribed?t('Connected live','متصل مباشرة'):t('Synchronizing','جارٍ المزامنة');}
 function urlFor(kind,token){return linkTo('live-'+kind+'/'+code+(token?'/ticket/'+encodeURIComponent(token):''));}
 function showModal(title,body){
  if(modal?.open)modal.close();
  const box=node('dialog','ar-modal'),form=node('form','ar-stack'),alerts=node('p','ar-error');alerts.setAttribute('role','alert');box.setAttribute('aria-label',title);form.append(node('h2','',title));box.append(form);layer.append(box);modal=box;
  const cancel=action(t('Close','إغلاق'),()=>box.close());let ok;
  const submit=(txt,fn,kind='primary')=>{ok=button(txt,()=>{},kind);ok.type='submit';form.onsubmit=async ev=>{ev.preventDefault();if(ok.disabled)return;ok.disabled=true;try{await fn();if(box.open)box.close();}catch(e){alerts.textContent=errorText(e);}finally{ok.disabled=false;}};};
  body(form,submit);form.append(alerts,node('div','ar-actions',ok,cancel));box.addEventListener('close',()=>{box.remove();if(modal===box)modal=null;},{once:true});box.showModal();
 }
 function input(form,label,type,value='',attrs={}){const el=node('input');el.type=type;el.value=value;for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);form.append(node('label','ar-field',label,el));return el;}
 function share(title,url){showModal(title,form=>{form.append(qrCanvas(url,title));const f=input(form,t('Link','الرابط'),'text',url,{readonly:'',dir:'ltr'});inviteActions(form,title,url,null,t);});}
 function prefs(){showModal(t('Display and sound','الشاشة والصوت'),form=>{
  const fx=action('',async()=>{if(!audio.effects&&!await audio.unlock())return;audio.enable(!audio.effects);audio.play('category');update();});
  const music=action('',async()=>{if(!audio.music&&!await audio.unlock())return;audio.background(!audio.music);update();});
  function update(){fx.textContent=audio.effects?t('Mute effects','كتم المؤثرات'):t('Enable sound effects','تشغيل المؤثرات');music.textContent=audio.music?t('Stop music','إيقاف الموسيقى'):t('Play background music','تشغيل موسيقى الخلفية');fx.setAttribute('aria-pressed',String(audio.effects));music.setAttribute('aria-pressed',String(audio.music));}
  update();if(settings().sound===false||ctx.settings?.sound===false){fx.disabled=music.disabled=true;form.append(node('p','',t('Sound is disabled for this session.','الصوت معطّل لهذه الجلسة.')));}
  form.append(fx,music);const volume=input(form,t('Volume','مستوى الصوت'),'range',String(audio.volume),{min:'0',max:'1',step:'.05'});volume.oninput=()=>{audio.volume=volume.value;write('trivia:live:volume',volume.value);};
 });}
 async function call(name,args){const data=await rpc(name,args);if(data?.error)throw Error(data.error);return data;}
 async function send(name,args){
  if(busy)throw Error('action pending');
  busy=true;notice.textContent='';render();
  try{return await call(name,args);}finally{busy=false;if(alive()){await refresh();if(alive())render();}}
 }
 const command=(op,data={},version=state.version)=>send('live_act',{p_code:code,p_version:version,p_action:op,p_data:data});
 const people=(op,data={})=>send('live_people',{p_code:code,p_action:op,p_data:data});
 function control(label,op,description,reason=false,data={}){
  const v=state.version;
  return action(label,()=>showModal(label,(form,submit)=>{form.append(node('p','',description));const field=reason?input(form,t('Reason','السبب'),'text','',{required:'',maxlength:'220'}):null;submit(t('Confirm','تأكيد'),()=>command(op,field?{...data,reason:field.value.trim()}:data,v),'danger');}),'danger');
 }
 async function identify(name,args){
  const result=await call(name,args);
  if(!result?.device)throw Error('invalid credential');
  device=result.device;write(credentialKey,device);ticket=null;latestDigest='';await refresh();
 }
 function joinForm(){
  const form=node('form','lq-join');const isTeam=settings().participation==='team';
  const name=input(form,isTeam?t('Team name','اسم الفريق'):t('Nickname','الاسم المستعار'),'text',joinDraft.name,{maxlength:'32',required:'',autocomplete:'off',dir:'auto'});
  name.oninput=()=>{joinDraft.name=name.value;};
  const icon=node('select','quiz-icon');for(const a of (basic?['']:avatarChoices)){const opt=node('option','',a||t('No avatar','بدون صورة'));opt.value=a;icon.append(opt);}icon.value=joinDraft.avatar;icon.onchange=()=>{joinDraft.avatar=icon.value;};
  if(!basic)form.append(node('label','ar-field',t('Avatar','الرمز'),icon));const color=colorPicker(form,t('Color','اللون'),joinDraft.color,state?.taken_colors||[],t);color.onchange=()=>{joinDraft.color=color.value;};
  const btn=button(t('Join quiz','انضم إلى المسابقة'),()=>{},'primary');btn.type='submit';btn.disabled=state.lobby_locked===true||['completed','cancelled'].includes(state.phase);
  form.append(btn);form.onsubmit=async e=>{e.preventDefault();if(btn.disabled||busy)return;btn.disabled=true;busy=true;notice.textContent='';try{await identify('live_join',{p_code:code,p_name:name.value.trim(),p_avatar:icon.value,p_color:color.value});}catch(err){if(/COLOR_TAKEN|assigned_color/i.test(String(err.message)))await refresh();report(err);}finally{busy=false;if(alive()){btn.disabled=false;render();}}};
  return section(isTeam?t('Join as a team','انضم كفريق'):t('Join the quiz','الانضمام للمسابقة'),form);
 }
 function schedule(){
  clearTimeout(poll);if(!alive())return;
  const active=state?.phase==='active',quick=(host||watch)&&active;
  const delay=document.hidden?30000:failed?4800:quick?2700:active?5500:subscribed?18000:5800;
  poll=setTimeout(async()=>{await refresh();schedule();},delay+Math.random()*420);
 }
 function listen(){
  if(channel||!state?.id||!sdk?.channel)return;
  channel=sdk.channel('live-room-'+state.id+'-'+crypto.randomUUID()).on('postgres_changes',{event:'UPDATE',schema:'public',table:'live_pulses',filter:'id=eq.'+state.id},()=>{
   if(debounce)return;
   debounce=setTimeout(()=>{debounce=0;void refresh();},120);
  }).subscribe(status=>{if(!alive())return;subscribed=status==='SUBSCRIBED';liveNet();schedule();if(subscribed)void refresh();});
 }
 function clockNow(){return serverAt+performance.now()-anchor;}
 function endTime(){const ph=state?.phase;return ph==='intro'?Date.parse(state.opens_at||state.deadline):ph==='active'?Date.parse(state.deadline):NaN;}
 function seconds(){return state?.phase==='paused'?Math.ceil(Number(state.remaining)||0):Math.max(0,Math.ceil((endTime()-clockNow())/1000));}
 function tick(){
  if(!alive()||!state)return;
  const sec=seconds();if(clock&&Number.isFinite(sec)){clock.textContent=n(sec);clock.dataset.low=String(sec<=5);}
  if(state.phase==='active'&&sec<=10&&sec>=0&&lastWarning!==state.question_id+':'+sec){lastWarning=state.question_id+':'+sec;audio.play(countdownCue(sec));}
  if(lock)lock.disabled=busy||failed||!chosen||sec<=0;
  const due=Number.isFinite(endTime())?endTime():Date.parse(state.ready_at);
  if(Number.isFinite(due)&&due<=clockNow()){
   const key=[state.version,state.phase,due].join(':');if(key!==lastWake){lastWake=key;void refresh();}
  }
 }
 async function refresh(){
  if(!alive())return;
  if(reading){again=true;return;}
  reading=true;const begin=performance.now();
  try{
   const response=await call('live_state',{p_code:code,p_view:view,p_device:play?device:null});
   if(!alive())return;
   if(host&&!response?.manager)throw Error('manager required');
   if(!response?.id)throw Error('session unavailable');
   if(state&&response.version<state.version)return;
   if(response.correct==null)response.selections=[];
   const old=state;state=response;
   if(old?.phase!==state.phase)fullRanks=false;
   if(!play||state.me&&state.me.status!=='removed')ctx.rememberGame?.(prefix+'/'+code,state);
   const stamp=Date.parse(state.now);
   if(!Number.isFinite(stamp))throw Error('server time unavailable');
   serverAt=stamp;anchor=(begin+performance.now())/2;
   const key=String(state.question_id||'')+':'+state.question_index;
   if(key!==questionKey){chosen=null;selectedNumber=null;questionKey=key;}
   const self=own(state);chosen??=self?.preview_choice??null;if(self?.locked&&self.answer!=null)chosen=self.answer;
   if(old&&state.phase!==old.phase){
    const cue={active:old.phase==='paused'?'question':state.tiebreak?'sudden':state.question_index===5?'fifth':'question',intro:old.phase==='lobby'?'start':'start_match',revealed:play&&self?.is_correct===false?'incorrect':'correct',leaderboard:'victory',completed:'champion',closed:'expired'};
    if(cue[state.phase])audio.play(cue[state.phase]);
   }else if(old&&state.phase==='lobby'&&state.participants?.length>old.participants?.length)audio.play('category');
   if(old?.me?.rank&&self?.rank&&self.rank<old.me.rank)audio.play('victory');
   failed=false;liveNet();listen();
   const digest=JSON.stringify([state.version,state.phase,state.submitted,state.selections,state.eligible,state.taken_colors,state.me,state.can_answer,state.participants,state.leaderboard,state.podium,state.lobby_locked,!!device]);
   if(digest!==latestDigest){latestDigest=digest;render();
    if(old&&old.phase!==state.phase){
     if(state.phase==='completed'&&(!play||self?.rank===1))celebrate(area,true);
     else if(state.phase==='revealed'&&!state.invalid&&(play?self?.is_correct:state.stats?.correct>0))celebrate(area);
    }}
   tick();
   if(play&&device&&Date.now()-lastSeen>43000){lastSeen=Date.now();void call('live_seen',{p_code:code,p_device:device}).catch(()=>{});}
  }catch(err){
   if(!alive())return;failed=true;liveNet();
   if(device&&/DEVICE_UNAVAILABLE|device revoked|invalid token/i.test(String(err?.message))){write(credentialKey,null);device=null;state=null;content.replaceChildren(section(t('Device access ended','انتهى تصريح الجهاز'),node('p','',t('Ask the manager for a recovery link to keep your score.','اطلب رابط استعادة من المدير للاحتفاظ بنقاطك.'))));}
   else if(!state){content.replaceChildren(section(t('Quiz unavailable','المسابقة غير متاحة'),node('p','',errorText(err)),action(t('Retry','إعادة المحاولة'),refresh)));}
   if(state)tick();
  }finally{reading=false;if(again){again=false;void refresh();}}
 }
 function metrics(entries){
  const dl=node('dl','lq-statlist');
  for(const [term,value] of entries)if(value!=null)dl.append(node('div','',node('dt','',term),node('dd','',String(value))));
  return dl;
 }
 function rankList(rows,title,podium=false){
  const list=node('ol','lq-list'),seen=new Map();
  for(const r of rows)seen.set(r.rank,(seen.get(r.rank)||0)+1);
  for(const r of rows){
   const row=withColor(node('li','lq-rank'),r);row.dataset.rank=r.rank;
   const position=node('span','lq-mark',n(r.rank));position.setAttribute('aria-label',t('Rank ','المركز ')+n(r.rank));row.append(position);
   if(!basic&&r.icon)row.append(node('span','quiz-icon',r.icon));row.append(dirText(r.name),node('strong','',n(r.score)+' '+t('pts','نقطة')));
   if(seen.get(r.rank)>1)row.append(badge(t('Shared rank','مركز مشترك')));
   if(r.movement)row.append(badge((r.movement>0?t('Up ','تقدّم '):t('Down ','تراجع '))+n(Math.abs(r.movement))));
   if(r.gap!=null)row.append(badge(t('Gap ','الفارق ')+n(r.gap)));
   if(r.streak>0)row.append(badge(t('Streak ','سلسلة ')+n(r.streak)));list.append(row);
  }
  const panel=section(title,list);if(podium)panel.classList.add('lq-podium');return panel;
 }
 function progressInfo(){
  const qlang=settings().language==='ar'?'ar':'en';
  const category=qlang==='ar'?(state.category_ar||state.category):state.category;
  const head=node('div','ar-meta',node('strong','',state.tiebreak?t('Tie-break question','سؤال كسر التعادل'):t('Question ','السؤال ')+n(state.question_index)+' / '+n(state.question_count)));
  if(category)head.append(dirText(category,'span','ar-badge'));
  const levels={easy:t('Easy','سهل'),medium:t('Medium','متوسط'),hard:t('Hard','صعب')};
  if(levels[state.difficulty])head.append(badge(levels[state.difficulty]));
  if(Number(state.multiplier)>1)head.append(badge(t('Points × ','النقاط × ')+n(state.multiplier)));
  return head;
 }
 function clockDisplay(){
  clock=node('strong','lq-clock');clock.setAttribute('role','timer');clock.setAttribute('aria-label',t('Seconds remaining','الثواني المتبقية'));return clock;
 }
 async function submitAnswer(){
  if(busy||!chosen||state.phase!=='active'||!state.can_answer||seconds()<=0)return;
  const choice=chosen,seq=state.question_index;
  const result=await send('live_answer',{p_code:code,p_device:device,p_question:seq,p_answer:choice});
  if(result?.ok)audio.play('locked');
 }
 function choose(option,i){
  if(!alive()||busy||failed||own(state)?.locked||!state.can_answer||!own(state)?.eligible||state.phase!=='active'||seconds()<=0)return;
  if(settings().allowChange===false&&chosen&&chosen!==option.id)return;
  if(chosen!==option.id)audio.play('answering');
  chosen=option.id;selectedNumber=i;notice.textContent='';render();
  if(settings().submission==='instant')void submitAnswer().catch(report);
  else {
   const args={p_code:code,p_device:device,p_question:state.question_index,p_answer:chosen};
   previews=previews.then(()=>call('live_preview',args)).catch(err=>{
    if(alive()&&state.question_index===args.p_question&&state.phase==='active'&&chosen===args.p_answer&&!own(state)?.locked)report(err);
   });
  }
 }
 function media(frame,q){
  for(const [kind,src] of [['img',q.image],['audio',q.audio]])if(src){
   const slot=node('div');frame.append(slot);
   void resolveQuestionMedia(ctx,src,{live_code:code,live_view:view,live_device:device}).then(url=>{
    if(!url||!slot.isConnected||!alive())return;
    const el=node(kind,'lq-question-media');
    if(kind==='img')el.alt=t('Question image','صورة السؤال');else el.controls=true;
    el.src=url;el.onerror=()=>{slot.textContent=t('Media unavailable','الوسائط غير متاحة');};slot.append(el);
   }).catch(()=>{if(slot.isConnected)slot.textContent=t('Media unavailable','الوسائط غير متاحة');});
  }
 }
 function resultBlock(){
  const s=state.stats,me=own(state),q=state.question||{},qlang=settings().language==='ar'?'ar':'en';
  const results=section(t('Question results','نتيجة السؤال'));
  if(state.invalid){results.append(node('p','lq-status',t('Question invalidated','أُلغي احتساب السؤال')));return results;}
  if(!s)return results;
  if(play&&me?.eligible){
   results.append(node('strong','lq-status',me.answer==null?t('Unanswered','لم تُجب'):me.is_correct?t('Correct answer','إجابة صحيحة'):t('Incorrect answer','إجابة غير صحيحة')),
    metrics([[t('Points earned','النقاط المكتسبة'),n(me.points)],[t('Your score','مجموع نقاطك'),n(me.score)],[t('Your rank','مركزك'),me.rank==null?null:n(me.rank)],[t('Streak','السلسلة'),me.streak==null?null:n(me.streak)]]));
  }
  const correct=q.options?.find(o=>o.id===state.correct);
  if(correct)results.append(node('p','',node('strong','',t('Correct answer · ','الإجابة الصحيحة · ')),dirText(bilingual(correct,qlang))));
  const explanation=bilingual(state.explanation,qlang);if(explanation)results.append(dirText(explanation,'p','ar-explanation'));
  results.append(metrics([[t('Eligible','المؤهلون'),n(s.eligible)],[t('Submitted','الإجابات المثبتة'),n(s.submitted)],[t('Correct','إجابات صحيحة'),n(s.correct)],[t('Incorrect','إجابات خاطئة'),n(s.incorrect)],[t('Unanswered','دون إجابة'),n(s.unanswered)],[t('Accuracy · all eligible','الدقة · من جميع المؤهلين'),n(s.accuracy)+'%'],[t('Mean response','متوسط زمن الإجابة'),s.average_ms==null?'—':n(s.average_ms/1000)+' '+t('s','ث')]]));
  for(const d of s.distribution||[]){
   const option=q.options?.find(o=>o.id===d.id),text=bilingual(option,qlang)||String(d.id);
   const label=node('label','lq-dist',dirText(text+' · '+n(d.count))),bar=node('progress');bar.value=d.count;bar.max=Math.max(1,s.submitted);label.append(bar);results.append(label);
  }
  return results;
 }
 function gameplay(){
  const p=state.phase,q=state.question,me=own(state),qlang=settings().language==='ar'?'ar':'en';
  const stage=node('section','lq-stage',progressInfo());
  if(p==='intro') {stage.append(node('h2','ar-prompt',phaseLabel(p)),clockDisplay());return stage;}
  if(p==='suspended'){stage.append(node('h2','ar-prompt',phaseLabel(p)));return stage;}
  stage.append(node('div','ar-meta',badge(phaseLabel(p)),['paused','active'].includes(p)?clockDisplay():null));
  if(!q)return stage;
  const picks=state.selections||[],personal=play&&me?.eligible;
  if(!watch)stage.append(answerProgress(t,personal?chosen!=null||me.preview_choice!=null||me.locked:picks.length>0,
   personal?me.locked:state.eligible>0&&state.submitted===state.eligible,state.correct!=null));
  const shared=settings().display==='shared'&&play&&state.correct==null;
  const question=shared?t('Choose the symbol shown on the shared screen','اختر رمز الإجابة المعروضة على الشاشة المشتركة'):bilingual(q,qlang);
  const prompt=dirText(question,'h2','ar-prompt');prompt.lang=shared?lang:qlang;stage.append(prompt);media(stage,q);
  const opts=node('div','lq-choices');opts.dataset.shared=String(shared);
  const interactive=play&&state.can_answer&&me?.eligible&&p==='active'&&!me.locked;
  (q.options||[]).forEach((o,i)=>{
   const display=bilingual(o,qlang);
   const tag=interactive?'button':'div',el=node(tag,'lq-answer');el.dataset.choice=String(i);
   const symbol=node('span','lq-symbol',symbols[i],node('small','',letters[lang==='ar'?'ar':'en'][i]));symbol.setAttribute('aria-hidden','true');
   const optLabel=shared?t('Choice ','الخيار ')+letters[lang==='ar'?'ar':'en'][i]:display;
   el.append(symbol,dirText(optLabel,'span','ar-option-label'));el.setAttribute('aria-label',t('Choice ','الخيار ')+letters[lang==='ar'?'ar':'en'][i]+(shared?'':' · '+display));
   if(interactive){
    el.type='button';el.disabled=busy||failed||seconds()<=0||(chosen!=null&&settings().allowChange===false&&chosen!==o.id);el.setAttribute('aria-pressed',String(chosen===o.id));el.onclick=()=>choose(o,i);
   }
   for(const pick of watch?[]:state.selections||[]){
    if(pick.choice!==o.id)continue;
    el.dataset.picked='true';
    el.append(badge(pick.name+' · '+(pick.locked?t('Locked','مثبّتة'):t('Selected','مختارة'))));
   }
   if(me?.answer!=null&&me.answer===o.id){el.dataset.picked='true';el.append(badge(t('Your locked choice','إجابتك المثبّتة')));}
   if(state.correct!=null&&state.correct===o.id){el.dataset.correct='true';el.append(badge(t('Correct','صحيحة')));}
   opts.append(el);
  });
  stage.append(opts);
  if(interactive){
   if(settings().submission==='manual'){
    const selected=q.options?.find(o=>o.id===chosen),i=q.options?.indexOf(selected);const suffix=selected?' · '+letters[lang==='ar'?'ar':'en'][i]+(shared?'':' · '+bilingual(selected,qlang)):'';
    lock=action(busy?t('Submitting…','جارٍ التثبيت…'):t('Lock answer','تثبيت الإجابة')+suffix,submitAnswer,'primary');lock.disabled=busy||failed||!chosen||seconds()<=0;stage.append(node('div','answer-tray',lock));
    if(chosen&&!busy)stage.append(node('small','',t('Selected · press Lock answer to submit','تم الاختيار · اضغط تثبيت الإجابة للإرسال')));
   }else stage.append(node('small','',busy?t('Submitting…','جارٍ التثبيت…'):t('Selecting an option immediately locks your answer.','اختيار أي خيار يثبّت إجابتك فوراً.')));
  }
  if(me?.locked&&['active','paused','closed'].includes(p))stage.append(node('strong','lq-status',t('Answer locked · waiting for reveal','إجابتك مثبّتة · بانتظار الكشف')));
  if(play&&!state.can_answer)stage.append(node('span','lq-status',t('Read-only device','جهاز مشاهدة فقط')));
  if(play&&me&&!me.eligible&&state.question_index>0)stage.append(node('p','lq-status',t('You are watching this question.','تشارك في مشاهدة هذا السؤال.')));
  if(p==='closed')stage.append(node('p','lq-status',t('Waiting for the answer reveal','بانتظار كشف الإجابة')));
  if(state.eligible!=null)stage.append(node('p','ar-sub',t('Answers locked · ','الإجابات المثبّتة · ')+n(state.submitted)+' / '+n(state.eligible)));
  return stage;
 }
 function lobby(){
  const s=settings(),panel=section(t('Quiz lobby','ردهة المسابقة'));
  panel.append(node('div','ar-meta',badge(s.participation==='team'?t('Teams','الفرق'):t('Individuals','الأفراد')),
   badge(state.lobby_locked?t('Lobby locked','الردهة مغلقة'):t('Lobby open','الردهة مفتوحة'))));
  if(play&&s.submission==='instant')panel.append(node('p','lq-status',t('Tap once to submit. Your first answer is final.','اضغط مرة واحدة للإرسال. إجابتك الأولى نهائية.')));
  if(host||watch){
   const box=node('div','lq-qr');try{box.append(qrCanvas(urlFor('play'),t('Scan to join','امسح الرمز للانضمام')));}catch{/* text/code path works in embedded browsers */}
   box.append(node('div','',node('p','',t('Join code','رمز الانضمام')),dirText(code,'strong','lq-join-code')));panel.append(box);
  }
  panel.append(node('p','',t('Players ready · ','المشاركون الجاهزون · ')+n(state.participant_count)+' / '+n(s.maximum)),
   node('p','',s.submission==='instant'?t('Instant submission · tap an answer to lock it.','إجابة فورية · اضغط الخيار لتثبيته.'):t('Manual submission · choose an option, then lock it.','تثبيت يدوي · اختر إجابة ثم اضغط تثبيت.')));
  if(play)panel.append(node('p','lq-status',t('You’re in. Wait for the host to start.','تم انضمامك. انتظر بدء المسابقة.')));
  if(play){const list=node('ul','lq-list');for(const x of state.participants||[])list.append(withColor(node('li','lq-member',basic?null:node('span','quiz-icon',x.icon),dirText(x.name)),x));panel.append(list);}
  return panel;
 }
 function participantRow(x){
  const line=withColor(node('li','lq-member',basic?null:node('span','quiz-icon',x.icon),dirText(x.name)),x);
  line.append(badge(x.status==='pending'?t('Approval pending','بانتظار الموافقة'):x.status==='removed'?t('Removed','تمت الإزالة'):x.online?t('Online','متصل'):t('Away','بعيد')));
  if(x.late)line.append(badge(t('Late entry','انضم متأخراً')));
  if(x.status==='removed'||['completed','cancelled'].includes(state.phase))return line;
  const fold=node('details','lq-fold',node('summary','',t('Manage','إدارة'))),buttons=node('div','ar-actions');
  if(x.status==='pending')buttons.append(action(t('Approve','موافقة'),()=>people('approve',{player:x.id}),'primary'));
  buttons.append(action(t('Rename','تعديل الاسم'),()=>showModal(t('Participant name','اسم المشارك'),(form,submit)=>{
   const f=input(form,t('Name','الاسم'),'text',x.name,{required:'',maxlength:'32',dir:'auto'});submit(t('Save','حفظ'),()=>people('rename',{player:x.id,name:f.value.trim()}));
  })));
  buttons.append(action(x.status==='pending'?t('Reject','رفض'):t('Remove','إزالة'),()=>showModal(t('Remove participant','إزالة المشارك'),(form,submit)=>{
   form.append(dirText(x.name));submit(t('Confirm removal','تأكيد الإزالة'),()=>people('remove',{player:x.id}),'danger');
  }),'danger'));
  if(x.status==='active'){
   for(const [op,title] of [['recover',t('Replacement device','جهاز بديل')],['reader',t('Read-only invitation','دعوة مشاهدة فقط')]])
    buttons.append(action(title,()=>showModal(title,(form,submit)=>{form.append(dirText(x.name),node('p','',op==='recover'?t('Redeeming the new link transfers answering access. Share it only with this participant.','استخدام الرابط ينقل حق الإجابة إلى الجهاز الجديد. شاركه مع هذا المشارك فقط.'):t('Share only with authorized viewers of this participant.','شارك الرابط مع مشاهدي هذا المشارك المصرّح لهم فقط.')));submit(t('Generate link','إنشاء الرابط'),async()=>{const r=await people(op,{player:x.id});share(title,urlFor('play',r.ticket));});})));
  }
  fold.append(buttons);line.append(fold);return line;
 }
 function controls(){
  const p=state.phase,rows=state.participants||[],v=state.version,s=settings(),operations=node('div','ar-actions');
  const available=(title,op,data={})=>operations.append(action(title,()=>command(op,data,v),'primary'));
  if(p==='lobby'){
   const start=action(t('Start quiz','بدء المسابقة'),()=>command('start',{},v),'primary');start.disabled=Number(state.participant_count)<Number(s.minimum||2);operations.append(start);
  }
  if(!['completed','cancelled'].includes(p))operations.append(action(state.lobby_locked?t('Unlock lobby','فتح الردهة'):t('Lock lobby','إغلاق الردهة'),()=>people(state.lobby_locked?'unlock':'lock')));
  if(p==='active')available(t('Pause timer','إيقاف المؤقت'),'pause');
  if(p==='paused'||p==='suspended')available(t('Resume','استئناف'),'resume');
  if(p==='active'||p==='paused')operations.append(control(t('Close answering','إغلاق الإجابات'),'close',t('Close answering for everyone? Unsubmitted players receive the unanswered score.','هل تريد إغلاق الإجابة للجميع؟ يحصل من لم يجب على نقاط عدم الإجابة.')));
  if(p==='closed')available(t('Reveal answer','كشف الإجابة'),'reveal');
  if(p==='revealed'&&s.showBoard!==false)available(t('Show leaderboard','عرض الترتيب'),'board');
  if(p==='revealed'||p==='leaderboard')available(t('Advance','متابعة'),'next');
  const hostPanel=section(t('Host controls','تحكّم المضيف'),operations);
  if(!['completed','cancelled'].includes(p)){
   const extra=node('details','lq-fold',node('summary','',t('Session controls','إجراءات الجلسة'))),tools=node('div','ar-actions');
   if(p!=='suspended'){
    tools.append(control(t('Suspend quiz','تعليق المسابقة'),'suspend',t('Pause this quiz for every device?','هل تريد تعليق المسابقة على جميع الأجهزة؟')));
    tools.append(action(s.autoNext?t('Take manual control','التبديل للتحكّم اليدوي'):t('Enable automatic progression','تشغيل التقدّم التلقائي'),()=>command('auto',{enabled:!s.autoNext},v)));
    if(state.question_index>0){
     tools.append(control(t('Skip question','تخطّي السؤال'),'skip',t('Skip this question and exclude it from scoring?','هل تريد تخطي هذا السؤال واستبعاده من النقاط؟'),true));
     tools.append(control(t('Replace question','استبدال السؤال'),'replace',t('Invalidate this question and choose an unused replacement?','هل تريد إلغاء هذا السؤال وسحب بديل غير مستخدم؟'),true));
     tools.append(action(t('Invalidate question','إلغاء احتساب سؤال'),()=>showModal(t('Invalidate question','إلغاء احتساب سؤال'),(form,submit)=>{
      const seq=input(form,t('Question number','رقم السؤال'),'number',state.question_index,{min:'1',max:String(state.question_index),required:''});
      const why=input(form,t('Reason','السبب'),'text','',{required:'',maxlength:'220'});submit(t('Confirm invalidation','تأكيد إلغاء الاحتساب'),()=>command('invalidate',{seq:Number(seq.value),reason:why.value.trim()},v),'danger');
     }),'danger'));
     tools.append(action(t('Adjust score','تعديل النقاط'),()=>showModal(t('Adjust score','تعديل النقاط'),(form,submit)=>{
      const sel=node('select');for(const x of rows.filter(x=>x.status==='active')){const opt=node('option','',x.name);opt.value=x.id;sel.append(opt);}form.append(node('label','ar-field',t('Participant','المشارك'),sel));
      const delta=input(form,t('Points to add or subtract','النقاط المراد إضافتها أو خصمها'),'number','',{required:'',step:'1'});
      const why=input(form,t('Reason','السبب'),'text','',{required:'',maxlength:'220'});submit(t('Apply adjustment','تطبيق التعديل'),()=>command('adjust',{player:sel.value,delta:Number(delta.value),reason:why.value.trim()},v),'danger');
     }),'danger'));
    }
   }
   if(p==='leaderboard'||p==='revealed')tools.append(control(t('Finish with current rankings','إنهاء المسابقة بالترتيب الحالي'),'finish',t('Finish now and keep any current ties?','هل تريد إنهاء المسابقة الآن واعتماد التعادل الحالي؟')));
   tools.append(control(t('Cancel quiz','إلغاء المسابقة'),'cancel',t('End this session for all participants?','هل تريد إنهاء الجلسة لجميع المشاركين؟')));
   extra.append(tools);hostPanel.append(extra);
  }
  const roster=node('details','lq-fold',node('summary','',t('Participants','المشاركون')+' · '+n(state.participant_count)));
  const list=node('ul','lq-list');for(const x of rows)list.append(participantRow(x));roster.append(list);
  hostPanel.append(roster,action(t('Quiz report and exports','تقرير المسابقة والتصدير'),async()=>{const {openLiveReport}=await import('./live-reports.js');await openLiveReport(ctx,code);}));
  const audit=node('details','lq-fold',node('summary','',t('Activity log','سجل النشاط'))),log=node('ol','lq-list');
  const events={start:['Quiz started','بدأت المسابقة'],join:['Joined','انضمام'],approve:['Approved','موافقة'],remove:['Removed','إزالة'],rename:['Renamed','تعديل الاسم'],recover:['Recovery issued','إصدار استعادة'],reader:['Viewer invited','دعوة مشاهد'],redeem:['Device authorized','تصريح جهاز'],lock:['Lobby locked','إغلاق الردهة'],unlock:['Lobby opened','فتح الردهة'],pause:['Paused','إيقاف'],resume:['Resumed','استئناف'],close:['Answering closed','إغلاق الإجابات'],reveal:['Answer revealed','كشف الإجابة'],next:['Advanced','تقدّم'],board:['Leaderboard shown','عرض الترتيب'],skip:['Skipped','تخطّي'],invalidate:['Invalidated','إلغاء احتساب'],replace:['Replaced','استبدال'],adjust:['Adjusted','تعديل نقاط'],finish:['Finished','انتهاء'],cancel:['Cancelled','إلغاء'],auto:['Automation updated','تعديل التقدّم التلقائي'],suspend:['Suspended','تعليق']};
  for(const entry of state.logs||[]){const date=new Date(entry.created_at);log.append(node('li','',Number.isFinite(+date)?date.toLocaleTimeString(lang)+' · ':'',events[entry.action]?t(...events[entry.action]):t('Session update','تحديث الجلسة'),entry.detail?.reason?' · '+entry.detail.reason:''));}
  audit.append(log);hostPanel.append(audit);return hostPanel;
 }
 function personal(){
  const r=state.personal_results;if(!r)return null;
  const summary=section(t('Your results','نتائجك'),metrics([[t('Score','النقاط'),n(r.score)],[t('Rank','المركز'),r.rank==null?null:n(r.rank)],[t('Correct','صحيحة'),n(r.correct)],[t('Incorrect','خاطئة'),n(r.incorrect)],[t('Unanswered','دون إجابة'),n(r.unanswered)],[t('Accuracy','الدقة'),n(r.accuracy)+'%'],[t('Mean time','متوسط الوقت'),r.average_ms==null?'—':n(r.average_ms/1000)+' '+t('s','ث')],[t('Fastest correct','أسرع إجابة صحيحة'),r.fastest_correct_ms==null?'—':n(r.fastest_correct_ms/1000)+' '+t('s','ث')],[t('Longest streak','أطول سلسلة'),n(r.longest_streak)]]));
  if(r.performance?.length){const details=node('details','lq-fold',node('summary','',t('Your questions','أسئلتك')));for(const x of r.performance){details.append(node('p','',n(x.seq)+'. ',dirText(bilingual(x.question,settings().language||lang)),' · ',x.answer==null?t('Unanswered','دون إجابة'):x.correct?t('Correct','صحيحة'):t('Incorrect','خاطئة'),' · '+n(x.points)+' '+t('pts','نقطة')));}summary.append(details);}
  return summary;
 }
 function render(){
  if(!alive()||!state)return;
  const opened=new Set([...content.querySelectorAll('details[open]')].map(x=>x.firstElementChild?.textContent+'|'+(x.closest('.lq-member')?.querySelector('bdi')?.textContent||'')));
  const focused=content.contains(document.activeElement)?document.activeElement.getAttribute('aria-label')||document.activeElement.textContent:null;
  clock=lock=null;
  area.dataset.phase=state.phase;area.dataset.motion=String(settings().animations!==false&&ctx.settings?.animations!==false);
  const info=node('div','',node('p','ar-kicker',label()+' · '+(host?t('Host','المضيف'):watch?t('Spectator','الجمهور'):t('Participant','المشارك'))+' · '+code),dirText(state.name,'h1'));
  const tools=node('div','ar-tools',net,action(t('Display & sound','الشاشة والصوت'),prefs));
  if(watch){
      const toggle=action(area.dataset.tv==='on'?t('Standard display','العرض العادي'):t('TV presentation','عرض التلفاز'),()=>{area.dataset.tv=area.dataset.tv==='on'?'off':'on';render();});
      toggle.setAttribute('aria-pressed',String(area.dataset.tv==='on'));tools.append(toggle);
    }
  if(screen)tools.append(action(screen.active()?t('Exit fullscreen','إنهاء ملء الشاشة'):t('Fullscreen','ملء الشاشة'),async()=>{await screen.toggle();render();}));
  if(watch&&['leaderboard','completed'].includes(state.phase)&&state.leaderboard?.length){
   tools.prepend(action(fullRanks?t('Show highlights','عرض أبرز النتائج'):t('Full standings','الترتيب الكامل'),()=>{fullRanks=!fullRanks;render();}));
  }
  if(host){
   tools.append(action(t('Join QR','رمز الانضمام'),()=>share(t('Participant invitation','دعوة المشارك'),urlFor('play'))));
   if(settings().spectators!==false)tools.append(action(t('Spectator QR','رمز الجمهور'),()=>share(t('Spectator invitation','دعوة الجمهور'),urlFor('watch'))),action(t('Spectator screen','شاشة الجمهور'),()=>window.open(urlFor('watch'),'_blank','noopener,noreferrer')));
  }
  const top=node('header','ar-top',info,watch?node('details','screen-tools',node('summary','',t('Display controls','أدوات العرض')),tools):tools);
  const main=node('div','lq-sections'),layout=node('div','lq-shell'+(host?' lq-host-layout':''),main);
  const me=own(state);
  if(play&&me)main.append(withColor(node('div','lq-member',basic?null:node('span','quiz-icon',me.icon),dirText(me.name),me.score!=null?badge(n(me.score)+' '+t('pts','نقطة')):null,me.rank!=null?badge(t('Rank ','المركز ')+n(me.rank)):null),me));
  switch(true){
   case watch&&fullRanks:main.append(rankList(state.leaderboard||[],phaseLabel('leaderboard')));break;
   case play&&!device:
    if(state.lobby_locked||!['lobby'].includes(state.phase)&&(!settings().lateJoin||['completed','cancelled'].includes(state.phase)))main.append(section(t('Joining closed','الانضمام مغلق'),node('p','',t('Existing players can return on their authorized device.','يمكن للمشاركين العودة باستخدام أجهزتهم المعتمدة.'))));
    else main.append(joinForm());
    break;
   case play&&me?.status==='pending': main.append(section(t('Waiting for host approval','بانتظار موافقة المضيف')));break;
   case play&&me?.status==='removed': main.append(section(t('Removed from this session','تمت إزالتك من الجلسة')));break;
   case state.phase==='lobby':main.append(lobby());break;
   case state.phase==='completed':
    {const winners=(state.leaderboard?.length?state.leaderboard:state.podium||[]).filter(x=>x.rank===1);
     if(winners.length)main.append(section(winners.length>1?t('Joint first place','تعادل في المركز الأول'):t('Winner','الفائز'),dirText(winners.map(x=>x.name).join(t(' and ',' و')),'h2','ar-prompt'),badge(n(winners[0].score)+' '+t('points','نقطة'))));}
    main.append(rankList(state.podium||[],phaseLabel('completed'),true));
    if(!watch&&state.leaderboard?.length)main.append(rankList(state.leaderboard,phaseLabel('leaderboard')));
    if(play&&state.personal_results)main.append(personal());
    if(!watch)main.append(node('div','ar-actions',action(t('Home','الرئيسية'),()=>ctx.go('')),action(t('Join another game','الانضمام إلى لعبة أخرى'),()=>ctx.go('join'))));break;
   case state.phase==='cancelled': main.append(section(phaseLabel(state.phase)));break;
   case state.phase==='leaderboard':
    main.append(rankList(watch?(state.leaderboard||[]).slice(0,5):state.leaderboard||[],watch?t('Top five','المراكز الخمسة الأولى'):phaseLabel('leaderboard')));break;
   default:
    main.append(gameplay());
    if(state.phase==='revealed'&&!watch)main.append(resultBlock());
  }
  if(host){
   const panel=controls(),ops=panel.querySelector('.ar-actions');
   if(ops)main.prepend(node('section','host-bar',node('strong','',phaseLabel(state.phase)),ops));
   layout.append(panel);
  }
  content.replaceChildren(top,layout);screen?.queue();liveNet();
  for(const d of content.querySelectorAll('details'))if(opened.has(d.firstElementChild?.textContent+'|'+(d.closest('.lq-member')?.querySelector('bdi')?.textContent||'')))d.open=true;
  if(focused&&!modal?.open){const b=[...content.querySelectorAll('button')].find(x=>!x.disabled&&(x.getAttribute('aria-label')||x.textContent)===focused);b?.focus({preventScroll:true});}
  const phase=phaseLabel(state.phase);if(announce.textContent!==phase)announce.textContent=phase;
  tick();
 }
 content.append(section(t('Connecting to quiz…','جارٍ الاتصال بالمسابقة…')));
 ctx.onRefreshReady?.(refresh);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){void refresh();schedule();}},{signal:scope.signal});
 window.addEventListener('online',()=>{void refresh();schedule();},{signal:scope.signal});
 window.addEventListener('offline',()=>{failed=true;liveNet();tick();},{signal:scope.signal});
 if(ticket){try{await identify('live_redeem',{p_code:code,p_ticket:ticket});}catch(err){report(err);}}
 await refresh();if(alive()){timer=setInterval(tick,250);schedule();}
 return stop;
}

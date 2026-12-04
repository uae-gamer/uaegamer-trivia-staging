import {node} from './arena-tools.js';

const drafts=new Map();
const tr=(ctx,values)=>ctx.t(...values);
function option(value,label){const o=document.createElement('option');o.value=value;o.textContent=label;return o;}
function control(label,el){const wrapper=node('label','',node('span','',label),el);return wrapper;}
function action(label,fn,kind=''){const b=node('button',kind,label);b.type='button';b.onclick=fn;return b;}
function section(heading){return node('section','panel stack',node('h2','',heading));}
const terms={
 individual:['Individuals','أفراد'],team:['Teams','فرق'],random:['Random draw','سحب عشوائي'],manual:['Manager chooses','اختيار المدير'],
 classic:['Accuracy and speed','الدقة والسرعة'],accuracy:['Accuracy only','الدقة فقط'],custom:['Custom scoring','نقاط مخصصة'],
 full:['Question and answers','السؤال والخيارات'],shared:['Shared screen','شاشة مشتركة'],lock:['Select, then lock','اختيار ثم تثبيت'],instant:['Instant submission','إجابة فورية'],
 easy:['Easy','سهل'],medium:['Medium','متوسط'],hard:['Hard','صعب'],mcq:['Multiple choice','اختيار متعدد'],yesno:['Yes or no','نعم أو لا'],
 en:['English','English'],ar:['العربية','العربية']
};

export async function mountLiveBuilder(ctx){
 const {root,rpc,t,lang,go,signal}=ctx;
 const [catalog,templates,cfg]=await Promise.all([rpc('trivia_catalog'),rpc('live_templates',{p_action:'list'}),rpc('live_builder_defaults')]);
 if(signal?.aborted)return;
 const uid=ctx.user?.id||''; let d=drafts.get(uid);
 if(!d){d={name:ctx.sessionName?.('live')||t('Individual Fast','فردية سريعة'),settings:{...cfg.defaults,language:lang},plan:[],step:0,template:null,revision:null,shared:false};drafts.set(uid,d);}
 let cards=templates, search='', offset=0, listing=[], token=0, busy=false;
 const nameOf=q=>lang==='ar'?q.ar||q.en:q.en||q.ar;
 const display=v=>terms[v]?tr(ctx,terms[v]):String(v);
 const errorText=e=>{
  const s=String(e?.message||e);
  const pairs=[
   ['CAPACITY',['Too few eligible unique questions. Broaden filters or lower the question count.','لا يكفي عدد الأسئلة الفريدة. وسّع الاختيارات أو قلّل عدد الأسئلة.']],
   ['PLAN',['Check the question selection, order, duration and multiplier.','تحقق من اختيار الأسئلة وترتيبها ومدتها ومعامل نقاطها.']],
   ['LIMIT',['A value exceeds the administrator’s limits.','إحدى القيم تتجاوز حدود المسؤول.']],
   ['STALE',['This template changed elsewhere. Reopen it and try again.','عُدّل القالب من جهاز آخر. افتحه مجدداً.']],
   ['DENIED',['Access denied. Check the selected banks and template visibility.','تعذّر الوصول. تحقق من صلاحية البنوك وخصوصية القالب.']],
   ['DISABLED',['New Individual Fast sessions are disabled.','إنشاء جلسات فردية سريعة معطّل.']],
   ['NAME',['Enter a name of 1 to 100 characters.','أدخل اسماً من حرف واحد إلى ١٠٠ حرف.']]];
  return pairs.find(([key])=>s.includes(key))?.[1]?.[lang==='ar'?1:0]||t('Could not complete this action. Review the configuration and try again.','تعذّر تنفيذ العملية. راجع الإعدادات وحاول مجدداً.');
 };
 let notice;
 async function run(fn){
  if(busy||signal?.aborted)return;busy=true;
  root.setAttribute('aria-busy','true');
  try{await fn();}catch(err){if(notice?.isConnected)notice.textContent=errorText(err);}
  finally{busy=false;root.removeAttribute('aria-busy');}
 }
 function btn(en,ar,fn,cl=''){return action(t(en,ar),()=>run(fn),cl);}
 function field(key,en,ar,values,bounds){
  const s=d.settings,label=t(en,ar);let el;
  if(values){
   el=document.createElement('select');values.forEach(v=>el.append(option(v,display(v))));
   el.value=s[key];el.onchange=()=>{s[key]=el.value;if(key==='scoring')s.speedTiebreak=el.value!=='accuracy';render();};
  }else if(typeof s[key]==='boolean'){
   el=document.createElement('input');el.type='checkbox';el.checked=s[key];el.onchange=()=>{s[key]=el.checked;render();};
   return node('label','live-check',el,node('span','',label));
  }else{
   el=document.createElement('input');el.type='number';el.step='1';el.min=bounds?.[0]??0;el.max=bounds?.[1]??100000;
   el.required=true;el.value=s[key];el.oninput=()=>{s[key]=el.value===''?null:Number(el.value);};
  }
  return control(label,el);
 }
 function multi(key,en,ar,choices){
  const list=node('details','');list.append(node('summary','',t(en,ar)));
  const grid=node('div','form-grid');const selected=new Set(d.settings[key]);
  for(const [id,label] of choices){
   const b=document.createElement('input');b.type='checkbox';b.checked=selected.has(id);
   b.onchange=()=>{if(b.checked)selected.add(id);else selected.delete(id);d.settings[key]=[...selected];offset=0;listing=[];token++;};
   grid.append(node('label','live-check',b,node('span','',label)));
  }list.append(grid);return list;
 }
 async function refreshTemplates(){cards=await rpc('live_templates',{p_action:'list'});}
 async function loadTemplate(id,duplicate=false){
  const obj=await rpc('live_templates',{p_action:'get',p_data:{id}});
  Object.assign(d,{name:obj.name,settings:{...cfg.defaults,...obj.settings},plan:obj.plan,step:0,template:duplicate?null:obj.id,revision:obj.revision,shared:!duplicate&&obj.shared});
  if(duplicate)d.name=(d.name+' '+t('(copy)','(نسخة)')).slice(0,100);
  listing=[];render();
 }
 function templateShelf(){
  const shelf=node('details','panel',node('summary','',t('Reusable quiz templates','قوالب المسابقات')));
  for(const c of cards){
   const entry=node('article','row',node('strong','',c.name),node('span','muted',t('Uses','مرات الاستخدام')+' '+c.uses));
   entry.append(btn('Open','فتح',()=>loadTemplate(c.id)),btn('Duplicate','نسخ',()=>loadTemplate(c.id,true)));
   if(c.owned||ctx.profile?.role==='admin')entry.append(btn('Archive','أرشفة',async()=>{
    if(!confirm(t('Archive this template?','هل تريد أرشفة القالب؟')))return;
    await rpc('live_templates',{p_action:'archive',p_data:{id:c.id,revision:c.revision}});
    if(d.template===c.id)d.template=null;
    await refreshTemplates();render();
   },'danger'));
   shelf.append(entry);
  }
  if(!cards.length)shelf.append(node('p','muted',t('Saved templates will appear here.','ستظهر القوالب المحفوظة هنا.')));
  return shelf;
 }

 function basics(){
  const s=d.settings,c=cfg.limits;const box=section(t('Session setup','إعداد الجلسة'));
  const title=document.createElement('input');title.maxLength=100;title.required=true;title.value=d.name;title.oninput=()=>d.name=title.value;
  box.append(control(t('Session name','اسم الجلسة'),title));
  const grid=node('div','form-grid');
  grid.append(field('participation','Participation','المشاركة',['individual','team']),field('language','Question language','لغة الأسئلة',['en','ar']),
   field('minimum','Minimum entrants','أدنى عدد مشاركين',null,[c.minPlayers,c.maxPlayers]),field('maximum','Room capacity','سعة الجلسة',null,[c.minPlayers,c.maxPlayers]),
   field('duration','Answer time (seconds)','مهلة الإجابة بالثواني',null,[c.minDuration,c.maxDuration]),field('intro','Introduction (seconds)','العد التمهيدي بالثواني',null,[0,30]),
   field('display','Player display','عرض المشاركين',['full','shared']),field('submission','Answer submission','تثبيت الإجابة',['manual','instant']));
  if(c.allowLate)grid.append(field('lateJoin','Allow late entry from the next question','السماح بالانضمام من السؤال التالي'));
  if(c.allowSpectators)grid.append(field('spectators','Allow spectators','السماح بالجمهور'));
  for(const [key,en,ar] of [['approval','Approve each entrant','قبول كل مشارك يدوياً'],['moderation','Moderate nicknames','مراجعة الأسماء'],['allowChange','Allow changes before locking','السماح بتغيير الاختيار قبل التثبيت'],['allClose','Close when everyone locks','إغلاق السؤال عند اكتمال الإجابات'],['sound','Sound effects','المؤثرات الصوتية'],['animations','Animations','الحركة المرئية']])grid.append(field(key,en,ar));
  box.append(grid);return box;
 }

 function rules(){
  const c=cfg.limits,s=d.settings,box=section(t('Scoring and presentation','النقاط والعرض')),g=node('div','form-grid');
  g.append(field('scoring','Scoring method','طريقة الاحتساب',c.allowCustom?['classic','accuracy','custom']:['classic','accuracy']),
   field('points','Points per correct answer','نقاط الإجابة الصحيحة',null,[1,c.maxPoints]));
  if(s.scoring==='custom')g.append(field('customSpeed','Weight by answering speed','احتساب سرعة الإجابة'),
   field('minPoints','Minimum correct points','الحد الأدنى لنقاط الإجابة الصحيحة',null,[0,s.points]),
   field('wrong','Incorrect answer points','نقاط الإجابة الخاطئة',null,[c.allowNegative?-s.points:0,s.points]),field('unanswered','Unanswered points','نقاط غياب الإجابة',null,[c.allowNegative?-s.points:0,s.points]));
  if(c.allowStreak)g.append(field('streak','Enable answer streak bonuses','مكافآت الإجابات الصحيحة المتتالية'));
  if(s.streak)g.append(field('streakStart','Streak threshold','بداية السلسلة',null,[1,100]),field('streakBonus','Streak bonus points','نقاط مكافأة السلسلة',null,[0,10000]),field('streakCap','Maximum streak bonus','سقف مكافأة السلسلة',null,[0,100000]),field('streakGrowing','Increase bonus per consecutive answer','زيادة المكافأة بتتابع الإجابات'));
  g.append(field('speedTiebreak','Use speed to break score ties','الاحتكام إلى السرعة عند التعادل'),field('uniqueWinner','Offer a final tie-break question','إتاحة سؤال فاصل للصدارة'));
  if(c.showBoard)g.append(field('showBoard','Display the leaderboard','عرض لوحة الترتيب'));
  if(s.showBoard){
   g.append(field('leaderboard','Leaderboard frequency','تكرار عرض الترتيب',['each','interval','manual','final']),
    field('boardSize','Public leaderboard size','عدد المراكز المعلنة',null,[1,c.maxPlayers]),
    field('podiumSize','Podium places','مراكز منصة التتويج',null,[1,10]));
   if(s.leaderboard==='interval')g.append(field('boardEvery','Show after this many questions','عدد الأسئلة بين عرضين',null,[1,100]));
   for(const [k,en,ar] of [['fullBoard','Players see full rankings','عرض الترتيب الكامل للمشاركين'],['personalRank','Show own rank','عرض ترتيب المشارك لنفسه'],['showMovement','Show rank movement','عرض تغير المراكز'],['showGap','Show gaps in points','عرض فوارق النقاط'],['showAvatars','Show avatars on rankings','عرض الصور الرمزية']])g.append(field(k,en,ar));
  }
  if(c.allowAuto){
   g.append(field('autoReveal','Reveal automatically after closure','كشف الإجابة تلقائياً بعد الإغلاق'),field('autoNext','Advance automatically','الانتقال تلقائياً'));
   if(s.autoReveal||s.autoNext)g.append(field('revealDelay','Reveal delay (s)','تأخير الكشف (ث)',null,[0,120]),field('boardDelay','Leaderboard delay (s)','تأخير الترتيب (ث)',null,[0,120]),field('nextDelay','Next question delay (s)','تأخير السؤال التالي (ث)',null,[0,120]));
  }
  box.append(g);return box;
 }

 function planRow(q,i){
  const box=node('article','panel stack',node('strong','',(i+1)+'. '+(nameOf(q)||t('Unavailable question','سؤال غير متاح'))));
  const up=btn('Move up','لأعلى',()=>{[d.plan[i-1],d.plan[i]]=[q,d.plan[i-1]];render();});up.disabled=!i;
  const dn=btn('Move down','لأسفل',()=>{[d.plan[i+1],d.plan[i]]=[q,d.plan[i+1]];render();});dn.disabled=i===d.plan.length-1;
  const time=document.createElement('input');time.type='number';time.min=cfg.limits.minDuration;time.max=cfg.limits.maxDuration;time.placeholder=d.settings.duration;time.value=q.duration??'';time.oninput=()=>q.duration=time.value?Number(time.value):null;
  const row=node('div','actions',up,dn,btn('Remove','إزالة',()=>{d.plan.splice(i,1);render();},'danger'),control(t('Time override (s)','تخصيص المهلة (ث)'),time));
  if(d.settings.doubles){const double=document.createElement('input');double.type='checkbox';double.checked=q.multiplier===2;double.onchange=()=>q.multiplier=double.checked?2:1;row.append(control(t('Double points','مضاعفة النقاط'),double));}
  box.append(row);return box;
 }
 function questions(){
  const s=d.settings,c=cfg.limits;
  const box=section(t('Question selection','اختيار الأسئلة'));
  const bankList=[...new Map(catalog.map(x=>[x.bank_id,x.bank])).entries()];
  const categories=[...new Map(catalog.map(x=>[x.category,lang==='ar'?x.category_ar:x.category])).entries()];
  box.append(field('selection','Quiz preparation','إعداد الأسئلة',['random','manual']),
   node('p','muted',t('No bank selected uses public banks. Select private banks explicitly.','اترك البنوك فارغة للأسئلة العامة. اختر البنك الخاص صراحةً لاستخدامه.')),
   multi('banks','Question banks','بنوك الأسئلة',bankList),multi('categories','Categories','الفئات',categories),
   multi('difficulties','Difficulty levels','مستويات الصعوبة',['easy','medium','hard'].map(x=>[x,display(x)])),
   multi('types','Question types','أنواع الأسئلة',['mcq','yesno'].map(x=>[x,display(x)])));
  const grid=node('div','form-grid',field('shuffleOptions','Shuffle options once for everyone','خلط موحّد للخيارات لكل المشاركين'));
  if(c.allowMultipliers)grid.append(field('doubles','Allow double-point questions','تفعيل أسئلة مضاعفة النقاط'));
  if(s.selection==='random'){
   grid.append(field('questions','Number of questions','عدد الأسئلة',null,[1,c.maxQuestions]),field('balanced','Balance categories','موازنة الفئات'),
    field('balanceDifficulty','Balance difficulty levels','موازنة مستويات الصعوبة'),field('shuffleQuestions','Randomize presentation order','خلط ترتيب العرض'));
   box.append(grid);
   if(s.doubles){
    const inp=document.createElement('input');inp.value=s.doubleAt.join(', ');inp.placeholder='2, 5';inp.oninput=()=>s.doubleAt=[...new Set(inp.value.split(/[,،\s]+/).filter(Boolean).map(Number))];
    box.append(control(t('Double points on question numbers','مضاعفة النقاط للأسئلة ذات الأرقام'),inp));
   }
   return box;
  }
  box.append(grid);
  const inp=document.createElement('input');inp.type='search';inp.value=search;inp.oninput=()=>search=inp.value;
  async function find(at){const id=++token;const data=await rpc('live_questions',{p_filters:s,p_search:search.trim(),p_offset:at});
   if(id!==token||signal?.aborted)return;listing=data;offset=at;render();}
  const findBtn=btn('Search questions','بحث عن الأسئلة',()=>find(0));inp.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();findBtn.click();}};
  box.append(control(t('Find a question','ابحث عن سؤال'),inp),findBtn);
  const matches=node('div','stack');
  for(const q of listing){
   const details=node('details','panel',node('summary','',nameOf(q)));
   const opts=node('ul');for(const o of q.options||[])opts.append(node('li','',nameOf(o)));
   const add=btn('Add question','إضافة السؤال',()=>{d.plan.push({...q,bankDuration:q.duration,duration:null,multiplier:1});render();},'primary');
   add.disabled=d.plan.length>=c.maxQuestions||d.plan.some(x=>x.id===q.id);details.append(opts,add);matches.append(details);
  }
  const prev=btn('Previous results','النتائج السابقة',()=>find(Math.max(0,offset-25)));prev.disabled=!offset;
  const next=btn('More results','مزيد من النتائج',()=>find(offset+25));next.disabled=listing.length<25;
  box.append(matches,node('div','actions',prev,next),node('h3','',t('Prepared quiz','الأسئلة المختارة')+' ('+d.plan.length+')'));
  d.plan.forEach((q,i)=>box.append(planRow(q,i)));return box;
 }
 function payload(){
  const s={...d.settings};
  if(s.scoring!=='custom'){s.wrong=0;s.unanswered=0;}
  if(!s.doubles)s.doubleAt=[];
  if(s.selection==='manual'){s.questions=d.plan.length;s.doubleAt=[];}
  const plan=s.selection==='manual'?d.plan.map(q=>({id:q.id,duration:q.duration||null,multiplier:s.doubles?(q.multiplier||1):1})):[];
  return {settings:s,plan};
 }
 function review(){
  const b=section(t('Review and launch','المراجعة وفتح الجلسة')),s=d.settings,{settings,plan}=payload();
  const secs=s.selection==='manual'?d.plan.reduce((v,q)=>v+Number(q.duration||q.bankDuration||s.duration)+s.intro,0):s.questions*(s.duration+s.intro);
  b.append(node('h3','',d.name||t('Unnamed quiz','مسابقة بلا اسم')),node('p','',t('Questions','الأسئلة')+' '+settings.questions+' · '+t('Approximate answering and introduction time','مدة الإجابة والتقديم التقريبية')+' '+Math.ceil(secs/60)+' '+t('min','دقيقة')),
   node('p','muted',[display(s.participation),display(s.scoring),display(s.display)].join(' · ')));
  if(d.template&&d.plan.length&&s.selection==='manual')b.append(node('p','muted',d.plan.map(nameOf).join(' · ')));
  if(ctx.profile?.role==='admin'){
   const share=document.createElement('input');share.type='checkbox';share.checked=d.shared;share.onchange=()=>d.shared=share.checked;b.append(control(t('Make template available to all managers','إتاحة القالب لجميع المديرين'),share));
  }
  const active=cards.find(c=>c.id===d.template);
  const canEdit=!active||active.owned||(active.shared&&ctx.profile?.role==='admin');
  b.append(btn(canEdit?'Save template':'Save personal copy',canEdit?'حفظ القالب':'حفظ نسخة خاصة',async()=>{
   const res=await rpc('live_templates',{p_action:'save',p_data:{id:canEdit?d.template:null,revision:d.revision,name:d.name.trim(),settings,plan,shared:canEdit&&d.shared}});
   d.template=res.id;d.revision=res.revision;await refreshTemplates();render();notice.textContent=t('Template saved.','تم حفظ القالب.');
  }),btn('Open quiz lobby','فتح ردهة المسابقة',async()=>{
   const res=await rpc('live_create',{p_name:d.name.trim(),p_settings:settings,p_plan:plan,p_template:d.template});drafts.delete(uid);go('live-host/'+res.code);
  },'primary'));return b;
 }
 function render(){
  if(signal?.aborted)return;
  const sections=[basics,questions,rules,review];
  const title=lang==='ar'?(cfg.limits.nameAr||'فردية سريعة'):(cfg.limits.nameEn||'Individual Fast');
  const shell=node('section','stack',node('h1','',title),templateShelf(),node('p','muted',t('Step','الخطوة')+' '+(d.step+1)+' / 4'));
  const body=sections[d.step]();
  const back=btn('Back','السابق',()=>{d.step--;render();});back.disabled=!d.step;
  const nav=node('div','actions',back);if(d.step<3)nav.append(btn('Continue','متابعة',()=>{
   for(const el of body.querySelectorAll('input,select')){if(!el.reportValidity())return;}
   if(d.step===0&&!d.name.trim())throw Error('BAD_NAME');
   if(d.step===1&&d.settings.selection==='manual'&&!d.plan.length)throw Error('BAD_PLAN');
   d.step++;render();
  },'primary'));
  notice=node('p','feedback');notice.setAttribute('role','status');shell.append(body,notice,nav);root.replaceChildren(shell);
 }
 Object.assign(terms,{manual:['Manual','يدوي'],each:['Every question','بعد كل سؤال'],interval:['Every few questions','بعد عدد محدد من الأسئلة'],final:['Only at the end','في النهاية فقط']});
 render();
}

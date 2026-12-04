// Prefer the available color farthest from its closest occupied neighbor.
function distinctColor(available,used){
 const channels=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
 const occupied=used.filter(c=>/^#[0-9a-f]{6}$/i.test(c)).map(channels);
 if(!occupied.length)return available[0];
 function distance(color){
  const [r,g,b]=channels(color);
  return Math.min(...occupied.map(([x,y,z])=>{
   const red=(r+x)/512;
   return (2+red)*(r-x)**2+4*(g-y)**2+(3-red)*(b-z)**2;
  }));
 }
 return available.reduce((best,c)=>!best||distance(c)>distance(best)?c:best,null);
}
function suggestedTeams(count){
 const assigned=[];
 while(assigned.length<count&&assigned.length<palette.length)assigned.push(distinctColor(palette.filter(c=>!assigned.includes(c)),assigned));
 return assigned;
}
// The popup is rendered in the page so native option rendering cannot erase identity colors.
customElements.define('game-color-picker',class extends HTMLElement {
 connectedCallback(){
  const select=this.querySelector('select');
  if(!select||this.querySelector('details'))return;
  if(select.dataset.suggest==='true'){
   const options=Array.from(select.options);
   select.value=distinctColor(options.filter(o=>!o.disabled).map(o=>o.value),options.filter(o=>o.disabled).map(o=>o.value))||'';
  }
  const details=document.createElement('details'),summary=document.createElement('summary');
  const grid=document.createElement('div');grid.className='identity-colors';
  const label=select.getAttribute('aria-label')||'';
  function swatch(color){
   const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
   svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
   const circle=document.createElementNS(svg.namespaceURI,'circle');
   circle.setAttribute('cx','12');circle.setAttribute('cy','12');circle.setAttribute('r','10');
   circle.setAttribute('fill',color);circle.setAttribute('stroke','currentColor');svg.append(circle);return svg;
  }
  const update=()=>{
   const option=select.selectedOptions[0];
   summary.replaceChildren();
   if(option)summary.append(swatch(option.value),String(option.index+1));
   else summary.textContent=label;
   summary.setAttribute('aria-label',[label,option?.textContent].filter(Boolean).join(' · '));
  };
  function populate(){
   if(!details.open)return;
   grid.replaceChildren();
   for(const option of select.options){
    const button=document.createElement('button');button.type='button';button.disabled=option.disabled;
    button.setAttribute('aria-pressed',String(option.selected));button.setAttribute('aria-label',option.textContent);
    button.title=option.textContent;button.append(swatch(option.value),String(option.index+1));
    button.onclick=()=>{
     select.value=option.value;details.open=false;update();summary.focus();
     select.dispatchEvent(new Event('input',{bubbles:true}));select.dispatchEvent(new Event('change',{bubbles:true}));
    };
    grid.append(button);
   }
  }
  details.addEventListener('toggle',populate);
  details.addEventListener('keydown',e=>{if(e.key==='Escape'){details.open=false;summary.focus();e.stopPropagation();}});
  select.addEventListener('change',update);select.hidden=true;
  details.append(summary,grid);this.append(details);update();
 }
});
const root=document.querySelector('#content'), head=document.querySelector('#masthead'), foot=document.querySelector('#foot');
const defaults={siteName:'UAEGamer',siteNameAr:'يو أي إي جيمر',logoMode:'text',defaultLanguage:'en',defaultDuration:60,defaultQuestions:5,minTeams:2,maxTeams:32,registrationOpen:true,allowSpectators:true,privateBanks:true,sound:true,animations:true};
let settings={...defaults,...window.triviaSavedAppearance}, lang=localStorage.getItem('trivia:language')||'en', theme=localStorage.getItem('trivia:theme')||'dark', sdk=null,user=null,profile=null,serial=0,controller=null,cleanup=null,activeRoute='',recovery=false;
const t=(en,ar)=>lang==='ar'?ar:en;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const btn=(en,ar,attrs='',cl='')=>'<button type="button" class="'+cl+'" '+attrs+'>'+esc(t(en,ar))+'</button>';
const nav=(route,en,ar,cl='')=>btn(en,ar,'data-go="'+esc(route)+'"',cl);
const go=route=>{const h='#/'+route;if(location.hash===h)render();else location.hash=h;};
const msg=(form,value)=>{const node=form.querySelector('[role=status]');if(node)node.textContent=value;};
const status='<p role="status" aria-live="polite" class="feedback"></p>';
const field=(name,label,ar,type='text',attrs='')=>'<label>'+esc(t(label,ar))+'<input name="'+name+'" type="'+type+'" '+attrs+'></label>';
const title=(en,ar,desc='',ad='')=>'<div class="title-block"><h1>'+esc(t(en,ar))+'</h1>'+(desc?'<p class="lead">'+esc(t(desc,ad))+'</p>':'')+'</div>';
const http=value=>{try{const url=new URL(value);return url.protocol==='https:'?url.href:'';}catch{return '';}};
const err=e=>{const s=String(e?.message||e||'');const patterns=[[/Invalid login credentials/i,'Check your email and password.','تحقق من البريد الإلكتروني وكلمة المرور.'],[/Email not confirmed/i,'Verify your email before signing in.','فعّل بريدك الإلكتروني قبل تسجيل الدخول.'],[/rate limit|too many/i,'Too many attempts. Try again later.','محاولات كثيرة. حاول لاحقاً.'],[/fetch|network/i,'Connection interrupted. Please try again.','انقطع الاتصال. حاول مرة أخرى.']];for(const [p,en,ar] of patterns)if(p.test(s))return t(en,ar);return lang==='ar'?('تعذّر إكمال العملية. '+s):s;};
async function rpc(name,args={}){if(!sdk)throw Error(t('Connect a staging Supabase project to use this feature.','يلزم ربط مشروع Supabase تجريبي لاستخدام هذه الميزة.'));const {data,error}=await sdk.rpc(name,args);if(error)throw error;return data;}
function applyAppearance(){
 const page=document.documentElement;
 const emoji=['quiz-color','quiz-mono'].includes(settings.design);
 page.dataset.emoji=emoji?settings.design:'';
 const basic=emoji||settings.design==='basic', uae=!basic&&settings.design!=='classic';
 page.dataset.logoSize=['small','medium'].includes(settings.logoSize)?settings.logoSize:'large';
 page.dataset.design=basic?'basic':uae?'uae':'classic';
 const scale=Math.max(70,Math.min(150,Number(settings.fontScale)||100));
 page.style.fontSize=scale+'%';page.style.setProperty('--font-scale',String(scale/100));
 page.dataset.flag=String(!emoji && basic && settings.basicFlag===true);
 try{localStorage.setItem('trivia:appearance:'+location.pathname,JSON.stringify({siteName:settings.siteName,siteNameAr:settings.siteNameAr,lang,design:emoji?settings.design:page.dataset.design,theme,basicFlag:settings.basicFlag===true,primaryColor:settings.primaryColor,fontScale:scale}));}catch{}
 page.style.removeProperty('--primary');
 if(!uae&&/^#[\da-f]{6}$/i.test(settings.primaryColor||''))page.style.setProperty('--primary',settings.primaryColor);
 const latin=settings.fontFamily;
 if(latin&&/^[A-Za-z ,'-]{2,80}$/.test(latin))page.style.setProperty('--latin-font',latin+',Tahoma,Arial,sans-serif');
 else page.style.removeProperty('--latin-font');
 const icon=http(settings.favicon)||'data:,';
 const link=document.querySelector('link[rel=icon]');link.removeAttribute('type');link.href=icon;
 document.querySelector('meta[name=theme-color]').content=emoji?getComputedStyle(page).getPropertyValue(theme==='light'?'--quiz-light':'--quiz-dark').trim():basic?(theme==='light'?'#efeeeb':'#141414'):uae?(theme==='light'?'#f2f6f3':'#101a17'):(theme==='light'?'#f2f3fa':'#0c1022');
}
function chrome(route){
 applyAppearance();
 document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr';document.documentElement.dataset.theme=theme;
 document.title=t(settings.siteName||defaults.siteName,settings.siteNameAr||defaults.siteNameAr);
 document.querySelector('.skip').textContent=t('Skip to content','الانتقال إلى المحتوى');
 const description=settings[lang==='ar'?'descriptionAr':'description'];if(description)document.querySelector('meta[name=description]').content=description;
 document.documentElement.classList.toggle('motion-off',settings.animations===false);
 const brand=esc(document.title);
 const logo=settings.logoMode==='image'?http(settings.logo):'';
 const destination=(path,en,ar)=>{
  const selected=route===path;
  return btn(en,ar,'data-go="'+path+'"'+(selected?' aria-current="page"':''),selected?'current':'');
 };
 const mainNav=[destination('','Home','الرئيسية'),destination('dashboard','My games','ألعابي'),destination('profile','Profile','الملف الشخصي')];
 if(profile?.role==='admin')mainNav.push(destination('admin','Admin Portal','بوابة الإدارة'));
 mainNav.push(destination('settings','Settings','الإعدادات'));
 const branding=logo?'<div class="wordmark image-brand"><img alt="'+brand+'" width="3733" height="433" src="'+esc(logo)+'"><span hidden>'+brand+'</span></div>':
  '<button class="wordmark" data-go="" aria-label="'+brand+'"><span>'+brand+'</span></button>';
 head.innerHTML=branding+'<nav class="nav" aria-label="'+t('Main navigation','القائمة الرئيسية')+'">'+mainNav.join('')+'</nav>';
 const logoImage=head.querySelector('.wordmark img');
 if(logoImage)logoImage.onerror=()=>{logoImage.nextElementSibling.hidden=false;logoImage.remove();};
 foot.className='public-foot';
 const year=new Intl.DateTimeFormat(lang==='ar'?'ar-AE':'en-AE',{year:'numeric',calendar:'gregory',timeZone:'Asia/Dubai'}).format(new Date());
 foot.innerHTML='<nav aria-label="'+t('Footer navigation','روابط التذييل')+'">'+[
  destination('faq','FAQ','أسئلة شائعة'),destination('contact','Contact','تواصل معنا'),
  destination('terms','Terms','الشروط'),destination('privacy','Privacy','الخصوصية')
 ].join('')+'</nav><small class="copyright">© '+year+' '+brand+' · '+t('All rights reserved.','جميع الحقوق محفوظة.')+'</small>';
 document.body.classList.toggle('arena-route',/^(team|manager|watch|live-play|live-host|live-watch)\//.test(route));
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-go],[data-action]');if(!b)return;
 if(b.hasAttribute('data-go')){go(b.dataset.go);return;}
 if(b.dataset.action==='social'){const url=http(b.dataset.url);if(url)window.open(url,'_blank','noopener,noreferrer');}
 if(b.dataset.action==='contact'){const email=String(settings.contactEmail||'').trim();if(/^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(email))location.href='mailto:'+email;}
 if(b.dataset.action==='theme'||b.dataset.action==='lang'){
  if(b.dataset.action==='theme'){theme=b.dataset.value;localStorage.setItem('trivia:theme',theme);}
  else {lang=b.dataset.value;localStorage.setItem('trivia:language',lang);}
  render();root.querySelector('[data-action="'+b.dataset.action+'"][data-value="'+b.dataset.value+'"]')?.focus();
 }
});
document.querySelector('.skip').onclick=e=>{e.preventDefault();root.focus();};
function preferencesPage(){
 const group=(label,action,current,items)=>'<fieldset class="choice-set"><legend>'+label+'</legend><div class="actions">'+items.map(([value,name])=>
  btn(name,name,'data-action="'+action+'" data-value="'+value+'" aria-pressed="'+String(current===value)+'"')).join('')+'</div></fieldset>';
 root.innerHTML='<section class="narrow">'+title('Settings','الإعدادات')+'<div class="panel stack">'+
  group(t('Language','اللغة'),'lang',lang,[['en','English'],['ar','العربية']])+
  group(t('Appearance','المظهر'),'theme',theme,[['light',t('Light','فاتح')],['dark',t('Dark','داكن')]])+'</div></section>';
}
const resumeKey='trivia:return:'+location.pathname;
const validGame=/^(?:(?:watch|manager)\/[0-9A-F]{10}|team\/[0-9A-F]{10}\/[0-9a-f-]{36}|live-(?:host|play|watch)\/L[0-9A-F]{8})$/;
function rememberGame(route,state){
 if(!validGame.test(route))return;
 try{
  if(['completed','cancelled'].includes(state.phase)){
   if(JSON.parse(localStorage.getItem(resumeKey))?.route===route)localStorage.removeItem(resumeKey);
  }else localStorage.setItem(resumeKey,JSON.stringify({route,owner:/^(manager|live-host)\//.test(route)?user?.id:null}));
 }catch{}
}
async function showReturn(target){
 try{
  const saved=JSON.parse(localStorage.getItem(resumeKey));
  if(!saved||!validGame.test(saved.route)||(saved.owner&&saved.owner!==user?.id))return;
  const [view,code,team]=saved.route.split('/'),live=view.startsWith('live-');
  const device=view==='team'?localStorage.getItem('trivia:device:'+code+':'+team):view==='live-play'?localStorage.getItem('trivia:live:device:'+code):null;
  if((team||view==='live-play')&&!device)return;
  const s=await rpc(live?'live_state':'trivia_state',live?{p_code:code,p_view:view.slice(5),p_device:device}:{p_code:code,p_device:device});
  if(!s?.id||!target.isConnected||s.code!==code||team&&s.self!==team||view==='live-play'&&(!s.me||s.me.status==='removed')||/^(manager|live-host)$/.test(view)&&!s.manager)return;
  if(['completed','cancelled'].includes(s.phase)){rememberGame(saved.route,s);return;}
  target.insertAdjacentHTML('afterbegin',nav(saved.route,...(saved.owner?['Resume as host','استئناف كمضيف']:team||view==='live-play'?['Return as player','متابعة اللعب']:['Resume watching','متابعة المشاهدة']).map(label=>label+' · '+s.name),'primary'));
 }catch{}
}
function home(){
 const heading=settings[lang==='ar'?'homeTitleAr':'homeTitleEn'];
 const intro=settings[lang==='ar'?'homeTextAr':'homeTextEn'];
 root.innerHTML='<section class="hero"><div class="hero-copy"><h1>'+esc(heading||t('Who’s the trivia champion in your group?','من بطل المعلومات في جمعتكم؟'))+'</h1><p>'+esc(intro||t('Play on your phone. Follow your team or race the room on the big screen.','العب من هاتفك وتابع فريقك أو تسابق مع الجميع على الشاشة الكبيرة.'))+'</p><form class="stack game-entry">'+entryField()+save('Find game','البحث عن اللعبة')+status+'</form><div class="actions">'+nav('create','Host a game','استضف لعبة')+nav('how','How to play','طريقة اللعب')+'</div></div></section>';
 bindEntry(root.querySelector('form'),false);
 void showReturn(root.querySelector('.hero .actions'));
}
function formPage(en,ar,content,desc='',ad=''){root.innerHTML='<section class="narrow">'+title(en,ar,desc,ad)+'<form class="panel stack">'+content+status+'</form></section>';return root.querySelector('form');}
function submit(f,fn){f.onsubmit=async e=>{e.preventDefault();if(f.dataset.busy)return;f.dataset.busy='1';const b=f.querySelector('[type=submit]');if(b)b.disabled=true;msg(f,'');try{await fn(new FormData(f));}catch(error){msg(f,err(error));}finally{delete f.dataset.busy;if(b)b.disabled=false;}};}
const save=(en,ar)=>'<button type="submit" class="primary">'+t(en,ar)+'</button>';
function auth(route){
 const signup=route==='register',forgot=route==='recover',reset=route==='reset';
 if(signup&&!settings.registrationOpen){root.innerHTML=title('Registration is closed','التسجيل مغلق')+nav('login','Log in','تسجيل الدخول');return;}
 const d=signup?['Create manager account','إنشاء حساب مدير']:forgot?['Recover your account','استعادة الحساب']:reset?['Set a new password','تعيين كلمة مرور جديدة']:['Manager login','دخول مدير اللعبة'];
 const f=formPage(...d,(signup?field('name','Display name','الاسم الظاهر','text','required maxlength="80" autocomplete="name"'):'')+(reset?'':field('email','Email address','البريد الإلكتروني','email','required autocomplete="email"'))+(forgot?'':field('password',reset?'New password':'Password',reset?'كلمة مرور جديدة':'كلمة المرور','password','required '+(signup||reset?'minlength="8" autocomplete="new-password"':'autocomplete="current-password"')))+save(...(forgot?['Email reset link','إرسال رابط الاستعادة']:d))+'<div class="actions">'+(!signup&&!forgot&&!reset&&settings.registrationOpen?nav('register','Register','إنشاء حساب'):'')+(!forgot&&!signup&&!reset?nav('recover','Forgot password?','نسيت كلمة المرور؟'):'')+(signup||forgot?nav('login','Back to login','العودة للدخول'):'')+'</div>');
 submit(f,async v=>{if(!sdk)throw Error(t('Account services need a configured Supabase project.','تحتاج خدمات الحساب إلى ربط مشروع Supabase.'));let result;const email=String(v.get('email')||'').trim(),password=String(v.get('password')||''),base=location.origin+location.pathname;
 if(signup)result=await sdk.auth.signUp({email,password,options:{data:{name:v.get('name'),display_name:v.get('name')},emailRedirectTo:base}});
 else if(forgot)result=await sdk.auth.resetPasswordForEmail(email,{redirectTo:base+'?recovery=1'});
 else if(reset)result=await sdk.auth.updateUser({password});
 else result=await sdk.auth.signInWithPassword({email,password});if(result.error)throw result.error;
 if(forgot||signup&&!result.data.session){msg(f,t('Check your email for the next step.','راجع بريدك الإلكتروني لإكمال الخطوة التالية.'));return;}
 if(reset){recovery=false;history.replaceState(null,'',base+'#/dashboard');}
 await identity();go(sessionStorage.getItem('trivia:return')||'dashboard');sessionStorage.removeItem('trivia:return');
 });
}
async function identity(){if(!sdk){user=profile=null;return;}const result=await sdk.auth.getSession();user=result.data.session?.user||null;profile=user?await rpc('trivia_profile').catch(()=>null):null;}
function requireUser(route){
 if(user&&profile?.status&&profile.status!=='active'&&route!=='profile'){
 root.innerHTML='<section class="narrow">'+(profile.status==='pending'?title('Awaiting manager approval','بانتظار موافقة الإدارة','Your account is registered. You can open the dashboard once an administrator approves it.','تم تسجيل حسابك. يمكنك فتح لوحة التحكم بعد موافقة الإدارة.'):title('Account suspended','الحساب موقوف','Contact the site operator about reactivation.','تواصل مع مشغّل الموقع لإعادة التفعيل.'))+'<div class="actions">'+nav('profile','My profile','ملفي الشخصي')+nav('contact','Contact','تواصل معنا')+'</div></section>';return false;}
 if(user)return true;sessionStorage.setItem('trivia:return',route);auth('login');return false;}
function myProfile(){if(!requireUser('profile'))return;const f=formPage('My profile','ملفي الشخصي','<p>'+esc(user.email)+'</p>'+field('name','Display name','الاسم الظاهر','text','required maxlength="80" value="'+esc(profile?.name||user.user_metadata?.name||'')+'"')+'<p>'+t('Account status','حالة الحساب')+' · '+esc(profile?.status==='active'?t('Active','نشط'):phaseName(profile?.status||''))+'</p>'+save('Save changes','حفظ التغييرات')+'<div class="actions">'+nav('recover','Reset password','إعادة تعيين كلمة المرور')+btn('Log out','تسجيل الخروج','id="logout"','danger')+'</div>');submit(f,async v=>{profile=await rpc('trivia_profile',{p_name:String(v.get('name')).trim()});msg(f,t('Profile saved.','تم حفظ الملف الشخصي.'));});f.querySelector('#logout').onclick=async()=>{try{const {error}=await sdk.auth.signOut();if(error)throw error;draft=editing=null;user=profile=null;go('');}catch(e){msg(f,err(e));}};}
function modeInfo(){
 const cfg=settings.liveQuiz||{};
 return {
  knockout:{name:t('Teams Tournament','بطولة جماعية'),enabled:cfg.knockoutEnabled!==false},
  live:{name:t(cfg.nameEn||'Individual Fast',cfg.nameAr||'فردية سريعة'),enabled:cfg.liveEnabled!==false,
   description:t(cfg.descriptionEn||'Individuals or teams answer together and compete for a place on the podium.',cfg.descriptionAr||'يجيب الأفراد أو الفرق في الوقت نفسه ويتنافسون على مراكز منصة التتويج.')}
 };
}
function chooseMode(){
 const modes=modeInfo();
 const cards=[
  ['knockout','⚑',t('Teams take turns choosing questions. Winners advance through the bracket.','تتناوب الفرق على اختيار الأسئلة ويتأهل الفائزون إلى الدور التالي.'),'create-knockout'],
  ['live','✦',modes.live.description,'live-create']
 ];
 root.innerHTML='<section class="wide">'+title('Choose a game mode','اختر نمط اللعبة')+'<div class="form-grid">'+cards.map(([k,icon,desc,r])=>{
   const m=modes[k],name=esc(m.name);
   return '<article class="portal"><span class="marker" aria-hidden="true">'+(document.documentElement.dataset.emoji?(k==='knockout'?'🏆':'⚡'):icon)+'</span><h2>'+name+'</h2><p>'+esc(desc)+'</p>'+
    (m.enabled?nav('quick/'+k,'Quick setup','إعداد سريع','primary')+nav(r,'Customize','تخصيص'):'<span>'+t('New sessions disabled','إنشاء الجلسات متوقف')+'</span>')+'</article>';
 }).join('')+'</div></section>';
}
function sessionName(mode){
 const date=new Intl.DateTimeFormat(lang==='ar'?'ar-AE':'en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Dubai'}).format(new Date());
 return modeInfo()[mode].name+' · '+date;
}
async function quickSetup(mode){
 const live=mode==='live',info=modeInfo()[mode],view=serial;
 if(!info?.enabled)throw Error(t('This mode is unavailable.','هذا النمط غير متاح.'));
 const cfg=live?await rpc('live_builder_defaults'):null;
 if(view!==serial)return;
 const defaults=live?cfg.defaults:newWizard().rules;
 const f=formPage('Quick setup','إعداد سريع','<h2>'+esc(info.name)+'</h2>'+field('name','Session name','اسم الجلسة','text','required maxlength="100"')+
 '<label>'+t('Question language','لغة الأسئلة')+'<select name="language"><option value="ar">العربية</option><option value="en">English</option></select></label>'+
 (live?'':'<label>'+t('Team names, one per line','أسماء الفرق، فريق في كل سطر')+'<textarea name="teams" dir="auto" rows="4" required></textarea></label>')+
 '<p class="quick-summary" role="note"></p>'+save('Create lobby','إنشاء الردهة'));
 f.elements.name.value=sessionName(mode);f.elements.language.value=lang;
 const names=()=>live?[]:f.elements.teams.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 const summary=()=>{const n=names().length;f.querySelector('.quick-summary').textContent=live?
 t(defaults.questions+' questions · everyone answers together',defaults.questions+' أسئلة · يجيب الجميع معاً'):
 t(n+' teams · '+Math.max(0,n-1)+' matches · '+defaults.questions+' questions per team per match',n+' فرق · '+Math.max(0,n-1)+' مباريات · '+defaults.questions+' أسئلة لكل فريق في المباراة');};
 f.oninput=summary;summary();
 submit(f,async data=>{
 const gameName=String(data.get('name')).trim(),language=data.get('language'),teams=names();
 if(!gameName)throw Error(t('Enter a session name.','أدخل اسم الجلسة.'));
 if(!live&&(teams.length<settings.minTeams||teams.length>(settings.maxTeams||32)||teams.some(x=>x.length>60)||new Set(teams.map(x=>x.toLowerCase())).size!==teams.length))
 throw Error(t('Enter unique team names within the allowed team count.','أدخل أسماء فرق فريدة ضمن عدد الفرق المسموح.')+' ('+settings.minTeams+'–'+(settings.maxTeams||32)+')');
 const assigned=suggestedTeams(teams.length);
 const result=live?await rpc('live_create',{p_name:gameName,p_settings:{language,participation:'individual',questions:defaults.questions},p_plan:[],p_template:null}):
 await rpc('trivia_create',{p_name:gameName,p_teams:teams.map((name,i)=>({name,color:assigned[i]})),p_settings:{...defaults,language}});
 if(view===serial)go((live?'live-host/':'manager/')+result.code);
 });
}
function entryField(){
 return field('locator','Game code or invitation link','رمز اللعبة أو رابط الدعوة','text','required dir="auto" maxlength="1024" spellcheck="false" autocapitalize="off"');
}
function locate(route){
 const watch=route==='watch';
 const f=formPage(watch?'Watch a game':'Join a game',watch?'شاهد لعبة':'انضم إلى لعبة',entryField()+save('Find game','البحث عن اللعبة'));
 bindEntry(f,watch);
}
function bindEntry(f,watch){
 let attempt=0;
 f.addEventListener('input',()=>{attempt++;msg(f,'');});
 submit(f,async v=>{
  const current=++attempt;
  let code=String(v.get('locator')||'').trim();
  if(/^https?:/i.test(code)){
   const url=new URL(code),path=url.hash.replace(/^#\/?/,'');
   if(url.origin!==location.origin || url.pathname.replace(/\/$/,'')!==location.pathname.replace(/\/$/,''))throw Error(t('Use a link from this site.','استخدم رابطاً من هذا الموقع.'));
   if(!watch&&/^team\/[a-z\d_-]{3,32}\/[a-z\d-]{8,80}(\/[a-z\d_-]{8,250})?$/i.test(path)){go(path);return;}
   if(!watch&&/^live-play\/[a-z\d-]{3,32}(\/ticket\/[a-z\d_-]{8,250})?$/i.test(path)){go(path);return;}
   const match=/^(?:watch|live-watch)\/([a-z\d-]{3,32})$/i.exec(path);
   if(!match)throw Error(t('Use the session code or the correct invitation.','استخدم رمز الجلسة أو الدعوة المناسبة.'));
   go(path);return;
  }
  if(!/^[A-Z0-9-]{3,32}$/i.test(code))throw Error(t('Enter a valid session code.','أدخل رمز جلسة صالحاً.'));
  code=code.toUpperCase();
  const {mode}=await rpc('live_discover',{p_code:code});
  if(!['live','knockout'].includes(mode))throw Error(t('Session unavailable. Check the code with your host.','الجلسة غير متاحة. تحقق من الرمز مع مدير اللعبة.'));
  if(!f.isConnected||attempt!==current)return;
  if(watch){go((mode==='live'?'live-watch/':'watch/')+code);return;}
  const live=mode==='live';
  let visible=false;
  try{
   const frame=await rpc(live?'live_state':'trivia_state',live?{p_code:code,p_view:'watch',p_device:null}:{p_code:code,p_device:null});
   visible=frame?.settings?.spectators===true;
  }catch{}
  if(!f.isConnected||attempt!==current)return;
  const box=f.querySelector('[role=status]');
  box.innerHTML='<strong>'+esc(modeInfo()[live?'live':'knockout'].name)+' · <bdi>'+esc(code)+'</bdi></strong><p>'+
   (live?t('Choose how to enter this game.','اختر طريقة دخول اللعبة.'):t('To answer for your team, open its private invitation from the host.','للإجابة باسم فريقك، افتح دعوة الفريق الخاصة التي يرسلها المضيف.'))+'</p><div class="actions">'+
   (live?nav('live-play/'+code,'Join as player','الانضمام كلاعب','primary'):'')+(visible?nav((live?'live-watch/':'watch/')+code,'Watch game','مشاهدة اللعبة'):'')+'</div>';
 });
}
const phases={draft:['Draft','مسودة'],lobby:['Lobby','الانتظار'],ready:['Ready','جاهزة'],active:['In progress','قيد اللعب'],complete:['Completed','مكتملة'],completed:['Completed','مكتملة'],cancelled:['Cancelled','ملغاة'],suspended:['Suspended','موقوفة'],approved:['Approved','معتمد'],pending:['Pending approval','بانتظار الموافقة'],category:['Category selection','اختيار الفئة'],question:['Question active','السؤال نشط'],revealed:['Answer revealed','تم كشف الإجابة']};
function phaseName(key){
 const extra={intro:['Get ready','استعد'],closed:['Answering closed','انتهت مهلة الإجابة'],leaderboard:['Leaderboard','لوحة الترتيب'],match_ready:['Match ready','المباراة جاهزة'],card:['Question selection','اختيار السؤال'],paused:['Paused','موقوفة مؤقتاً'],locked:['Answer locked','الإجابة مثبّتة'],expired:['Time expired','انتهى الوقت'],exhausted:['More questions needed','يلزم توفير أسئلة']};
 return (phases[key]||extra[key])?t(...(phases[key]||extra[key])):key;}
let dashboardOffset=0;
async function dashboard(s){if(!requireUser('dashboard'))return;const offset=dashboardOffset;
 const sessions=await rpc('trivia_mode_sessions',{p_offset:offset});if(s!==serial)return;
 root.innerHTML='<div class="topline">'+title('My games','ألعابي','Create a competition or resume a previous session.','أنشئ منافسة أو استأنف جلسة سابقة.')+'<div class="actions">'+(settings.privateBanks!==false?nav('banks','Question banks','بنوك الأسئلة'):'')+nav('create','Create game','إنشاء لعبة','primary')+'</div></div><section class="panel items"><h2>'+t('Sessions','الجلسات')+'</h2>'+(sessions.length?sessions.map(x=>'<article class="row session-item"><div><h3>'+esc(x.name)+'</h3><small><bdi class="code">'+esc(x.code)+'</bdi> · '+esc(modeInfo()[x.mode==='live'?'live':'knockout'].name)+' · '+esc(phaseName(x.phase))+' · '+esc(new Date(x.created_at).toLocaleDateString(lang==='en'?'en-GB':'ar-AE'))+'</small></div>'+nav((x.mode==='live'?'live-host/':'manager/')+encodeURIComponent(x.code),'Open control room','فتح لوحة التحكم')+'</article>').join(''):'<p class="lead">'+t('Your games will appear here once you create a session.','ستظهر ألعابك هنا بمجرد إنشاء أول جلسة.')+'</p>')+'</section>';
 const list=root.querySelector('.items'),items=[...list.querySelectorAll('article')];
 if(items.length){
  list.querySelector('h2').remove();
  for(const [historic,en,ar] of [[false,'In progress and upcoming','الجلسات الجارية والقادمة'],[true,'History','السجل']]){
   const group=items.filter((_,i)=>['completed','cancelled'].includes(sessions[i].phase)===historic);
   if(group.length){const heading=document.createElement('h2');heading.textContent=t(en,ar);list.append(heading,...group);}
  }
 }
 if(offset||sessions.length===50){
  const pages=document.createElement('div');pages.className='actions';
  function page(en,ar,next){const b=document.createElement('button');b.type='button';b.textContent=t(en,ar);b.onclick=()=>{dashboardOffset=next;render();};pages.append(b);}
  if(offset)page('Previous','السابق',offset-50);
  if(sessions.length===50)page('Next','التالي',offset+50);
  root.append(pages);
 }
}
const palette=["#2b70e3", "#14e314", "#fa1414", "#59592b", "#fa14b5", "#14e3fa", "#facc14", "#1414fa", "#fab5cc", "#14b570", "#9e1442", "#cc702b", "#145970", "#cccc87", "#b559fa", "#87b514", "#9e599e", "#70b5fa", "#9e8714", "#fa1459", "#709e87", "#875959", "#2b7014", "#fa709e", "#fa14fa", "#fa87fa", "#1442e3", "#702b9e", "#fab587", "#b59efa", "#14e370", "#b51414"];
function newWizard(){return {step:0,name:sessionName('knockout'),teams:suggestedTeams(Math.max(2,settings.minTeams||2)).map(color=>({name:'',color,icon:''})),rules:{format:'standard',questions:settings.defaultQuestions||5,duration:settings.defaultDuration||60,correctPoints:1,wrongPoints:0,categories:[],difficulties:[],banks:[],earlyVictory:false,thirdPlace:false,spectators:settings.allowSpectators!==false,language:lang,sound:settings.sound!==false,cards:8,shuffleOptions:true}};}
let draft=null, editing=null;
function wizard(catalog,edit=false){
 const d=edit?editing:(draft||(draft=newWizard())), r=d.rules;let step=d.step;
 const langCat=c=>lang==='ar'?(c.category_ar||c.category):c.category;
 const diffs=[['easy','Easy','سهل'],['medium','Medium','متوسط'],['hard','Hard','صعب']];
 const banks=[...new Map(catalog.map(c=>[c.bank_id,c])).values()],cats=[...new Map(catalog.map(c=>[c.category,c])).values()];
 const tally=()=>catalog.filter(c=>(!r.banks.length||r.banks.includes(c.bank_id))&&(!r.categories.length||r.categories.includes(c.category))&&(!r.difficulties.length||r.difficulties.includes(c.difficulty))).reduce((a,c)=>a+Number(c.count),0);
 const select=(name,en,ar,options)=>'<label>'+t(en,ar)+'<select name="'+name+'">'+options.map(([v,l])=>'<option value="'+esc(v)+'" '+(String(r[name])===String(v)?'selected':'')+'>'+esc(l)+'</option>').join('')+'</select></label>';
 const numeric=(name,en,ar,min,max)=>field(name,en,ar,'number','required step="1" min="'+min+'" max="'+max+'" value="'+esc(r[name])+'"');
 const toggle=(name,en,ar)=>'<label class="check"><input name="'+name+'" type="checkbox" '+(r[name]?'checked':'')+'>'+t(en,ar)+'</label>';
 const multi=(name,en,ar,items)=>'<fieldset class="choice-set full"><legend>'+t(en,ar)+'</legend><div class="chipset">'+items.map(([v,l])=>'<label class="check"><input type="checkbox" name="'+name+'" value="'+esc(v)+'" '+(r[name].includes(v)?'checked':'')+'>'+esc(l)+'</label>').join('')+'</div></fieldset>';
 const required=2*r.questions*(d.teams.length-1+Number(r.thirdPlace&&d.teams.length>=4)),reserve=Math.ceil(required*1.3);
 const teamLines=d.teams.map((a,i)=>'<div class="team-line"><game-color-picker><select aria-label="'+t('Team color','لون الفريق')+' '+(i+1)+'" data-team="'+i+'" data-field="color">'+palette.map((c,n)=>'<option value="'+c+'" '+(a.color===c?'selected':d.teams.some(x=>x.color===c)?'disabled':'')+'>'+t('Color ','اللون ')+(n+1)+' · '+c+'</option>').join('')+'</select></game-color-picker><input aria-label="'+t('Team name','اسم الفريق')+' '+(i+1)+'" data-team="'+i+'" data-field="name" required maxlength="60" placeholder="'+t('Team','الفريق')+' '+(i+1)+'" value="'+esc(a.name)+'">'+btn('Remove','حذف','data-remove="'+i+'" '+(d.teams.length<=settings.minTeams?'disabled':''),'danger')+'</div>').join('');
 const stage0=field('title','Tournament name','اسم البطولة','text','required maxlength="90" value="'+esc(d.name)+'"')+'<h3>'+t('Teams','الفرق')+' ('+d.teams.length+')</h3><div class="items">'+teamLines+'</div>'+btn('Add team','إضافة فريق','id="add-team" '+(d.teams.length>=settings.maxTeams?'disabled':''));
 const stage1='<div class="form-grid">'+select('format','Knockout format','نظام خروج المغلوب',[['standard',t('Standard bracket','الجدول الثابت')],['round',t('Random pairs each round','قرعة لكل جولة')]])+select('language','Question language','لغة الأسئلة',[['en','English'],['ar','العربية']])+numeric('questions','Questions per team','أسئلة كل فريق',settings.minQuestions||1,settings.maxQuestions||20)+numeric('duration','Seconds per question','ثواني كل سؤال',settings.minDuration||5,settings.maxDuration||300)+numeric('correctPoints','Points for a correct answer','نقاط الإجابة الصحيحة',1,10)+numeric('wrongPoints','Points for an incorrect answer','نقاط الإجابة الخاطئة',-10,0)+numeric('cards','Mystery cards per draw','بطاقات السؤال في كل سحب',1,20)+'</div><div class="form-grid">'+toggle('earlyVictory','Allow early victory','السماح بالفوز المبكر')+toggle('thirdPlace','Third-place match','مباراة المركز الثالث')+(settings.allowSpectators!==false?toggle('spectators','Allow spectators','السماح بالمشاهدين'):'')+toggle('shuffleOptions','Randomize answer order','خلط ترتيب الخيارات')+toggle('sound','Sound effects','مؤثرات صوتية')+'</div><p class="lead">'+t('Leave a group unchecked to include all available choices.','اترك المجموعة دون تحديد لتشمل جميع الخيارات المتاحة.')+'</p>'+multi('banks','Question banks','بنوك الأسئلة',banks.map(c=>[c.bank_id,c.bank]))+multi('categories','Categories','الفئات',cats.map(c=>[c.category,langCat(c)]))+multi('difficulties','Difficulty','الصعوبة',diffs.map(([v,e,a])=>[v,t(e,a)]));
 const stage2='<h2>'+esc(d.name)+'</h2><p>'+d.teams.map(a=>esc(a.name)).join(t(' · ','، '))+'</p><div class="panel"><h3>'+t('Question capacity','رصيد الأسئلة')+'</h3><p>'+t('Available after filters','المتاح بعد تطبيق التصفية')+' <strong>'+tally()+'</strong></p><p>'+t('Regular play requires','الحد الأدنى للعب الأساسي')+' <strong>'+required+'</strong> · '+t('Recommended with reserve','الموصى به مع الاحتياطي')+' <strong>'+reserve+'</strong></p><p class="muted">'+(tally()<required?t('Add questions, broaden the filters or reduce the questions per team.','أضف أسئلة أو وسّع الاختيارات أو قلّل عدد أسئلة كل فريق.'):tally()<reserve?t('The reserve is below 30%. Skips and sudden death may exhaust the bank.','الاحتياطي أقل من ٣٠٪. قد ينفد الرصيد عند التخطي أو كسر التعادل.'):t('Sudden death has no fixed question limit. Overlapping banks can reduce the unique count at start.','لا يوجد حد ثابت لأسئلة كسر التعادل. قد يقل العدد الفريد عند البدء إذا تكررت الأسئلة بين البنوك.'))+'</p></div><p>'+t('Format','النظام')+' · '+(r.format==='standard'?t('Standard bracket','جدول ثابت'):t('Random pairs','قرعة كل جولة'))+' · '+r.questions+' '+t('questions per team','أسئلة لكل فريق')+' · '+r.duration+' '+t('seconds','ثانية')+'</p>';
 root.innerHTML='<section class="wide">'+(edit?title('Edit tournament settings','تعديل إعدادات البطولة'):title('Create tournament','إنشاء بطولة'))+'<ol class="stepper">'+[['Teams','الفرق'],['Rules & bank','القواعد والأسئلة'],['Review','مراجعة']].map(([e,a],i)=>'<li '+(i===step?'class="active" aria-current="step"':'')+'>'+(i+1)+'. '+t(e,a)+'</li>').join('')+'</ol><form class="panel stack">'+(edit&&step===0?field('title','Tournament name','اسم البطولة','text','required maxlength="90" value="'+esc(d.name)+'"')+'<p>'+d.teams.map(a=>esc(a.name)).join(' · ')+'</p>':[stage0,stage1,stage2][step])+'<div class="actions">'+(step?btn('Back','السابق','id="back"'):nav(edit?'manager/'+d.code:'dashboard','Cancel','إلغاء'))+save(step===2?(edit?'Save settings':'Create tournament'):'Continue',step===2?(edit?'حفظ الإعدادات':'إنشاء البطولة'):'متابعة')+'</div>'+status+'</form></section>';
 const f=root.querySelector('form');
 if(step===0){f.oninput=e=>{const el=e.target;if(el.name==='title')d.name=el.value;else if(el.dataset.team!==undefined)d.teams[+el.dataset.team][el.dataset.field]=el.value;};
 if(!edit)f.querySelector('#add-team').onclick=()=>{if(d.teams.length<settings.maxTeams)d.teams.push({name:'',color:distinctColor(palette.filter(c=>!d.teams.some(x=>x.color===c)),d.teams.map(x=>x.color)),icon:''});wizard(catalog,edit);root.querySelectorAll('[data-field=name]')[d.teams.length-1]?.focus();};
 f.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{if(d.teams.length>settings.minTeams)d.teams.splice(+b.dataset.remove,1);wizard(catalog,edit);});}
 function readRules(){if(step!==1)return;const v=new FormData(f);for(const n of ['format','language'])r[n]=v.get(n);for(const n of ['questions','duration','correctPoints','wrongPoints','cards'])r[n]=Number(v.get(n));for(const n of ['earlyVictory','thirdPlace','spectators','shuffleOptions','sound'])r[n]=v.has(n);for(const n of ['categories','difficulties','banks'])r[n]=v.getAll(n);}
 f.onchange=e=>{if(step===1)readRules();else if(e.target.dataset.field==='color'){const index=e.target.dataset.team;wizard(catalog,edit);root.querySelector('[data-team="'+index+'"][data-field=color]')?.parentElement.querySelector('summary')?.focus();}};if(step)f.querySelector('#back').onclick=()=>{readRules();d.step--;wizard(catalog,edit);};
 submit(f,async()=>{if(step===0){if(!d.name.trim()||d.teams.some(a=>!a.name.trim()))throw Error(t('Enter a tournament name and a name for every team.','أدخل اسماً للبطولة ولكل فريق.'));if(new Set(d.teams.map(a=>a.name.trim().toLocaleLowerCase())).size!==d.teams.length)throw Error(t('Use distinct team names.','استخدم اسماً مختلفاً لكل فريق.'));}
 if(step===1){readRules();if(r.thirdPlace&&d.teams.length<4)throw Error(t('Third-place play requires four or more teams.','تحتاج مباراة المركز الثالث إلى أربعة فرق على الأقل.'));}
 if(step<2){d.step++;wizard(catalog,edit);return;}
 if(edit){await rpc('trivia_configure',{p_code:d.code,p_version:d.version,p_name:d.name.trim(),p_settings:r});editing=null;go('manager/'+d.code);return;}
 const result=await rpc('trivia_create',{p_name:d.name.trim(),p_teams:d.teams.map(a=>({...a,name:a.name.trim()})),p_settings:r});draft=null;go('manager/'+result.code);});
}
function info(route){
 const data={
 how:['How to play','طريقة اللعب',[
 [modeInfo().live.name,modeInfo().live.name,'Choose individual or team play and open a lobby. Everyone answers the same question before the deadline. The host reveals the answer, points and standings.','اختر اللعب الفردي أو الجماعي وافتح الردهة. يجيب الجميع عن السؤال نفسه قبل انتهاء الوقت، ثم يكشف المدير الإجابة والنقاط والترتيب.'],
 ['Create the bracket','أنشئ جدول البطولة','A manager names the teams, chooses question categories and starts the tournament. Each team opens its private invitation on one answering device.','يسمّي المدير الفرق ويحدّد فئات الأسئلة ويبدأ البطولة. يفتح كل فريق دعوته الخاصة على جهاز إجابة واحد.'],
 ['Choose and lock','اختر وثبّت','On your turn, choose a category and mystery card. Select an answer, then lock it before time runs out. An unlocked selection earns no credit.','في دورك اختر فئة وبطاقة سؤال، ثم اختر إجابتك وثبّتها قبل انتهاء الوقت. لا تُحتسب الإجابة غير المثبتة.'],
 ['Reveal and advance','اكشف الإجابة وتقدّم','The manager reveals the answer and advances the turn. The highest score wins the match. A tie goes to paired sudden-death questions.','يكشف المدير الإجابة وينقل الدور. يفوز صاحب أعلى نتيجة، وعند التعادل يجيب كل فريق عن سؤال إضافي في كل دورة.'],
 ['Follow the final','تابع النهائي','Open the spectator screen on a TV to follow the bracket, scores and championship.','اعرض واجهة الجمهور على التلفاز لمتابعة الجدول والنتائج والمباراة النهائية.']]],
 faq:[
 "Frequently asked questions",
 "الأسئلة الشائعة",
 [
  [
   "Which mode suits our gathering?",
   "أي نمط يناسب جمعتنا؟",
   "Choose Teams Tournament for head-to-head matches where teams take turns. Choose Individual Fast when you want everyone to answer the same question at the same time.",
   "اختاروا «بطولة جماعية» للمواجهات بين فريقين يتناوبان على الإجابة. واختاروا «فردية سريعة» إذا أردتم أن يجيب الجميع عن السؤال نفسه في الوقت ذاته."
  ],
  [
   "Who needs an account?",
   "من يحتاج إلى حساب؟",
   "The host signs in to create and manage a game. Players and spectators can join their event without registering.",
   "يسجّل المضيف الدخول لإنشاء المسابقة وإدارتها. ويمكن للاعبين والمشاهدين الانضمام إلى الفعالية من دون إنشاء حساب."
  ],
  [
   "How does my team join its match?",
   "كيف ينضم فريقي إلى المباراة؟",
   "Open the private team link or scan the team QR code, then enter the team PIN. Keep that device for answering throughout the tournament, including while you wait for your next match.",
   "افتح رابط فريقك الخاص أو امسح رمز الاستجابة السريعة للفريق، ثم أدخل الرقم السري. احتفظ بجهاز الإجابة نفسه طوال البطولة، حتى أثناء انتظار المباراة التالية."
  ],
  [
   "Who chooses the questions in Teams Tournament?",
   "من يختار الأسئلة في البطولة الجماعية؟",
   "On its turn, the team chooses a category and a numbered mystery card. Once the question appears, select an option and lock it before the timer runs out. The host reveals the answer.",
   "عندما يحين دور الفريق، يختار فئة ثم بطاقة مرقّمة. بعد ظهور السؤال، اختاروا الإجابة وثبّتوها قبل انتهاء الوقت. بعدها يكشف المضيف الإجابة الصحيحة."
  ],
  [
   "What if there is an odd number of teams?",
   "ماذا يحدث إذا كان عدد الفرق فردياً؟",
   "Some teams advance without playing in that round. Check the bracket to see whether your team is playing now or waiting for its next opponent.",
   "تتأهل بعض الفرق إلى الجولة التالية مباشرة. راجعوا جدول البطولة لمعرفة ما إذا كان فريقكم سيلعب الآن أم سينتظر منافسه التالي."
  ],
  [
   "How is a tied match decided?",
   "كيف يُحسم التعادل بين فريقين؟",
   "In Teams Tournament, each team gets one extra question per cycle. Both teams answer before the result is decided. If both are correct or both miss, another cycle is needed.",
   "في «بطولة جماعية» يحصل كل فريق على سؤال إضافي. تُحسم النتيجة بعد أن يأخذ الفريقان فرصتهما. وإذا أجاب كلاهما إجابة صحيحة أو أخفق كلاهما، يستمر كسر التعادل."
  ],
  [
   "How do I join Individual Fast?",
   "كيف أنضم إلى «فردية سريعة»؟",
   "Open the participant link or enter the session code under Join game. Choose a nickname, or a team name if the host selected team play. Wait in the lobby until the host starts.",
   "افتح رابط المشاركة أو أدخل رمز الجلسة في «الانضمام للعبة». اختر اسماً مستعاراً، أو اسم فريق إذا اختار المضيف اللعب الجماعي. انتظر في الردهة حتى تبدأ المسابقة."
  ],
  [
   "Does a faster answer earn more points?",
   "هل تمنحني الإجابة الأسرع نقاطاً أكثر؟",
   "It depends on the host’s scoring rules in Individual Fast. With speed scoring, an earlier correct answer earns more. With accuracy-only scoring, every correct answer to the same question earns the same base points.",
   "يعتمد ذلك على إعدادات «فردية سريعة». عند احتساب السرعة، تمنح الإجابة الصحيحة المبكرة نقاطاً أكثر. وعند احتساب الدقة فقط، تتساوى النقاط الأساسية لكل إجابة صحيحة عن السؤال نفسه."
  ],
  [
   "Why does my phone show symbols instead of the question?",
   "لماذا تظهر رموز على هاتفي بدلاً من نص السؤال؟",
   "The host selected shared-screen mode. Read the question and options on the event screen, then tap the matching symbol on your phone.",
   "اختار المضيف وضع الشاشة المشتركة. اقرأ السؤال والخيارات على شاشة الفعالية، ثم اضغط الرمز المطابق على هاتفك."
  ],
  [
   "Can I change my answer?",
   "هل يمكنني تغيير إجابتي؟",
   "In Individual Fast, only you can see your answer until reveal. In Teams Tournament, the audience sees your answer once you lock it. A tentative choice stays private.",
   "في «فردية سريعة» لا يرى إجابتك سواك حتى الكشف. في «بطولة جماعية» يرى الجمهور إجابتك بعد تثبيتها فقط. يبقى الاختيار الأولي خاصاً بك."
  ],
  [
   "Can I reconnect or change devices?",
   "هل يمكنني العودة بعد انقطاع الاتصال أو تغيير جهازي؟",
   "Reopen your participant link in the same browser on the same device. If you need another device, ask the host for a replacement link so you can continue with your existing score.",
   "أعد فتح رابط المشاركة في المتصفح نفسه وعلى الجهاز نفسه. وإذا احتجت إلى جهاز آخر، اطلب من المضيف رابطاً بديلاً لتتابع اللعب برصيدك الحالي."
  ],
  [
   "How can the audience watch?",
   "كيف يتابع الجمهور المسابقة؟",
   "If spectators are enabled, open the spectator link on a TV or projector. Players should keep their participant links open on their answering devices.",
   "إذا فعّل المضيف المشاهدة، افتح رابط الجمهور على تلفاز أو جهاز عرض. ويحتفظ اللاعبون بروابط المشاركة مفتوحة على أجهزة الإجابة."
  ],
  [
   "Can I run a UAE-only quiz in Arabic?",
   "هل يمكنني تنظيم مسابقة بالعربية عن الإمارات فقط؟",
   "Yes. When creating the game, select Arabic for the questions and United Arab Emirates for the category. Players can choose their interface language separately under Settings.",
   "نعم. عند إنشاء المسابقة، اختر العربية لغةً للأسئلة وحدّد فئة «الإمارات العربية المتحدة». ويمكن لكل لاعب اختيار لغة الواجهة من «الإعدادات»."
  ],
  [
   "Where do I find the results?",
   "أين أجد النتائج؟",
   "The final screen shows the outcome. Hosts can reopen a session from My games to review its results and export a report.",
   "تظهر النتيجة في الشاشة الختامية. ويمكن للمضيف فتح الجلسة من «ألعابي» لمراجعة النتائج وتصدير التقرير."
  ]
 ]
],
 terms:[
 "Terms of use",
 "شروط الاستخدام",
 [
  [
   "Playing fairly",
   "اللعب النزيه",
   "Use a respectful display name, follow the host’s rules and answer only for yourself or your team. Keep private invitations and PINs with the people they were issued to.",
   "اختر اسماً لائقاً، والتزم بقواعد المضيف، وأجب عن نفسك أو عن فريقك فقط. احتفظ بالدعوات الخاصة والأرقام السرية مع الأشخاص الذين خُصّصت لهم."
  ],
  [
   "Hosting an event",
   "استضافة فعالية",
   "Choose questions and media suitable for your audience and use material you have permission to share. Explain the scoring rules before play and handle scoring disputes during the event.",
   "اختر أسئلة ووسائط تناسب جمهورك ويحق لك مشاركتها. وضّح قواعد احتساب النقاط قبل بدء اللعب وعالج أي اعتراض على النتيجة أثناء الفعالية."
  ]
 ]
],
 contact:[
 "Contact",
 "تواصل معنا",
 [
  [
   "During a game",
   "أثناء المسابقة",
   "For a team PIN, a replacement device or a scoring question, speak to your event host. They control the session and can check what happened during play.",
   "إذا احتجت إلى الرقم السري لفريقك أو تبديل جهازك أو الاستفسار عن النقاط، تواصل مع مضيف الفعالية. فهو يدير الجلسة ويمكنه مراجعة ما حدث أثناء اللعب."
  ],
  [
   "Website and account enquiries",
   "استفسارات الموقع والحساب",
   "For a website issue, include the page name, your device and what happened. For a privacy enquiry, describe the information your request concerns. Leave out passwords, team PINs and private invitation links.",
   "عند الإبلاغ عن مشكلة، اذكر اسم الصفحة والجهاز الذي تستخدمه وصف ما حدث. وللاستفسار عن الخصوصية، حدّد البيانات التي يتعلق بها طلبك. تجنّب إرسال كلمات المرور أو الأرقام السرية للفرق أو روابط الدعوة الخاصة."
  ]
 ]
],
 privacy:[
 "Privacy notice",
 "إشعار الخصوصية",
 [
  [
   "What the game records",
   "البيانات التي نسجّلها",
   "We use manager account details to sign hosts in and associate games with their accounts. Game records include participant names, submitted answers, scores, response times and session activity so hosts can run events and review results.",
   "نستخدم بيانات حساب المضيف لتسجيل دخوله وربط المسابقات بحسابه. وتشمل سجلات اللعب أسماء المشاركين والإجابات المرسلة والنقاط وأزمنة الإجابة ونشاط الجلسة، لتمكين المضيف من إدارة الفعالية ومراجعة نتائجها."
  ],
  [
   "Who can see results?",
   "من يمكنه الاطّلاع على النتائج؟",
   "Other people in the session can see your selection before you lock it. Your display name and score may appear on the event screen and in the host’s exported report. Use a nickname if you prefer. Your browser stores display preferences and device access information so you can return to the game. Use the Contact page for questions about your data.",
   "يمكن للمشاركين والمشاهدين رؤية اختيارك قبل تثبيته. قد يظهر اسمك المعروض ونقاطك على شاشة الفعالية وفي التقرير الذي يصدّره المضيف. يمكنك اختيار اسم مستعار. يحفظ متصفحك تفضيلات العرض وبيانات اعتماد الجهاز لتتمكن من العودة إلى اللعب. للاستفسار عن بياناتك، استخدم صفحة «تواصل معنا»."
  ]
 ]
]};
 const social=String(settings.socialLinks||'').split(/[\s,]+/).map(http).filter(Boolean).slice(0,12);
 const contactButtons='<div class="actions">'+(settings.contactEmail?btn('Email the operator','إرسال بريد','data-action="contact"'):'')+social.map(url=>btn(new URL(url).hostname,new URL(url).hostname,'data-action="social" data-url="'+esc(url)+'"')).join('')+'</div>';
 const [en,ar,rows]=data[route];const key=route+(lang==='ar'?'Ar':'En');const override=['terms','privacy'].includes(route)?settings[key]:null;
 root.innerHTML='<section class="wide">'+title(en,ar)+'<div class="panel prose">'+(override?'<p style="white-space:pre-wrap">'+esc(override)+'</p>':rows.map(([e,a,d,b])=>route==='faq'?'<details><summary>'+t(e,a)+'</summary><p>'+t(d,b)+'</p></details>':'<section class="stack"><h2>'+t(e,a)+'</h2><p>'+t(d,b)+'</p></section>').join(''))+(route==='contact'?'<p>'+ esc(settings.contactEmail||t('The operator has not listed a contact address.','لم يُضف مشغّل الموقع عنواناً للتواصل.'))+'</p>'+contactButtons:'')+(route==='how'?'<div class="actions">'+nav('create','Create game','إنشاء لعبة','primary')+nav('join','Join game','الانضمام للعبة')+'</div>':'')+'</div></section>';
}
let appearanceReady=false;
async function render(){
 if(!appearanceReady)return;
 const id=++serial;controller?.abort();controller=new AbortController();if(typeof cleanup==='function')cleanup();cleanup=null;
 const route=recovery?'reset':location.hash.replace(/^#\/?/,'').replace(/\/$/,'');activeRoute=route;chrome(route);root.replaceChildren();
 const ctx={sessionName,rememberGame,root,lang,t,rpc,sdk,user,profile,go,signal:controller.signal,settings,liveConfig:settings.liveQuiz||{},phaseName,onModeSettingsSaved(value){settings.liveQuiz=value;chrome(activeRoute);},onSettingsSaved(record){Object.assign(settings,record);chrome(activeRoute);}};
 try{
 if(settings.maintenance&&profile?.role!=='admin'&&!['login','profile','recover','reset','settings'].includes(route)){root.innerHTML=title('Maintenance in progress','صيانة الموقع')+'<p>'+esc(settings.maintenanceMessage||t('Please check back after maintenance.','يرجى العودة بعد انتهاء الصيانة.'))+'</p>'+nav('login','Manager login','دخول المدير');return;}
 if(route==='settings')preferencesPage();else if(route==='')home();else if(['how','faq','terms','privacy','contact'].includes(route))info(route);
 else if(['register','login','recover','reset'].includes(route))auth(route);else if(route==='profile')myProfile();
 else if(route==='watch'||route==='join')locate(route);else if(route==='dashboard')await dashboard(id);
 else if(/^quick\/(live|knockout)$/.test(route)){if(requireUser(route))await quickSetup(route.split('/')[1]);}
 else if(route==='create'){if(requireUser(route))chooseMode();}
 else if(route==='live-create'||route.startsWith('live-create/')){if(!requireUser(route))return;if(!modeInfo().live.enabled)throw Error(t('New live sessions are disabled.','إنشاء مسابقات مباشرة متوقف.'));
 const {mountLiveBuilder}=await import('./live-builder.js');if(id===serial){const fn=await mountLiveBuilder(ctx,route);if(id===serial)cleanup=fn;else if(typeof fn==='function')fn();}}
 else if(/^(live-play|live-watch|live-host)\//.test(route)){if(route.startsWith('live-host/')&&!requireUser(route))return;const {mountLiveArena}=await import('./live-arena.js');if(id===serial){const fn=await mountLiveArena(ctx,route);if(id===serial)cleanup=fn;else if(typeof fn==='function')fn();}}
 else if(route==='create-knockout'){if(!requireUser(route))return;if(!modeInfo().knockout.enabled)throw Error(t('New knockout sessions are disabled.','إنشاء بطولات خروج المغلوب متوقف.'));const c=await rpc('trivia_catalog');if(id===serial)wizard(c||[]);}
 else if(/^configure\/[a-z\d-]+$/i.test(route)){if(!requireUser(route))return;const code=route.split('/')[1];const [state,catalog]=await Promise.all([rpc('trivia_state',{p_code:code,p_device:null}),rpc('trivia_catalog')]);if(id!==serial)return;
 if(!state.manager||state.phase!=='lobby')throw Error(t('Only the manager can edit a tournament in the lobby.','يمكن للمدير فقط تعديل البطولة في الردهة.'));
 if(!editing||editing.code!==code||editing.version!==state.version)editing={code,version:state.version,name:state.name,teams:state.teams,step:0,rules:{...newWizard().rules,...state.settings}};
 wizard(catalog||[],true);}
 else if(/^simulation\/[0-9a-f-]{36}$/.test(route)){
  if(!requireUser(route))return;
  if(profile?.role!=='admin'||profile?.status!=='active')throw Error(t('Administrator access required.','يلزم حساب مسؤول.'));
  const {mountSimulation}=await import('./simulation.js');
  if(id===serial){const fn=await mountSimulation(ctx,route.split('/')[1]);if(id===serial)cleanup=fn;else fn?.();}
 }
 else if(route==='admin'||route==='banks'){if(!requireUser(route))return;const {mountAdmin}=await import('./admin.js');if(id===serial){const fn=await mountAdmin(ctx,route);if(id===serial)cleanup=fn;else if(typeof fn==='function')fn();}}
 else if(/^(watch|team|manager)\//.test(route)){if(route.startsWith('manager/')&&!requireUser(route))return;const {mountArena}=await import('./arena.js');if(id===serial){const fn=await mountArena(ctx,route);if(id===serial)cleanup=fn;else if(typeof fn==='function')fn();}}
 else root.innerHTML=title('Page unavailable','الصفحة غير متاحة')+nav('','Go home','الرئيسية');
 }catch(e){if(id!==serial)return;root.innerHTML='<section class="narrow">'+title('Unable to open this page','تعذّر فتح الصفحة')+'<p class="feedback" role="alert">'+esc(err(e))+'</p><div class="actions">'+btn('Retry','إعادة المحاولة','id="retry"')+nav('','Home','الرئيسية')+'</div></section>';root.querySelector('#retry').onclick=render;}
}
async function boot(){
 const config=window.TRIVIA_CONFIG||{};
 recovery=new URLSearchParams(location.search).get('recovery')==='1'||new URLSearchParams(location.hash.slice(1)).get('type')==='recovery';
 if(config.url&&config.key&&window.supabase){sdk=window.supabase.createClient(config.url,config.key);
 sdk.auth.onAuthStateChange(event=>{if(event==='PASSWORD_RECOVERY'){recovery=true;setTimeout(render,0);}if(event==='SIGNED_OUT'){dashboardOffset=0;draft=editing=null;user=profile=null;setTimeout(render,0);}if(event==='SIGNED_IN'){setTimeout(async()=>{const previous=user?.id;await identity();if(user?.id!==previous)render();},0);}});
 const [site,mode]=await Promise.allSettled([rpc('trivia_site'),rpc('live_config'),identity()]);if(site.status==='fulfilled'&&site.value)settings={...defaults,...site.value};settings.liveQuiz=mode.status==='fulfilled'&&mode.value?mode.value:{liveEnabled:false};}
 if(!localStorage.getItem('trivia:language'))lang=settings.defaultLanguage==='ar'?'ar':'en';
 if(!localStorage.getItem('trivia:theme'))theme=settings.theme==='light'||settings.theme==='system'&&matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';
 if(settings.description)document.querySelector('meta[name=description]').content=settings.description;
 appearanceReady=true;await render();
}
window.addEventListener('hashchange',()=>{render();window.scrollTo(0,0);});boot().catch(e=>{root.textContent=err(e);});

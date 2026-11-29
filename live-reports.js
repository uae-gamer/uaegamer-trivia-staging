// The owner-only report RPC returns published results and sanitized event data.
import {node,button,download,csv} from './arena-tools.js';

function table(headings, rows) {
  const t=node('table','live-report-table'), head=node('thead'), tr=node('tr'), body=node('tbody');
  for(const heading of headings){const th=node('th','',heading);th.scope='col';tr.append(th);}
  head.append(tr);
  for(const values of rows){
    const line=node('tr');
    for(const value of values)line.append(node('td','',value==null?'—':String(value)));
    body.append(line);
  }
  t.append(head,body);
  return node('div','live-report-scroll',t);
}
function printView(dialog,section,docTitle) {
  const frame=document.createElement('iframe');
  frame.title=docTitle;frame.setAttribute('aria-hidden','true');
  Object.assign(frame.style,{position:'fixed',width:'1px',height:'1px',border:'0',left:'-99px'});
  dialog.append(frame);
  const d=frame.contentDocument;
  d.documentElement.dir=document.documentElement.dir;
  d.documentElement.lang=document.documentElement.lang;d.title=docTitle;
  const sheets=Array.from(document.querySelectorAll('link[rel=stylesheet]'),link=>new Promise(resolve=>{
    const c=d.createElement('link');c.rel='stylesheet';c.href=link.href;
    c.onload=c.onerror=resolve;d.head.append(c);
  }));
  const css=d.createElement('style');
  css.textContent='body{background:white;color:#111;margin:16mm;display:block;font-size:12pt}h1,h2,h3{color:#111}table{width:100%;border-collapse:collapse}th,td{padding:5pt;border:1px solid #bbb;text-align:start}tr{break-inside:avoid}.live-report-scroll{overflow:visible}';
  d.head.append(css);
  d.body.replaceChildren(section.cloneNode(true));
  const clean=()=>frame.remove();
  frame.contentWindow.addEventListener('afterprint',clean,{once:true});
  Promise.race([Promise.all(sheets),new Promise(done=>setTimeout(done,2500))]).then(async()=>{
    await d.fonts?.ready;
    if(frame.isConnected){frame.contentWindow.focus();frame.contentWindow.print();}
  }).catch(clean);
}

export async function openLiveReport(ctx,code) {
  const {t,lang}=ctx;
  const report=await ctx.rpc('live_history',{p_code:code});
  const num=value=>new Intl.NumberFormat(lang==='ar'?'ar-AE':'en-AE',{maximumFractionDigits:1}).format(Number(value||0));
  const pct=value=>value==null?'—':num(value)+'%';
  const seconds=ms=>ms==null?'—':num(ms/1000)+' '+t('s','ث');
  const category=q=>lang==='ar'?(q.category_ar||q.category):q.category;
  const word=v=>v?.[lang]||v?.en||v?.ar||'—';
  const ranks=report.rankings||[],questions=report.questions||[];
  const d=node('dialog','live-report-dialog');
  d.dir=lang==='ar'?'rtl':'ltr';d.setAttribute('aria-label',t('Quiz report','تقرير المسابقة'));
  const clear=()=>{ctx.signal?.removeEventListener('abort',close);d.remove();};
  function close(){if(d.open)d.close();clear();}
  d.addEventListener('close',clear,{once:true});ctx.signal?.addEventListener('abort',close,{once:true});
  const sheet=document.createElement('link');sheet.rel='stylesheet';sheet.href=new URL('./live-reports.css',import.meta.url).href;
  if(!document.querySelector('link[data-live-report-style]')){sheet.dataset.liveReportStyle='';document.head.append(sheet);}
  const closeButton=button(t('Close','إغلاق'),close);
  const print=node('section','live-report-print',node('h1','',report.name),
    node('p','',t('Live Quiz','المسابقة المباشرة')+' · '+code),
    node('h2','',t('Participant performance','أداء المشاركين')));
  if(report.duration_seconds!=null)print.append(node('p','',t('Elapsed session time','مدة المسابقة')+' · '+seconds(report.duration_seconds*1000)));
  print.append(table([t('Rank','المركز'),t('Name','الاسم'),t('Points','النقاط'),t('Correct','صحيحة'),t('Incorrect','خطأ'),t('Unanswered','دون إجابة'),t('Accuracy','الدقة'),t('Completion','نسبة المشاركة'),t('Average response','متوسط زمن الإجابة')],
    ranks.map(r=>[r.rank,r.name,r.score,r.correct,r.incorrect,r.unanswered,pct(r.accuracy),pct(r.completion),seconds(r.average_ms)])));
  print.append(node('h2','',t('Questions','الأسئلة')),table([t('Question','السؤال'),t('Category','الفئة'),t('Difficulty','الصعوبة'),t('Eligible','المؤهلون'),t('Submitted','الإجابات'),t('Correct','صحيحة'),t('Accuracy','الدقة'),t('Average response','متوسط الزمن')],
    questions.map(q=>[(q.invalid?t('Invalidated · ','مُلغى · '):'')+word(q.question),category(q),
    ({easy:t('Easy','سهل'),medium:t('Medium','متوسط'),hard:t('Hard','صعب')})[q.difficulty]||'—',q.eligible,q.submitted,q.correct,pct(q.accuracy),seconds(q.average_ms)])));
  print.append(node('h2','',t('Category performance','الأداء حسب الفئة')),table([t('Category','الفئة'),t('Eligible answers','الإجابات المتوقعة'),t('Correct','صحيحة'),t('Accuracy','الدقة')],
    (report.categories||[]).map(c=>[category(c),c.eligible,c.correct,pct(c.accuracy)])));
  const visibleQuestions=questions.filter(q=>!q.invalid&&q.distribution);
  if(visibleQuestions.length){
    const dist=node('details','',node('summary','',t('Answer distributions','توزيع الإجابات')));
    for(const q of visibleQuestions){
      const labels=new Map((q.question.options||[]).map(o=>[o.id,word(o)]));
      dist.append(node('h3','',word(q.question)),table([t('Answer','الإجابة'),t('Submissions','عدد الإجابات')],
        [...q.distribution.map(o=>[labels.get(o.id)||o.id,o.count]),[t('Unanswered','دون إجابة'),q.unanswered]]));
    }
    print.append(dist);
  }
  const wrong=questions.filter(q=>!q.invalid&&q.incorrect>0).sort((a,b)=>b.incorrect-a.incorrect).slice(0,5);
  if(wrong.length) print.append(node('h2','',t('Most frequently missed','الأسئلة الأكثر خطأً')),table([t('Question','السؤال'),t('Incorrect submissions','الإجابات الخاطئة')],wrong.map(q=>[word(q.question),q.incorrect])));
  print.append(node('p','',t('Accuracy uses all eligible answers. Mean response time uses submitted answers and excludes pauses.','تُحسب الدقة من جميع فرص الإجابة المؤهلة، ومتوسط الزمن من الإجابات المقدمة بعد استبعاد فترات التوقف.')));
  const actions=node('div','ar-actions',button(t('Export JSON','تصدير JSON'),()=>download(code+'-report.json',JSON.stringify(report,null,2),'application/json')),
    button(t('Rankings CSV','ترتيب CSV'),()=>download(code+'-rankings.csv',csv([['rank','name','score','correct','incorrect','unanswered','accuracy_percent','completion_percent','mean_ms','fastest_correct_ms','longest_streak'],...ranks.map(r=>[r.rank,r.name,r.score,r.correct,r.incorrect,r.unanswered,r.accuracy,r.completion,r.average_ms,r.fastest_correct_ms,r.longest_streak])]),'text/csv;charset=utf-8')),
    button(t('Answers CSV','إجابات CSV'),()=>download(code+'-answers.csv',csv([['question','participant','selected_option','outcome','response_ms','points','base','bonus','multiplier','invalid'],...(report.answers||[]).map(a=>[a.question_index,a.name,a.answer,a.outcome,a.response_ms,a.points,a.base,a.bonus,a.multiplier,a.invalid])]),'text/csv;charset=utf-8')),
    button(t('Print summary','طباعة الملخص'),()=>printView(d,print,report.name)));
  if(report.phase==='completed')for(const winner of ranks.filter(r=>r.rank===1)){
    actions.append(button(t('Certificate · ','شهادة · ')+winner.name,()=>printView(d,node('section','live-certificate',node('h1','',t('Winner certificate','شهادة الفائز')),node('h2','',winner.name),node('p','',report.name),node('p','',t('First place','المركز الأول')+' · '+num(winner.score)+' '+t('points','نقطة')),node('small','',code)),winner.name)));
  }
  d.append(closeButton,actions,print);document.body.append(d);d.showModal();return d;
}

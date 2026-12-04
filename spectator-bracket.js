import {identityMark} from './team-colors.js';
import {node} from './arena-tools.js';

export function spectatorBracket(state,t,number){
 const teams=new Map((state.teams||[]).map(x=>[x.id,x]));
 const matches=state.matches||[], fixed=state.settings?.format!=='round';
 const current=matches.find(x=>x.id===state.match_id);
 const live=current?.status==='playing'&&!['completed','cancelled'].includes(state.phase);
 const title=t('Tournament bracket','مخطط البطولة');
 const panel=node('section','ar-bracket tournament-board',node('h2','',title));
 const out=new Set(['eliminated','withdrawn','disqualified']);
 const places={champion:t('Champion','البطل'),runner_up:t('Runner-up','الوصيف'),third:t('Third place','المركز الثالث')};
 const groups=new Map();
 for(const team of teams.values()){
  let label;
  if(live&&[current.a,current.b].includes(team.id))label=state.phase==='suspended'?t('Match suspended','المباراة معلّقة'):t('Playing now','يلعب الآن');
  else if(Object.hasOwn(places,team.status))label=places[team.status];
  else if(out.has(team.status))label=team.status==='disqualified'?t('Disqualified','مستبعد'):team.status==='withdrawn'?t('Withdrawn','منسحب'):t('Knocked out','خرج من البطولة');
  else if(team.status==='placement')label=t('Third-place playoff','مباراة المركز الثالث');
  else label=state.phase==='cancelled'?t('At cancellation','عند الإلغاء'):t('Remaining teams','الفرق المتبقية');
  if(!groups.has(label))groups.set(label,[]);
  groups.get(label).push(team.name);
 }
 const roster=node('dl','tb-roster');
 for(const [label,names] of groups)roster.append(node('div','',node('dt','',label+' · '+number(names.length)),node('dd','',names.join(t(', ','، ')))));
 panel.append(roster);
 if(!matches.length){panel.append(node('p','',t('Pairings appear when the tournament starts.','تظهر المواجهات عند بدء البطولة.')));return panel;}
 const statuses={completed:t('Finished','انتهت'),bye:t('Bye','تأهل تلقائي'),walkover:t('Walkover','فوز بالانسحاب'),void:t('Void','ملغاة'),ready:t('Upcoming','قادمة'),queued:t('Upcoming','قادمة'),playing:t('In play','جارية')};
 const rounds=new Map(),bronze=[];
 for(const m of matches){
  if(m.kind==='bronze'){bronze.push(m);continue;}
  if(!rounds.has(m.round_no))rounds.set(m.round_no,[]);
  rounds.get(m.round_no).push(m);
 }
 function card(m){
  const currentMatch=current?.id===m.id;
  const status=live&&currentMatch?(state.phase==='suspended'?t('Suspended','معلّقة'):t('Playing now','يلعب الآن')):
   currentMatch&&m.status==='ready'?t('Up next','المباراة التالية'):statuses[m.status];
  const box=node('article','tb-match',node('small','',t('Match ','مباراة ')+number(m.slot_no)+' · '+status));
  if(live&&currentMatch)box.dataset.live='true';
  for(const [i,id] of [m.a,m.b].entries()){
   let name=teams.get(id)?.name;
   if(!name)name=m.status==='bye'?t('Bye','تأهل تلقائي'):fixed&&m.kind!=='bronze'&&m.status==='queued'&&m.round_no>1?
    t('Winner of match ','الفائز في المباراة ')+number(2*m.slot_no-1+i)+t(' in round ',' من الجولة ')+number(m.round_no-1):t('To be decided','لم يُحدّد بعد');
   const row=node('div','tb-team',node('bdi','',name));
   if(teams.get(id)?.color)row.prepend(identityMark(teams.get(id).color));
   if(id&&id===m.winner)row.append(node('small','',t('Winner','الفائز')));
   if(id&&['playing','completed'].includes(m.status))row.append(node('strong','',number(i?m.score_b:m.score_a)));
   box.append(row);
  }
  return box;
 }
 const scroll=node('div','tb-scroll');scroll.tabIndex=0;scroll.setAttribute('role','region');scroll.setAttribute('aria-label',title);
 const tree=node('div','tb-tree');tree.dataset.fixed=String(fixed);
 const ordered=[...rounds].sort(([a],[b])=>a-b);
 const left=[],right=[];let center;
 function column(stage,items,side){
  const slots=node('div','tb-slots');
  for(const m of items)slots.append(node('div','tb-slot',card(m)));
  const col=node('section','tb-round',node('h3','',stage),slots);col.dataset.side=side;return col;
 }
 for(const [round,items] of ordered){
  items.sort((a,b)=>a.slot_no-b.slot_no);
  const stage=items.length===1?t('Final','النهائي'):items.length===2?t('Semifinals','نصف النهائي'):t('Round ','الجولة ')+number(round);
  if(items.length===1){center=column(stage,items,'center');continue;}
  const half=Math.ceil(items.length/2);
  left.push(column(stage,items.slice(0,half),'left'));right.unshift(column(stage,items.slice(half),'right'));
 }
 tree.classList.add('tb-mirrored');
 tree.append(...left,center||node('section','tb-round tb-future',node('h3','',t('Next draw','القرعة التالية'))),...right);
 scroll.append(tree);panel.append(scroll);
 if(!fixed&&!['completed','cancelled'].includes(state.phase))panel.append(node('p','ar-sub',t('The next round is drawn after this round finishes.','تُجرى قرعة الجولة التالية بعد اكتمال هذه الجولة.')));
 for(const m of bronze)panel.append(node('section','tb-bronze',node('h3','',t('Third-place playoff','مباراة المركز الثالث')),card(m)));
 return panel;
}

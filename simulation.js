import {mountArena} from './arena.js';
import {mountLiveArena} from './live-arena.js';
import {button,node} from './arena-tools.js';

export async function mountSimulation(ctx,id){
 const {rpc,root,t,signal}=ctx;
 const request=revision=>rpc('trivia_sim_frame',{p_run:id,p_revision:revision});
 let frame=await request(null),refresh,timeout,closed=false,running=true;
 if(signal.aborted)return;
 const body=node('div'),status=node('span'),bar=node('section','panel');
 status.setAttribute('role','status');
 const retry=button(t('Resume simulation','متابعة المحاكاة'),()=>{
  if(!running){running=true;retry.hidden=true;void advance();}
 });
 retry.hidden=true;
 bar.append(node('h1','',t('Admin simulation','محاكاة المسؤول')),status,retry);
 root.replaceChildren(bar,body);
 const live=frame.mode==='individual';
 let receivedAt=performance.now();
 const arenaCtx={...ctx,root:body,sdk:null,rememberGame:null,onRefreshReady(fn){refresh=fn;},
  rpc:(name,args)=>name===(live?'live_state':'trivia_state')?Promise.resolve({...frame.state,now:new Date(Date.parse(frame.state.now)+performance.now()-receivedAt).toISOString()}):rpc(name,args)};
 const cleanup=await (live?mountLiveArena:mountArena)(arenaCtx,(live?'live-watch/':'watch/')+frame.state.code);
 function schedule(){
  if(closed||signal.aborted)return;
  if(['completed','cancelled'].includes(frame.state.phase)){
   status.textContent=t('Simulation finished.','انتهت المحاكاة.');return;
  }
  status.textContent=t('Playing automatically','اللعب التلقائي جارٍ');
  timeout=setTimeout(advance,1800);
 }
 async function advance(){
  if(closed||signal.aborted)return;
  try{frame=await request(frame.revision);receivedAt=performance.now();if(closed||signal.aborted)return;await refresh();schedule();}
  catch(error){if(signal.aborted)return;running=false;status.textContent=String(error.message||error);retry.hidden=false;}
 }
 schedule();
 return ()=>{closed=true;clearTimeout(timeout);cleanup?.();};
}

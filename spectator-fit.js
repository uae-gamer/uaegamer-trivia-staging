// Measure the natural layout, including an opened bracket, before fitting it to the display.
export function spectatorFit(frame,content,signal){
 let animation=0,observer;
 const view=frame.ownerDocument.defaultView;
 const active=()=>document.fullscreenElement===frame||document.webkitFullscreenElement===frame||frame.classList.contains('screen-expanded');
 function measure(){
  animation=0;
  frame.classList.toggle('fit-screen',active());
  if(!active()){content.style.removeProperty('transform');return;}
  const width=Math.max(content.offsetWidth,content.scrollWidth,1);
  const height=Math.max(content.offsetHeight,content.scrollHeight,1);
  const availableHeight=frame.clientHeight-(frame.querySelector(':scope > .ar-error')?.offsetHeight||0);
  const scale=Math.max(.001,Math.min(1,frame.clientWidth/width,availableHeight/height));
  content.style.transform='translateX(-50%) scale('+scale+')';
 }
 function queue(){if(!signal.aborted&&!animation&&(active()||frame.classList.contains('fit-screen')))animation=view.requestAnimationFrame(measure);}
 for(const name of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(name,queue,{signal});
 document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&frame.classList.contains('screen-expanded')){
   frame.classList.remove('screen-expanded');queue();
  }
 },{signal});
 window.addEventListener('resize',queue,{signal});
 if(typeof ResizeObserver==='function'){observer=new ResizeObserver(queue);observer.observe(frame);observer.observe(content);}
 content.addEventListener('load',queue,{capture:true,signal});content.addEventListener('toggle',queue,{capture:true,signal});
 signal.addEventListener('abort',()=>{observer?.disconnect();if(animation)view.cancelAnimationFrame(animation);frame.classList.remove('fit-screen','screen-expanded');},{once:true});
 async function toggle(){
  if(frame.classList.contains('screen-expanded'))frame.classList.remove('screen-expanded');
  else if(active())await (document.exitFullscreen?document.exitFullscreen():document.webkitExitFullscreen());
  else {try{if(frame.requestFullscreen)await frame.requestFullscreen();else if(frame.webkitRequestFullscreen)await frame.webkitRequestFullscreen();else frame.classList.add('screen-expanded');}
   catch{frame.classList.add('screen-expanded');}}
  queue();
 }
 return {toggle,queue,active};
}

export const colors=["#2b70e3","#14e314","#fa1414","#59592b","#fa14b5","#14e3fa","#facc14","#1414fa","#fab5cc","#14b570","#9e1442","#cc702b","#145970","#cccc87","#b559fa","#87b514","#9e599e","#70b5fa","#9e8714","#fa1459","#709e87","#875959","#2b7014","#fa709e","#fa14fa","#fa87fa","#1442e3","#702b9e","#fab587","#b59efa","#14e370","#b51414","#14599e","#9ee387","#149e14","#145942","#fa9e14","#14ccb5","#429eb5","#9e422b","#9e1470","#9e7042","#8787b5","#b514b5","#fa7070","#fa1487","#9e14fa","#594270","#e3cc59","#cce314","#fa7014","#ccccfa","#879e42","#fa9ee3","#9ee3b5","#87e32b","#9ee3e3","#2b8759","#42429e","#e359b5","#b55970","#fab559","#8770fa","#fa5942","#b5879e","#b559cc","#e38787","#7014cc","#9e9e70","#1487e3","#59ccfa","#fa59fa","#872b59","#b5b514","#b5cc59","#cc9e87","#cc2b70","#70b570","#cc2b42","#704214","#9ee359","#707014","#4287b5","#429e42","#1459e3","#cc9e59","#872b87","#2b7070","#8770cc","#70e39e","#e3b5fa","#cc9e14","#42b5b5","#598742","#42cc2b","#149e87","#b52b9e","#7042cc","#faccb5","#fa8759","#b54214","#cc87fa","#cc1487","#9ecce3","#cc709e","#cc7059","#704259","#cc2bfa","#59cc59","#705914","#8714b5","#b587cc","#e3142b","#9eccb5","#425914","#70599e","#14e3b5","#8759cc","#9e709e","#8787fa","#9e7014","#598714","#e342cc","#145987","#facc87","#142be3","#70b542","#b5b5fa","#e39efa","#cc9ecc","#42b587","#1442b5","#9e5914","#cc70cc","#87b587","#cc8759","#e3cc9e","#e34214","#427042","#9e8742","#1459b5","#cc8714","#9e142b","#5987cc","#b57070","#cc70fa","#872b42","#7087e3","#59b514","#b5b559","#879e14","#fa9e59","#fa9e87","#708759","#7042fa","#7059fa","#cc5959","#70ccb5","#9e5942","#148742","#b5e39e","#14cc70","#70429e","#fab514","#9eb570","#9e1459","#cc2b59","#874242","#fa879e","#cc42e3","#b5cc9e","#872b70","#fa1470","#14e3e3","#145914","#87b5e3","#59879e","#e35970","#59cce3","#cc5942","#8787cc","#59709e","#9e42cc","#9e59b5","#9e7059","#e370b5","#148714","#b5e342","#14e39e","#fa8714","#149ee3","#70422b","#b54270","#cc9e9e","#fa7059","#fa149e","#149ecc","#b5592b","#cc8770","#70e359"];
export function colorPicker(form,label,current,used,t,limit=colors.length){
 const box=document.createElement('div'),picker=document.createElement('game-color-picker'),select=document.createElement('select');
 box.className='ar-field';select.setAttribute('aria-label',label);picker.append(select);box.append(label,picker);
 const taken=new Set(used);
 colors.slice(0,limit).forEach((color,index)=>{
  const option=document.createElement('option');option.value=color;
  option.textContent=t('Color ','اللون ')+(index+1)+' · '+color;
  option.disabled=taken.has(color);select.append(option);
 });
 select.value=colors.includes(current)&&!taken.has(current)?current:colors.slice(0,limit).find(c=>!taken.has(c))||'';
 select.dataset.suggest=String(!colors.slice(0,limit).includes(current)||taken.has(current));
 form.append(box);return select;
}

export function nameBadge(name,color){
 const badge=document.createElement('bdi');badge.dir='auto';badge.textContent=name;
 if(!/^#[0-9a-f]{6}$/i.test(color))return badge;
 const linear=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)/255).map(v=>v<=0.04045?v/12.92:((v+.055)/1.055)**2.4);
 const light=.2126*linear[0]+.7152*linear[1]+.0722*linear[2];
 badge.className='team-name-badge';
 badge.style.setProperty('background-color',color,'important');
 badge.style.setProperty('color',light>.179?'#000':'#fff','important');return badge;
}

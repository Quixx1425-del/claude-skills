{
// Tagesablauf: [Beginn in Stunden, Text]. Bis 16 Uhr, 60 Minuten Pause.
const DAY=[[7,'Besprechung, dann Zuschnitt für die Küche'],[8,'Kanten fräsen und Teile schleifen'],[9.5,'Frühstück, danach Schublade verleimen'],[11,'Üben: Zinken von Hand sägen'],[12.25,'Mittag, 45 Minuten'],[13,'Mit zum Kunden, Tür einbauen'],[15.25,'Werkstatt aufräumen und fegen'],[16,'Feierabend']];
const $=i=>document.getElementById(i),list=$('list'),day=$('day'),rule=$('rule'),mark=$('mark');
list.innerHTML=DAY.map(([t,x])=>`<li style="--t:${t-7}">${x}</li>`).join('');
rule.insertAdjacentHTML('beforeend',Array.from({length:9},(_,i)=>`<b style="top:${i/9*100}%">${i+7}</b>`).join(''));
const li=[...list.children];
const upd=()=>{const r=rule.getBoundingClientRect(),h=Math.min(9,Math.max(0,(innerHeight*.55-r.top)/r.height*9));
 mark.style.transform=`translateY(${h/9*r.height}px)`;
 let a=0;DAY.forEach(([t],i)=>{if(h+7>=t-.02)a=i});li.forEach((e,i)=>e.classList.toggle('on',i===a))};
addEventListener('scroll',upd,{passive:true});addEventListener('resize',upd);upd();
}

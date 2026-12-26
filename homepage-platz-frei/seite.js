{
const $=i=>document.getElementById(i),calm=matchMedia('(prefers-reduced-motion:reduce)');
// Selbsttest
const Q=['Das Gehalt steht für jedes Lehrjahr da','Man sieht, was Azubis den Tag über machen','Es gibt eine Person mit Name und Telefonnummer','Echte Fotos aus dem Betrieb, keine gekauften','Startdatum und freie Plätze sind aktuell','Melden geht ohne Anschreiben und Formular'];
const SAY=['Haken Sie an, was schon da ist.','Da fehlt noch viel. Fangen Sie mit dem Gehalt an.','Ein Anfang. Die wichtigsten Angaben fehlen noch.','Halb geschafft. Oft sind die Lücken schnell gefüllt.','Schon gut. Es fehlen nur Kleinigkeiten.','Fast alles da. Dafür brauchen Sie uns kaum.','Alles da. Sie brauchen uns nicht.'];
$('qs').innerHTML=Q.map((q,i)=>`<label><input type="checkbox" id="q${i}">${q}</label>`).join('');
const boxes=[...document.querySelectorAll('#qs input')];
const score=()=>{const n=boxes.filter(b=>b.checked).length;$('num').textContent=n+' von 6';$('say').textContent=SAY[n]};
let save=[];try{save=JSON.parse(localStorage.getItem('platzfrei-test'))||[]}catch{}
boxes.forEach((b,i)=>b.checked=!!save[i]);score();
$('qs').addEventListener('change',()=>{score();try{localStorage.setItem('platzfrei-test',JSON.stringify(boxes.map(b=>b.checked)))}catch{}});

// Handy: 72 Einzelbilder der Beispielseite, vom Scrollen gesteuert
const N=72,cx=$('film').getContext('2d'),img=[],ok=[];let shown=-1;
const draw=f=>{let k=Math.round(f);while(k>0&&!ok[k])k--;if(!ok[k]||k===shown)return;shown=k;cx.drawImage(img[k],0,0,468,1013)};
const load=i=>{img[i]=new Image;img[i].onload=()=>{ok[i]=1;ask()};img[i].src=`film/${i}.webp`};
load(0);const rest=()=>{for(let i=1;i<N;i++)load(i)};document.readyState==='complete'?rest():addEventListener('load',rest);
const KEY=[[0,0],[1.75,0],[2,17],[2.5,35],[3,43.5],[3.5,57],[4,71]];
const at=s=>{for(let i=1;i<KEY.length;i++)if(s<=KEY[i][0]){const[a,x]=KEY[i-1],[b,y]=KEY[i];return x+(y-x)*(s-a)/(b-a)}return 71};
const cl=(a,b,v)=>Math.min(1,Math.max(0,(v-a)/(b-a)));
const steps=[...document.querySelectorAll('.step')];let tops=[],cur=-1,raf=0;
const measure=()=>{tops=steps.map(e=>e.offsetTop-steps[0].offsetTop)};
const goal=()=>{const y=scrollY;let i=0;while(i<3&&y>=tops[i+1])i++;const s=i+cl(tops[i],tops[i+1],y);return calm.matches?Math.round(s):s};
const tick=()=>{raf=0;const g=goal();cur=cur<0||calm.matches?g:cur+(g-cur)*.2;if(Math.abs(g-cur)<.001)cur=g;
 const a=cl(.4,.9,cur),b=cl(1.25,1.75,cur);
 $('old').style.clipPath=`inset(${b*100}% 0 ${(1-a)*100}% 0)`;
 const e=$('edge'),on=(a>0&&a<1)||(b>0&&b<1);e.style.opacity=on?1:0;e.style.top=(b>0?b:a)*100+'%';
 $('phone').style.setProperty('--ry',(-16+cur*8)+'deg');$('phone').style.setProperty('--rx',(5-cur*1.6)+'deg');
 draw(at(cur));if(cur!==g)ask()};
const ask=()=>{raf||=requestAnimationFrame(tick)};
addEventListener('scroll',ask,{passive:true});addEventListener('resize',()=>{measure();ask()});calm.addEventListener('change',ask);
document.fonts?.ready.then(()=>{measure();ask()});measure();ask();
}

(function () {
'use strict';
const $=s=>document.querySelector(s);
const LUT=new Float32Array(256);for(let i=0;i<256;i++){const v=i/255;LUT[i]=v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4}
const OL=new Uint8Array(4097);for(let i=0;i<=4096;i++){const v=i/4096;OL[i]=Math.round(255*(v<=0.0031308?12.92*v:1.055*v**(1/2.4)-0.055))}
const fast=v=>OL[v<=0?0:v>=1?4096:(v*4096)|0];
const lum=(r,g,b)=>0.2126*r+0.7152*g+0.0722*b;
function lin2lab(r,g,b){const f=t=>t>0.008856?Math.cbrt(t):7.787*t+16/116;const fx=f((0.4124*r+0.3576*g+0.1805*b)/0.95047),fy=f(0.2126*r+0.7152*g+0.0722*b),fz=f((0.0193*r+0.1192*g+0.9505*b)/1.08883);return[116*fy-16,500*(fx-fy),200*(fy-fz)]}
function lab2lin(L,a,b){const fy=(L+16)/116,fi=t=>{const t3=t*t*t;return t3>0.008856?t3:(t-16/116)/7.787};const x=fi(fy+a/500)*0.95047,y=fi(fy),z=fi(fy-b/200)*1.08883;return[3.2406*x-1.5372*y-0.4986*z,-0.9689*x+1.8758*y+0.0415*z,0.0557*x-0.204*y+1.057*z]}
const hex2lin=h=>[1,3,5].map(i=>LUT[parseInt(h.substr(i,2),16)]);
const lin2hex=c=>'#'+c.map(v=>fast(v).toString(16).padStart(2,'0')).join('').toUpperCase();
const norm=v=>{const g=Math.cbrt(v[0]*v[1]*v[2])||1;return v.map(x=>x/g)};

const FIN={matte:{n:'哑光',a:.92,tex:.45,gloss:0,sheer:0},satin:{n:'缎光/滋润',a:.7,tex:.75,gloss:.15,sheer:0},gloss:{n:'唇釉',a:.55,tex:.85,gloss:.5,sheer:0},tint:{n:'染唇液',a:.35,tex:.95,gloss:.05,sheer:1},balm:{n:'润色唇膏',a:.22,tex:1,gloss:.3,sheer:1}};
const PAL=[['正红','#C41E3A'],['番茄红','#E2412B'],['烂番茄','#A8432F'],['枫叶棕','#8E3B2E'],['车厘子','#7B1E33'],['梅子','#7E2D55'],['玫瑰粉','#D6577A'],['珊瑚','#F06A5E'],['蜜桃','#F2957F'],['豆沙','#B5676B'],['奶茶','#B98A7A'],['裸粉','#D9A3A0']];
const S={base:null,W:0,H:0,diff:null,casts:{auto:[1,1,1],dual:null,pick:null},castMode:'auto',box:null,mask:null,lip:null,hex:'#C41E3A',finish:'satin',alpha:.7,sens:0,showMask:false,correct:false,peek:false,view:'photo',picking:false,last:null};
const cv=$('#cv'),ctx=cv.getContext('2d',{willReadFrequently:true});
function setKids(el,kids){while(el.firstChild)el.removeChild(el.firstChild);kids.forEach(k=>el.appendChild(k))}
const msg=t=>{$('#msg').textContent=t||''};
const cast=()=>S.casts[S.castMode]||[1,1,1];

function grayWorld(img){const d=img.data;let s=[0,0,0];for(let i=0;i<d.length;i+=8){const r=LUT[d[i]],g=LUT[d[i+1]],b=LUT[d[i+2]],y=lum(r,g,b);if(y>.03&&y<.92){s[0]+=r;s[1]+=g;s[2]+=b}}return norm(norm(norm(s).map(v=>Math.sqrt(v))).map(v=>Math.max(.92,Math.min(1.08,v))))}

function setPhoto(img){
  S.base=img;S.W=img.width;S.H=img.height;S.diff=null;S.box=null;S.mask=null;S.lip=null;S.view='photo';
  S.casts={none:[1,1,1],auto:grayWorld(img),dual:null,pick:null};S.castMode='none';S.shown=null;
  cv.width=S.W;cv.height=S.H;cv.hidden=false;$('#empty').hidden=true;$('#stageBar').hidden=false;$('#saveBar').hidden=false;$('.stage').classList.add('has');document.body.classList.add('loaded');document.body.classList.remove('lipped');
  $('#diffBtn').hidden=true;$('#diag').hidden=true;
  ui();render();msg('照片已载入。接下来在照片上拖框圈住嘴唇。');
}
function fromSource(src,w,h){const k=Math.min(1,1000/Math.max(w,h)),W=Math.round(w*k),H=Math.round(h*k),c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');x.drawImage(src,0,0,W,H);return x.getImageData(0,0,W,H)}
function loadFile(f,cb){if(!f)return;const u=URL.createObjectURL(f),im=new Image();im.onload=()=>{cb(im);URL.revokeObjectURL(u)};im.onerror=()=>msg('这张图片打不开，换一张试试（HEIC 格式可能不支持）。');im.src=u}

function blur(src,w,h,r){const t=new Float32Array(w*h),o=new Float32Array(w*h),k=2*r+1;
  for(let y=0;y<h;y++){const b=y*w;let a=0;for(let x=-r;x<=r;x++)a+=src[b+Math.min(w-1,Math.max(0,x))];for(let x=0;x<w;x++){t[b+x]=a/k;a+=src[b+Math.min(w-1,x+r+1)]-src[b+Math.max(0,x-r)]}}
  for(let x=0;x<w;x++){let a=0;for(let y=-r;y<=r;y++)a+=t[Math.min(h-1,Math.max(0,y))*w+x];for(let y=0;y<h;y++){o[y*w+x]=a/k;a+=t[Math.min(h-1,y+r+1)*w+x]-t[Math.max(0,y-r)*w+x]}}
  return o}
function keepBig(m,w,h){const lab=new Int32Array(w*h),sizes=[0];let id=0;
  for(let i=0;i<w*h;i++){if(!m[i]||lab[i])continue;id++;let n=0;const st=[i];lab[i]=id;
    while(st.length){const p=st.pop();n++;const x=p%w,y=(p-x)/w;for(const q of[x>0?p-1:-1,x<w-1?p+1:-1,y>0?p-w:-1,y<h-1?p+w:-1])if(q>=0&&m[q]&&!lab[q]){lab[q]=id;st.push(q)}}
    sizes.push(n)}
  const mx=Math.max(0,...sizes),o=new Float32Array(w*h);for(let i=0;i<w*h;i++)if(lab[i]&&sizes[lab[i]]>=mx*.2)o[i]=1;return o}

function segment(){
  const B=S.box,d=S.base.data,W=S.W;if(!B)return;
  const bw=B.w,bh=B.h,n=bw*bh,L=new Float32Array(n),A=new Float32Array(n),hist=new Float64Array(80);
  for(let y=0;y<bh;y++)for(let x=0;x<bw;x++){const i=((B.y+y)*W+B.x+x)*4,j=y*bw+x,l=lin2lab(LUT[d[i]],LUT[d[i+1]],LUT[d[i+2]]);L[j]=l[0];A[j]=l[1];hist[Math.max(0,Math.min(79,Math.round(l[1]+10)))]++}
  let sum=0;for(let k=0;k<80;k++)sum+=k*hist[k];let sB=0,wB=0,best=-1,thr=40;
  for(let k=0;k<80;k++){wB+=hist[k];if(!wB)continue;const wF=n-wB;if(!wF)break;sB+=k*hist[k];const v=wB*wF*(sB/wB-(sum-sB)/wF)**2;if(v>best){best=v;thr=k}}
  const t=thr-10-S.sens;let m=new Float32Array(n);for(let i=0;i<n;i++)m[i]=A[i]>t&&L[i]>15?1:0;
  m=blur(m,bw,bh,Math.max(1,Math.round(bw/50)));for(let i=0;i<n;i++)m[i]=m[i]>.5?1:0;
  m=keepBig(m,bw,bh);
  const r2=Math.max(1,Math.round(bw/90));S.mask=blur(blur(m,bw,bh,r2),bw,bh,r2);
  const ls=[];for(let i=0;i<n;i++)if(m[i])ls.push(L[i]);
  if(ls.length<30){S.lip=null;msg('没识别到嘴唇：试试调大灵敏度，或把框拖得更贴近嘴唇。');return}
  ls.sort((a,b)=>a-b);const q=p=>ls[Math.floor(p*(ls.length-1))],lo=q(.1),hi=q(.9);
  let s=[0,0,0],c=0;for(let y=0;y<bh;y++)for(let x=0;x<bw;x++){const j=y*bw+x;if(!m[j]||L[j]<lo||L[j]>hi)continue;const i=((B.y+y)*W+B.x+x)*4;s[0]+=LUT[d[i]];s[1]+=LUT[d[i+1]];s[2]+=LUT[d[i+2]];c++}
  S.lip={Lm:q(.5),p85:q(.85),lo,hi,lin:s.map(v=>v/c),cover:ls.length/n};msg('');
}

function render(){if(!S.base)return;const out=build(S.peek,S.showMask,S.view);ctx.putImageData(out,0,0);S.last=out;if(S.box&&!S.peek)rect(S.box.x,S.box.y,S.box.w,S.box.h)}
function build(pk,showM,view){
  const W=S.W,H=S.H,src=view==='diff'&&S.diff?S.diff:S.base,out=new ImageData(new Uint8ClampedArray(src.data),W,H),d=out.data,c=cast();
  if(!pk&&S.lip&&view==='photo'){let acc=[0,0,0],an=0;
    const f=FIN[S.finish],a=S.alpha,T=hex2lin(S.hex),Tp=lin2lab(T[0]*c[0],T[1]*c[1],T[2]*c[2]),B=S.box,m=S.mask,lip=S.lip;
    for(let y=0;y<B.h;y++)for(let x=0;x<B.w;x++){const mj=m[y*B.w+x],w=mj*a;if(w<.004)continue;const i=((B.y+y)*W+B.x+x)*4,P=lin2lab(LUT[d[i]],LUT[d[i+1]],LUT[d[i+2]]);
      const tL=Tp[0]+(P[0]-lip.Lm)*f.tex;let qL=P[0]+(tL-P[0])*w;const qa=P[1]+(Tp[1]-P[1])*w,qb=P[2]+(Tp[2]-P[2])*w;
      if(f.sheer)qL=Math.min(qL,P[0]+4*mj);if(f.gloss&&P[0]>lip.p85)qL+=f.gloss*(P[0]-lip.p85)*1.5*mj;
      const o=lab2lin(qL,qa,qb);d[i]=fast(o[0]);d[i+1]=fast(o[1]);d[i+2]=fast(o[2]);
      if(mj>.9&&P[0]>=lip.lo&&P[0]<=lip.hi){acc[0]+=o[0];acc[1]+=o[1];acc[2]+=o[2];an++}}
    S.shown=an?acc.map(v=>v/an):null;
  }
  if(S.correct&&view==='photo')for(let i=0;i<d.length;i+=4){d[i]=fast(LUT[d[i]]/c[0]);d[i+1]=fast(LUT[d[i+1]]/c[1]);d[i+2]=fast(LUT[d[i+2]]/c[2])}
  if(showM&&S.mask&&!pk){const B=S.box;for(let y=0;y<B.h;y++)for(let x=0;x<B.w;x++){const k=S.mask[y*B.w+x]*.55;if(k<.01)continue;const i=((B.y+y)*W+B.x+x)*4;d[i]+=(40-d[i])*k;d[i+1]+=(220-d[i+1])*k;d[i+2]+=(140-d[i+2])*k}}
  return out;
}
function rect(x,y,w,h){ctx.save();ctx.lineWidth=Math.max(2,S.W/300);ctx.setLineDash([ctx.lineWidth*4,ctx.lineWidth*3]);ctx.strokeStyle='#fff';ctx.shadowColor='#000a';ctx.shadowBlur=4;ctx.strokeRect(x,y,w,h);ctx.restore()}

function chip(hex,title,sub){const e=document.createElement('div');e.className='chip';const dt=document.createElement('span');dt.className='dot';dt.style.background=hex;const t=document.createElement('div');const b=document.createElement('b');b.textContent=title;t.append(b,document.createTextNode(sub));e.append(dt,t);return e}
function ui(){
  const c=cast();
  document.querySelectorAll('[data-cast]').forEach(b=>{b.setAttribute('aria-pressed',b.dataset.cast===S.castMode);if(b.dataset.cast==='dual')b.disabled=!S.casts.dual});
  $('[data-cast=pick]').textContent=S.picking?'请点照片里的白色物体…':'点选白色物体';
  if(S.base&&S.castMode==='none')$('#castTxt').textContent='当前不做偏色校正，口红按原色叠到照片上。照片明显偏黄或偏蓝时，用“点选白色物体”校正最准。';
  else if(S.base){const warm=c[0]/c[2];$('#castTxt').textContent=`照片的光线大约是：红 ×${c[0].toFixed(2)}，绿 ×${c[1].toFixed(2)}，蓝 ×${c[2].toFixed(2)}（${warm>1.08?'偏暖、偏黄':warm<.93?'偏冷、偏蓝':'接近中性'}）。`+(S.castMode==='auto'?'自动估计只是粗略猜测，人脸多的照片容易判断偏暖。':'')}
  const lc=$('#lipChips'),rc=$('#resChips');setKids(lc,[]);setKids(rc,[]);
  if(S.lip){const raw=S.lip.lin,cor=raw.map((v,i)=>v/c[i]);lc.append(chip(lin2hex(raw),'照片里的唇色',lin2hex(raw)),chip(lin2hex(cor),'去偏色后的唇色',lin2hex(cor)));
    const ph=predict();rc.append(chip(S.hex,'口红本色',S.hex),chip(ph,'预计上嘴色',ph+'（中性光下）'));
    if(S.shown){const sh=S.correct?S.shown.map((v,i)=>v/c[i]):S.shown,h=lin2hex(sh);rc.append(chip(h,'照片里显示的上嘴色',h+'（嘴唇平均色）'))}}
  else rc.append(chip(S.hex,'口红本色',S.hex));
  document.querySelectorAll('.sw').forEach(b=>b.setAttribute('aria-pressed',b.dataset.hex===S.hex));
  document.querySelectorAll('[data-fin]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.fin===S.finish));
  $('#alpha').value=Math.round(S.alpha*100);$('#alphaO').textContent=Math.round(S.alpha*100)+'%';
}
const redo=()=>{render();ui();document.body.classList.toggle('lipped',!!S.lip)};
const lipCor=()=>{const c=cast();return S.lip.lin.map((v,i)=>v/c[i])};
function predict(){const f=FIN[S.finish],T=lin2lab(...hex2lin(S.hex)),Lp=lin2lab(...lipCor()),a=S.alpha;let L=Lp[0]+(T[0]-Lp[0])*a;if(f.sheer)L=Math.min(L,Lp[0]+4);return lin2hex(lab2lin(L,Lp[1]+(T[1]-Lp[1])*a,Lp[2]+(T[2]-Lp[2])*a))}

/* palette & finish */
$('#pal').innerHTML=PAL.map(([n,h])=>`<button class="sw" data-hex="${h}" style="background:${h}" aria-label="${n} ${h}" title="${n}"></button>`).join('');
$('#fin').innerHTML=Object.entries(FIN).map(([k,f])=>`<button class="btn" data-fin="${k}">${f.n}</button>`).join('');
$('#pal').addEventListener('click',e=>{const b=e.target.closest('.sw');if(b){S.hex=b.dataset.hex;$('#custom').value=S.hex.toLowerCase();redo()}});
$('#fin').addEventListener('click',e=>{const b=e.target.closest('[data-fin]');if(b){S.finish=b.dataset.fin;S.alpha=FIN[S.finish].a;redo()}});
$('#custom').addEventListener('input',e=>{S.hex=e.target.value.toUpperCase();redo()});
$('#alpha').addEventListener('input',e=>{S.alpha=e.target.value/100;redo()});
$('#sens').addEventListener('input',e=>{S.sens=+e.target.value;$('#sensO').textContent=e.target.value;if(S.box){segment();redo()}});

/* swatch picker */
const swc=$('#swc'),sx=swc.getContext('2d',{willReadFrequently:true});
$('#swBtn').onclick=()=>$('#swIn').click();
$('#swIn').onchange=e=>loadFile(e.target.files[0],im=>{const k=Math.min(1,700/Math.max(im.width,im.height));swc.width=Math.round(im.width*k);swc.height=Math.round(im.height*k);sx.drawImage(im,0,0,swc.width,swc.height);swc.hidden=false;$('#swHint').hidden=false;e.target.value=''});
swc.addEventListener('click',e=>{const r=swc.getBoundingClientRect(),x=Math.round((e.clientX-r.left)*swc.width/r.width),y=Math.round((e.clientY-r.top)*swc.height/r.height);
  const d=sx.getImageData(Math.max(0,x-3),Math.max(0,y-3),7,7).data;let s=[0,0,0],n=0;for(let i=0;i<d.length;i+=4){s[0]+=LUT[d[i]];s[1]+=LUT[d[i+1]];s[2]+=LUT[d[i+2]];n++}
  S.hex=lin2hex(s.map(v=>v/n));$('#custom').value=S.hex.toLowerCase();redo();msg('已从试色图取色：'+S.hex)});

/* photo inputs */
$('#shootBtn').onclick=()=>$('#shootIn').click();$('#albumBtn').onclick=()=>$('#albumIn').click();
for(const id of['#shootIn','#albumIn'])$(id).onchange=e=>loadFile(e.target.files[0],im=>{setPhoto(fromSource(im,im.naturalWidth,im.naturalHeight));e.target.value=''});

/* canvas interaction */
let drag=null;const pt=e=>{const r=cv.getBoundingClientRect();return{x:Math.max(0,Math.min(S.W-1,(e.clientX-r.left)*S.W/r.width)),y:Math.max(0,Math.min(S.H-1,(e.clientY-r.top)*S.H/r.height))}};
cv.addEventListener('pointerdown',e=>{if(!S.base||S.view==='diff')return;cv.setPointerCapture(e.pointerId);const p=pt(e);drag={x0:p.x,y0:p.y,x1:p.x,y1:p.y}});
cv.addEventListener('pointermove',e=>{if(!drag)return;const p=pt(e);drag.x1=p.x;drag.y1=p.y;ctx.putImageData(S.last,0,0);rect(Math.min(drag.x0,drag.x1),Math.min(drag.y0,drag.y1),Math.abs(drag.x1-drag.x0),Math.abs(drag.y1-drag.y0))});
cv.addEventListener('pointerup',e=>{if(!drag)return;const g=drag;drag=null;const w=Math.abs(g.x1-g.x0),h=Math.abs(g.y1-g.y0);
  if(w<S.W/60&&h<S.H/60){if(S.picking)pickWhite(g.x0,g.y0);else render();return}
  if(S.picking){S.picking=false;ui()}
  S.box={x:Math.round(Math.min(g.x0,g.x1)),y:Math.round(Math.min(g.y0,g.y1)),w:Math.max(8,Math.round(w)),h:Math.max(8,Math.round(h))};
  S.box.w=Math.min(S.box.w,S.W-S.box.x);S.box.h=Math.min(S.box.h,S.H-S.box.y);segment();redo()});
cv.addEventListener('pointercancel',()=>{drag=null;render()});
function pickWhite(x,y){const d=S.base.data;let s=[0,0,0];for(let j=-3;j<=3;j++)for(let i=-3;i<=3;i++){const xx=Math.max(0,Math.min(S.W-1,Math.round(x)+i)),yy=Math.max(0,Math.min(S.H-1,Math.round(y)+j)),k=(yy*S.W+xx)*4;s[0]+=LUT[d[k]];s[1]+=LUT[d[k+1]];s[2]+=LUT[d[k+2]]}
  S.picking=false;if(lum(...s)/49<.06){msg('这个位置太暗了，请点一块明亮的白色或浅灰色区域。');ui();return}
  S.casts.pick=norm(s);S.castMode='pick';msg('已用你点的位置当作白色参照。');redo()}
document.querySelectorAll('[data-cast]').forEach(b=>b.onclick=()=>{if(!S.base)return msg('先载入一张照片。');const m=b.dataset.cast;
  if(m==='pick'){S.picking=true;msg('在照片上点一下白纸、白墙或白衣服之类的白色物体。');if(S.casts.pick)S.castMode='pick'}else{S.picking=false;S.castMode=m}redo()});

/* stage buttons */
const peek=v=>{S.peek=v;render()};
$('#peek').addEventListener('pointerdown',()=>peek(true));for(const ev of['pointerup','pointerleave','pointercancel'])$('#peek').addEventListener(ev,()=>S.peek&&peek(false));
$('#maskBtn').onclick=e=>{S.showMask=!S.showMask;e.currentTarget.setAttribute('aria-pressed',S.showMask);render()};
$('#corrBtn').onclick=e=>{S.correct=!S.correct;e.currentTarget.setAttribute('aria-pressed',S.correct);redo()};
$('#diffBtn').onclick=e=>{S.view=S.view==='diff'?'photo':'diff';e.currentTarget.setAttribute('aria-pressed',S.view==='diff');render()};

/* zoom view */
let zRes='',zOrig='';
$('#zoomBtn').onclick=()=>{if(!S.base)return;const v=S.view;zRes=toCanvas(build(false,false,v)).toDataURL('image/jpeg',.92);zOrig=toCanvas(build(true,false,v)).toDataURL('image/jpeg',.92);
  const im=$('#zImg');im.src=zRes;im.classList.remove('big');$('#zoom').hidden=false};
$('#zImg').onclick=e=>e.currentTarget.classList.toggle('big');
$('#zX').onclick=()=>{$('#zoom').hidden=true;$('#zImg').src='';zRes=zOrig=''};
$('#zPeek').addEventListener('pointerdown',()=>{if(zOrig)$('#zImg').src=zOrig});
for(const ev of['pointerup','pointerleave','pointercancel'])$('#zPeek').addEventListener(ev,()=>{if(zRes)$('#zImg').src=zRes});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#zoom').hidden)$('#zX').click()});

/* save result */
function toCanvas(img){const c=document.createElement('canvas');c.width=img.width;c.height=img.height;c.getContext('2d').putImageData(img,0,0);return c}
function makeCompare(){
  const W=S.W,H=S.H,u=Math.max(1,W/600),gap=Math.round(12*u),foot=Math.round(150*u),c=document.createElement('canvas');c.width=W*2+gap*3;c.height=H+gap*2+foot;
  const x=c.getContext('2d'),F='"Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif';x.fillStyle='#fffafa';x.fillRect(0,0,c.width,c.height);
  x.drawImage(toCanvas(build(true,false,'photo')),gap,gap);x.drawImage(toCanvas(build(false,false,'photo')),W+gap*2,gap);
  const tag=(t,px)=>{x.font=`600 ${Math.round(18*u)}px ${F}`;const w=x.measureText(t).width+20*u;x.fillStyle='#000a';x.fillRect(px+10*u,gap+10*u,w,32*u);x.fillStyle='#fff';x.textBaseline='middle';x.fillText(t,px+20*u,gap+26*u)};
  tag('原图',gap);tag('上嘴预览',W+gap*2);
  const items=[['我的唇色',lin2hex(lipCor())],['口红本色',S.hex],['预计上嘴色',predict()]];
  let px=gap,py=H+gap*2+20*u,r=26*u;x.textBaseline='middle';
  for(const [t,col] of items){x.fillStyle=col;x.beginPath();x.arc(px+r,py+r,r,0,7);x.fill();x.fillStyle='#22090f';x.font=`600 ${Math.round(17*u)}px ${F}`;x.fillText(t,px+r*2+10*u,py+r-10*u);x.fillStyle='#7d5560';x.font=`${Math.round(15*u)}px ${F}`;
    x.fillText(col,px+r*2+10*u,py+r+12*u);px+=Math.round(230*u)}
  x.fillStyle='#7d5560';x.font=`${Math.round(15*u)}px ${F}`;x.fillText(`质地：${FIN[S.finish].n}　覆盖力：${Math.round(S.alpha*100)}%　仅供参考，实际颜色受光线和屏幕影响`,gap,py+r*2+30*u);
  return c}
/* 保存到相册：只用容器 JS API（在线文档 §3.4 / §3.21）。网页下载在容器内被禁用 */
let saving=false;
async function saveToAlbum(c){
  if(saving)return;
  const mt=window.xhs&&window.xhs.miniTool;
  if(!mt)return webSave(c);
  saving=true;$('#saveOne').disabled=$('#saveCmp').disabled=true;msg('正在保存…');
  try{
    const dataUrl=c.toDataURL('image/jpeg',.92),bv=await getBuildVersion();
    if(isClientVersionAtLeast(bv,9560)&&typeof mt.saveMediaToPhotosAlbum==='function'){
      const r=await mt.saveMediaToPhotosAlbum({items:[{type:'image',filePath:dataUrl}]}),it=r&&r.results&&r.results[0];
      msg(it&&it.errCode===0?'已保存到相册。':'没有保存成功'+(it&&it.errMsg?'：'+it.errMsg:'')+'。');
    }else if(isClientVersionAtLeast(bv,9420)&&typeof mt.saveImageToPhotosAlbum==='function'){
      let path=dataUrl;
      if(typeof mt.writeTempFile==='function'){try{const t=await mt.writeTempFile({data:dataUrl});if(t&&typeof t.filePath==='string'&&t.filePath)path=t.filePath}catch(e){path=dataUrl}}
      await mt.saveImageToPhotosAlbum({filePath:path});msg('已保存到相册。');
    }else msg(bv===null?'无法确认小红书 App 版本，暂时不能保存。请更新 App 后重试。':'当前小红书 App 版本不支持保存到相册，请更新后重试。');
  }catch(e){msg(e&&e.errCode===20001?'没有相册权限：请在系统设置里允许小红书访问相册后重试。':'没有保存成功'+(e&&e.errMsg?'：'+e.errMsg:'')+'。')}
  finally{saving=false;$('#saveOne').disabled=$('#saveCmp').disabled=false}
}
$('#saveOne').addEventListener('click',()=>{if(!S.base)return;if(!S.lip)return msg('先在照片上框选嘴唇，再保存效果图。');saveToAlbum(toCanvas(build(false,false,'photo')))});
$('#saveCmp').addEventListener('click',()=>{if(!S.base)return;if(!S.lip)return msg('先在照片上框选嘴唇，再保存对比图。');saveToAlbum(makeCompare())});

/* demo image */
$('#demoBtn').onclick=()=>{const W=720,H=540,c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');
  const g=x.createRadialGradient(W*.45,H*.35,40,W/2,H/2,W*.7);g.addColorStop(0,'#f3cbb2');g.addColorStop(1,'#c98f74');x.fillStyle=g;x.fillRect(0,0,W,H);
  const cx=W/2,cy=H*.55;x.fillStyle='#b8646a';x.beginPath();x.moveTo(cx-150,cy);x.bezierCurveTo(cx-90,cy-70,cx-40,cy-62,cx,cy-40);x.bezierCurveTo(cx+40,cy-62,cx+90,cy-70,cx+150,cy);x.bezierCurveTo(cx+80,cy+6,cx-80,cy+6,cx-150,cy);x.fill();
  x.fillStyle='#a8565e';x.beginPath();x.moveTo(cx-150,cy);x.bezierCurveTo(cx-80,cy+8,cx+80,cy+8,cx+150,cy);x.bezierCurveTo(cx+90,cy+95,cx-90,cy+95,cx-150,cy);x.fill();
  x.strokeStyle='#5a2a2e';x.lineWidth=3;x.beginPath();x.moveTo(cx-150,cy);x.bezierCurveTo(cx-80,cy+8,cx+80,cy+8,cx+150,cy);x.stroke();
  const hl=x.createRadialGradient(cx+10,cy+42,4,cx+10,cy+42,60);hl.addColorStop(0,'#ffffff88');hl.addColorStop(1,'#ffffff00');x.fillStyle=hl;x.fillRect(cx-80,cy,160,90);
  const im=x.getImageData(0,0,W,H),d=im.data;for(let i=0;i<d.length;i+=4){const n=(Math.random()-.5)*10;d[i]+=n;d[i+1]+=n;d[i+2]+=n}
  setPhoto(im);S.box={x:cx-175|0,y:cy-90|0,w:350,h:200};segment();redo();msg('这是画出来的示例图，换成你自己的照片效果才有意义。')};

/* dual capture */
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
$('#dualBtn').onclick=async()=>{
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)return msg('当前环境用不了摄像头，请改用“拍照”或“从相册选”。');
  let st;try{st=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:1280},height:{ideal:960}},audio:false})}
  catch(err){return msg(err&&(err.name==='NotAllowedError'||err.name==='SecurityError')?'没有摄像头权限：请允许使用摄像头后重试，或改用“拍照”“从相册选”。':'打不开摄像头（'+(err&&err.name||'未知原因')+'），请改用“拍照”或“从相册选”。')}
  const cap=$('#cap'),v=$('#capVid'),num=$('#capNum'),txt=$('#capTxt'),btns=$('#capBtns');
  v.srcObject=st;cap.className='';cap.hidden=false;v.style.opacity=1;btns.hidden=false;num.textContent='';
  txt.textContent='屏幕亮度调到最高，关掉护眼/夜间模式。脸放在预览框中间、靠近屏幕。点“开始”后保持不动约 4 秒，屏幕会闪一下黑。';
  try{await v.play()}catch(e){}
  const go=await new Promise(r=>{$('#capGo').onclick=()=>r(true);$('#capX').onclick=()=>r(false)});
  const end=()=>{st.getTracks().forEach(t=>t.stop());cap.hidden=true};
  if(!go)return end();
  btns.hidden=true;v.style.opacity=.01;txt.textContent='';
  for(let i=3;i>0;i--){num.textContent=i;await sleep(800)}num.textContent='';
  const tr=st.getVideoTracks()[0],grab=()=>fromSource(v,v.videoWidth,v.videoHeight);
  await sleep(200);const pre=meanY(grab());
  const lock=await lockCamera(tr);
  await sleep(lock.applied?800:300);
  let w1=grab();
  if(lock.applied&&meanY(w1)<pre*.6){ // 锁定后画面明显变暗：这台手机的手动模式不可靠，退回自动
    try{await tr.applyConstraints({advanced:[{exposureMode:'continuous',whiteBalanceMode:'continuous'}]})}catch(e){}
    lock.text='锁定后画面变暗，已改回自动';await sleep(800);w1=grab();
  }
  cap.className='black';await sleep(500);const k=grab();cap.className='';await sleep(500);const w2=grab();
  end();processDual(w1,k,w2,lock.text)};

function meanY(img){const d=img.data;let s=0,n=0;for(let i=0;i<d.length;i+=16){s+=lum(LUT[d[i]],LUT[d[i+1]],LUT[d[i+2]]);n++}return n?s/n:0}
/* 锁定曝光/白平衡：沿用当前自动测得的数值切到手动，避免退回默认的短曝光（画面发黑） */
async function lockCamera(tr){
  const r={applied:false,text:'不支持（相机会自动调曝光和白平衡）'};
  if(!tr||typeof tr.getCapabilities!=='function'||typeof tr.applyConstraints!=='function')return r;
  try{
    const cp=tr.getCapabilities()||{},cur=tr.getSettings?tr.getSettings():{},adv={},names=[];
    const has=(k,m)=>Array.isArray(cp[k])&&cp[k].indexOf(m)>=0;
    if(has('exposureMode','manual')){adv.exposureMode='manual';if(cp.exposureTime&&cur.exposureTime)adv.exposureTime=cur.exposureTime;if(cp.iso&&cur.iso)adv.iso=cur.iso;names.push('曝光')}
    if(has('whiteBalanceMode','manual')){adv.whiteBalanceMode='manual';if(cp.colorTemperature&&cur.colorTemperature)adv.colorTemperature=cur.colorTemperature;names.push('白平衡')}
    if(!names.length)return r;
    await tr.applyConstraints({advanced:[adv]});r.applied=true;r.text=names.join('、')+'已锁定';
  }catch(e){r.text='尝试锁定但失败（相机仍在自动调整）'}
  return r;
}

function processDual(w1,k,w2,lock){
  const W=w1.width,H=w1.height,a=w1.data,b=k.data,c=w2.data,n=W*H,df=new Float32Array(n*3),av=new Float32Array(n*3),ys=[],yc=[];
  let sD=[0,0,0],sL=[0,0,0],cnt=0,drift=0,tot=0,yD=0,yL=0;
  for(let p=0;p<n;p++){const i=p*4,x=p%W,y=(p-x)/W,ctr=x>W*.2&&x<W*.8&&y>H*.12&&y<H*.92;
    // 两张白屏取平均再减黑屏：黑屏夹在中间拍，能抵消一部分相机的缓慢漂移
    const l=[0,1,2].map(j=>(LUT[a[i+j]]+LUT[c[i+j]])/2),dr=[0,1,2].map(j=>Math.max(0,l[j]-LUT[b[i+j]]));
    for(let j=0;j<3;j++){df[p*3+j]=dr[j];av[p*3+j]=l[j]}
    if(!ctr)continue;const Y1=lum(LUT[a[i]],LUT[a[i+1]],LUT[a[i+2]]),Y2=lum(LUT[c[i]],LUT[c[i+1]],LUT[c[i+2]]),Ya=lum(l[0],l[1],l[2]),Yd=lum(dr[0],dr[1],dr[2]);
    drift+=Math.abs(Y1-Y2);tot+=Ya;ys.push(Yd);yc.push(Ya);
    if(Ya<.95&&Yd>.01){for(let j=0;j<3;j++){sD[j]+=dr[j];sL[j]+=l[j]}cnt++;yD+=Yd;yL+=Ya}}
  // 显示用照片：整体提亮到正常曝光（三通道同倍数，不改变颜色，也不影响偏色计算）
  yc.sort((x,y)=>x-y);const med=yc[yc.length>>1]||.18,gain=Math.max(1,Math.min(4,.18/Math.max(.005,med)));
  const tone=t=>t>.8?.8+.2*(1-Math.exp(-(t-.8)/.2)):t,photo=new ImageData(W,H);
  for(let p=0;p<n;p++){for(let j=0;j<3;j++)photo.data[p*4+j]=fast(tone(av[p*3+j]*gain));photo.data[p*4+3]=255}
  setPhoto(photo);
  ys.sort((x,y)=>x-y);const sc=.8/Math.max(.02,ys[Math.floor(ys.length*.98)]||.02),out=new ImageData(W,H);
  for(let p=0;p<n;p++){out.data[p*4]=fast(df[p*3]*sc);out.data[p*4+1]=fast(df[p*3+1]*sc);out.data[p*4+2]=fast(df[p*3+2]*sc);out.data[p*4+3]=255}
  S.diff=out;$('#diffBtn').hidden=false;$('#diffBtn').setAttribute('aria-pressed','false');
  const share=yL?yD/yL:0,stab=tot?Math.max(0,1-drift/tot):0,ok=cnt>300&&share>.04;
  if(ok){S.casts.dual=norm(sL.map((v,j)=>v/Math.max(1e-6,sD[j])));S.castMode='dual'}
  const lvl=share>=.4?'好':share>=.15?'一般':'偏弱',rows=[['屏幕光占比',(share*100).toFixed(0)+'%（'+lvl+'）'],['两张白屏一致度',(stab*100).toFixed(0)+'%'+(stab<.9?'（偏低，相机在自动调整）':'')],['相机锁定',lock],['画面提亮','×'+gain.toFixed(1)],['有效像素',String(cnt)]];
  const dg=$('#diag');setKids(dg,rows.map(([x,y])=>{const r=document.createElement('div'),s1=document.createElement('span'),s2=document.createElement('span');s1.textContent=x;s2.textContent=y;r.appendChild(s1);r.appendChild(s2);return r}));dg.hidden=false;
  msg(ok?(share<.15?'双拍完成，但屏幕光太弱，偏色估计误差会比较大。换个暗一点的地方、脸更靠近屏幕再试。':stab<.9?'双拍完成，但两张白屏不太一致，偏色只作参考，可以再拍一次。接下来拖框圈住嘴唇。':'双拍完成，已用测得的偏色。接下来拖框圈住嘴唇。'):'屏幕光几乎没被拍到（环境太亮，或者相机自动调整抵消了差别），先用自动估计。');
  redo()}

/* 网页版保存：手机优先用系统分享（可选“存储图像”），否则直接下载 */
async function webSave(c){
  const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.92));if(!blob)return msg('生成图片失败。');
  const name='口红预览-'+S.hex.slice(1)+'-'+Date.now()+'.jpg';
  try{const f=new File([blob],name,{type:'image/jpeg'});
    if(navigator.canShare&&navigator.canShare({files:[f]})){await navigator.share({files:[f]});return msg('已打开分享面板，选“存储图像”即可存到相册。')}}
  catch(e){if(e&&e.name==='AbortError')return msg('已取消。')}
  const a=document.createElement('a'),u=URL.createObjectURL(blob);a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(u),5000);msg('已下载：'+name);
}

/* 客户端版本判断（在线文档 §3.6） */
function readBuildVersion(lo){const env=lo&&lo.miniToolEnv,v=env&&env.buildVersion;if(typeof v!=='number'&&typeof v!=='string')return null;if(!/^[1-9]\d{6,}$/.test(String(v)))return null;const n=Number(v);return Number.isSafeInteger(n)?n:null}
async function getBuildVersion(){const xhs=window.xhs,s=readBuildVersion(xhs&&xhs.launchOptions);if(s!==null)return s;const mt=xhs&&xhs.miniTool;if(!mt||typeof mt.getLaunchOptions!=='function')return null;try{return readBuildVersion(await mt.getLaunchOptions())}catch(e){return null}}
function isClientVersionAtLeast(bv,min){return Number.isSafeInteger(bv)&&bv>0&&Math.floor(bv/1000)>=min}

/* 顶部避让：安全区 + 胶囊/顶部按钮（在线文档 §3.11，客户端 9.49+） */
function applyTop(info){
  if(!info||!info.safeArea)return;const mb=info.menuButtons||{},vis=r=>r&&r.width>0&&r.height>0;
  const rects=vis(mb.capsule)?[mb.capsule]:[mb.back,mb.me,mb.share].filter(vis);
  const top=rects.reduce((t,r)=>Math.max(t,r.bottom),Number(info.safeArea.top)||0);
  if(isFinite(top)&&top>0)document.documentElement.style.setProperty('--top',(top+8)+'px');
}
async function readWindowInfo(){
  const lo=window.xhs&&window.xhs.launchOptions,env=lo&&lo.miniToolEnv;if(env&&env.windowInfo)applyTop(env.windowInfo);
  const bv=await getBuildVersion();if(!isClientVersionAtLeast(bv,9490))return;
  const mt=window.xhs&&window.xhs.miniTool;if(!mt||typeof mt.getWindowInfo!=='function')return;
  try{applyTop(await mt.getWindowInfo())}catch(e){}
}
readWindowInfo();
window.addEventListener('resize',()=>{clearTimeout(readWindowInfo.t);readWindowInfo.t=setTimeout(readWindowInfo,300)});

ui();msg('');
}());

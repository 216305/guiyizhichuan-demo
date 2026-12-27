/* 桂遗智传 · 悬浮窗（本地版）：常驻悬浮球 + 核源提问面板。
   首页复用 demoAnswer 离线检索；子页面走后端 /api/chat，无后端时明示并给回首页链接。
   与 BYOK 气泡协调：气泡出现时悬浮球+面板避让，z-index 低于气泡(999)。 */
(function(){
'use strict';
if(window.__guiyiFloat)return; window.__guiyiFloat=1;
function initFloat(){
var KEY='guiyi_float_pos', EDGE=16, BALL=52;
var css=[
'.gy-float-ball{position:fixed;z-index:900;width:52px;height:52px;border-radius:50%;border:1px solid rgba(31,58,82,.35);',
'background:#1f3a52;color:#faf8f3;font-size:13px;line-height:1.15;cursor:pointer;touch-action:none;',
'box-shadow:0 6px 18px rgba(31,58,82,.35);display:flex;align-items:center;justify-content:center;text-align:center;padding:4px}',
'.gy-float-ball{transform:translateY(var(--gy-avoid,0px))}',
'.gy-float-ball:active{transform:translateY(var(--gy-avoid,0px)) scale(.96)}',
'.gy-float-panel{position:fixed;z-index:1001;width:min(340px,calc(100vw - 20px));max-height:min(70vh,560px);max-height:min(70dvh,560px);',
'background:#fffdf8;border:1px solid rgba(31,58,82,.3);border-radius:14px;box-shadow:0 12px 32px rgba(31,58,82,.3);',
'display:none;flex-direction:column;overflow:hidden;overscroll-behavior:contain}',
'.gy-float-panel.open{display:flex}',
'.gy-fp-head{display:flex;align-items:center;justify-content:space-between;padding:6px 12px;background:#1f3a52;color:#faf8f3;font-size:14px}',
'.gy-fp-close{border:0;background:transparent;color:#faf8f3;font-size:18px;cursor:pointer;min-width:44px;min-height:44px}',
'.gy-fp-body{padding:10px 12px;overflow-y:auto;overscroll-behavior:contain;font-size:14px;line-height:1.6;color:#22303c;white-space:pre-wrap;word-break:break-word;flex:1}',
'.gy-fp-body a{color:#1f3a52;font-weight:600}',
'.gy-fp-form{display:flex;gap:8px;padding:10px;border-top:1px solid rgba(31,58,82,.15)}',
'.gy-fp-input{flex:1;font-size:16px;padding:9px 10px;border:1px solid rgba(31,58,82,.35);border-radius:9px;min-width:0}',
'.gy-fp-send{border:0;background:#1f3a52;color:#faf8f3;border-radius:9px;padding:0 16px;font-size:15px;cursor:pointer;min-height:44px}',
'.gy-fp-send:disabled{opacity:.5}'
].join('');
var st=document.createElement('style');st.textContent=css;document.head.appendChild(st);

var ball=document.createElement('button');
ball.className='gy-float-ball';ball.type='button';ball.textContent='核源问答';
ball.setAttribute('aria-label','打开悬浮核源问答窗，可拖动');
var panel=document.createElement('div');panel.className='gy-float-panel';
panel.setAttribute('role','dialog');panel.setAttribute('aria-label','悬浮核源问答');
panel.innerHTML='<div class="gy-fp-head"><span>核源问答 · v9.9.0（附官方来源）</span>'+
'<button type="button" class="gy-fp-close" aria-label="关闭悬浮窗">×</button></div>'+
'<div class="gy-fp-body">写清非遗名称提问，例如「壮族织锦技艺主要流传在哪里？」查不到会明确说明，不编造。</div>'+
'<div class="gy-fp-form"><input class="gy-fp-input" type="text" maxlength="300" placeholder="输入问题…" aria-label="悬浮窗提问输入">'+
'<button type="button" class="gy-fp-send">提问</button></div>';
document.body.appendChild(ball);document.body.appendChild(panel);
var body=panel.querySelector('.gy-fp-body'),input=panel.querySelector('.gy-fp-input'),sendBtn=panel.querySelector('.gy-fp-send');

function vw(){return document.documentElement.clientWidth||innerWidth;}
function vh(){return document.documentElement.clientHeight||innerHeight;}
function safeBottom(){var t=document.querySelector('.tabbar');return (t&&getComputedStyle(t).display!=='none')?t.getBoundingClientRect().height+22:16;}
function clampPos(x,y){
  x=Math.max(EDGE,Math.min(x,vw()-BALL-EDGE));
  y=Math.max(EDGE,Math.min(y,vh()-BALL-safeBottom()));
  return{x:x,y:y};
}
function place(x,y){var p=clampPos(x,y);ball.style.left=p.x+'px';ball.style.top=p.y+'px';return p;}
function ballXY(){return{x:parseFloat(ball.style.left)||0,y:parseFloat(ball.style.top)||0};}
function save(){try{var p=ballXY();localStorage.setItem(KEY,JSON.stringify(p));}catch(e){}}
(function init(){
  var s=null;try{s=JSON.parse(localStorage.getItem(KEY)||'null');}catch(e){}
  if(s&&Number.isFinite(s.x)&&Number.isFinite(s.y))place(s.x,s.y);
  else place(vw()-BALL-EDGE,vh()-BALL-safeBottom());
})();

/* BYOK 气泡避让：只监听气泡单节点（出现时挂载），无全页 MutationObserver。
   避让为临时偏移，不覆盖用户拖动/保存的位置；面板同步避让。 */
var avoidY=0, bubbleObs=null, avoidTimer=null, avoidTries=0;
function bubbleShown(bb){
  if(!bb)return false;
  var r=bb.getBoundingClientRect();
  return getComputedStyle(bb).display!=='none'&&r.width>0&&r.height>0;
}
function applyAvoid(){
  var bb=document.querySelector('.byok-bubble');
  var want=0;
  if(bubbleShown(bb)){
    var br=bb.getBoundingClientRect(), r=ball.getBoundingClientRect();
    var baseTop=r.top-avoidY, baseBottom=baseTop+r.height;
    var overlap=r.left<br.right&&r.right>br.left&&baseTop<br.bottom&&baseBottom>br.top;
    if(overlap)want=-Math.min(96,br.height+12);
  }
  if(want!==avoidY){
    avoidY=want;
    ball.style.setProperty('--gy-avoid',avoidY+'px');
    if(panel.classList.contains('open'))placePanel();
  }
  if(bb&&!bubbleObs&&window.MutationObserver){
    bubbleObs=new MutationObserver(applyAvoid);
    bubbleObs.observe(bb,{attributes:true,attributeFilter:['style','class']});
    if(avoidTimer){clearInterval(avoidTimer);avoidTimer=null;}
  }
}
avoidTimer=setInterval(function(){
  applyAvoid();
  if(++avoidTries>40&&avoidTimer){clearInterval(avoidTimer);avoidTimer=null;}
},800);
applyAvoid();

function placePanel(){
  var b=ballXY();
  var vv=window.visualViewport;
  var vTop=vv?vv.offsetTop:0, vH=vv?vv.height:vh();
  panel.style.maxHeight=Math.min(560,Math.max(0,vH-16))+'px';
  var pw=panel.offsetWidth||340,ph=panel.offsetHeight||320;
  var x=b.x+BALL/2-pw/2;x=Math.max(10,Math.min(x,vw()-pw-10));
  var y=b.y-ph-10;
  if(y<vTop+8)y=Math.min(b.y+BALL+10,vTop+vH-ph-8);
  y=Math.max(vTop+8,Math.min(y,vTop+vH-ph-8));
  panel.style.left=x+'px';panel.style.top=y+'px';
}
if(typeof window.demoAnswer!=='function'&&(location.protocol==='file:'||/\.github\.io$/.test(location.hostname))){
  body.textContent='此页无离线检索，悬浮窗不在此页答题。';
  var _a=document.createElement('a');_a.href='index.html';_a.textContent='回首页提问';body.appendChild(_a);
}
var lastFocus=null;
function toggle(open){
  var was=panel.classList.contains('open');
  panel.classList.toggle('open',open);
  if(open&&!was){lastFocus=document.activeElement;placePanel();}
  if(!open&&was&&lastFocus&&lastFocus.focus){try{lastFocus.focus();}catch(e){}}
}
panel.querySelector('.gy-fp-close').addEventListener('click',function(){toggle(false);});
document.addEventListener('keydown',function(e){
  if(e.key==='Escape'&&panel.classList.contains('open'))toggle(false);
});
if(window.visualViewport){
  visualViewport.addEventListener('resize',function(){if(panel.classList.contains('open'))placePanel();});
  visualViewport.addEventListener('scroll',function(){if(panel.classList.contains('open'))placePanel();});
}
addEventListener('resize',function(){var p=ballXY();place(p.x,p.y);if(panel.classList.contains('open'))placePanel();});

/* 拖拽：累计位移>8px 视为拖动；过滤非主键/多指；拖拽后吞 click */
var drag=null, suppressClick=false;
ball.addEventListener('pointerdown',function(e){
  if(e.button!==undefined&&e.button!==0)return;
  if(e.isPrimary===false)return;
  if(drag)return;
  e.stopPropagation();
  var p=ballXY();
  drag={id:e.pointerId,sx:e.clientX,sy:e.clientY,ox:p.x,oy:p.y,moved:false};
  try{ball.setPointerCapture(e.pointerId);}catch(err){}
});
ball.addEventListener('pointermove',function(e){
  if(!drag||e.pointerId!==drag.id)return;
  var dx=e.clientX-drag.sx,dy=e.clientY-drag.sy;
  if(!drag.moved&&Math.hypot(dx,dy)>8)drag.moved=true;
  if(drag.moved){
    e.stopPropagation();e.preventDefault();
    place(drag.ox+dx,drag.oy+dy);
    if(panel.classList.contains('open'))placePanel();
  }
});
function endDrag(e,cancelled){
  if(!drag||e.pointerId!==drag.id)return;
  var wasMoved=drag.moved;drag=null;
  if(wasMoved){
    var p=ballXY(),cx=p.x+BALL/2;
    place(cx<vw()/2?EDGE:vw()-BALL-EDGE,p.y);
    applyAvoid();
    save();
    if(panel.classList.contains('open'))placePanel();
    suppressClick=true;
    setTimeout(function(){suppressClick=false;},350);
  }
}
ball.addEventListener('pointerup',function(e){endDrag(e,false);});
ball.addEventListener('pointercancel',function(e){endDrag(e,true);});
ball.addEventListener('click',function(e){
  if(suppressClick){e.stopPropagation();e.preventDefault();suppressClick=false;return;}
  toggle(!panel.classList.contains('open'));
});

function toText(v){
  if(typeof v==='string')return v;
  if(v&&typeof v.answer==='string')return v.answer;
  if(v&&typeof v.text==='string')return v.text;
  return null;
}
async function askFloat(q){
  if(typeof window.demoAnswer==='function'){
    var t=toText(await window.demoAnswer(q));
    if(t!==null)return{html:null,text:t};
    return{html:null,text:'离线检索未返回可读内容，请回首页提问。'};
  }
  if(location.protocol==='file:'||/\.github\.io$/.test(location.hostname)){
    return{link:true,text:'此页为纯静态打开，无离线检索服务，悬浮窗不在此页答题（未发出注定失败的请求）。'};
  }
  var ctrl=(window.AbortController)?new AbortController():null;
  var timer=ctrl?setTimeout(function(){ctrl.abort();},15000):null;
  try{
    var r=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({question:q,feature:'问非遗'}),signal:ctrl?ctrl.signal:undefined});
    if(!r.ok)throw new Error(r.status);
    var d=await r.json();
    var t2=toText(d);
    return{html:null,text:t2!==null?t2:'后端未返回可读内容。'};
  }catch(e){
    return{link:true,text:'当前页面未连接后端，悬浮窗无法在此答题。'};
  }finally{if(timer)clearTimeout(timer);}
}
var submitting=false, reqSeq=0;
async function submit(){
  if(submitting)return;
  var q=input.value.trim();if(!q)return;
  submitting=true;var seq=++reqSeq;
  sendBtn.disabled=true;body.textContent='检索知识库、核查来源中…';
  try{
    var res=await askFloat(q);
    if(seq!==reqSeq)return;
    if(res.link){body.textContent=res.text+' ';var a=document.createElement('a');a.href='index.html';a.textContent='点这里回首页提问（离线知识库可用）';body.appendChild(a);}
    else body.textContent=res.text;
  }catch(e){if(seq===reqSeq)body.textContent='提问失败，请重试或回首页提问。';}
  finally{
    if(seq===reqSeq){submitting=false;sendBtn.disabled=false;placePanel();}
  }
}
sendBtn.addEventListener('click',submit);
input.addEventListener('keydown',function(e){
  if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229)submit();
});
window.GuiyiFloat={toggle:toggle,ball:ball,panel:panel,_place:place,_ask:askFloat,_submit:submit,
  _state:function(){return{submitting:submitting,avoidY:avoidY};}};
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initFloat);
else initFloat();
})();

/* 桂遗智传 · 工坊共享层（v9.1.0）
8 品类统一：草稿 localStorage 持久化（切标签/刷新不丢）+ 存入创作者空间 + 工艺单。
品类页只需实现 window.GuiyiCraftModule={id,edit,validate(),exportFormats,exportFile(fmt),
getState(),setState(s)}；getState/setState 缺省时回退到表单字段快照。 */
(function(){
var META={
'2d':{label:'壮锦纹样工坊',heritage:'壮族织锦技艺（国家级）',honesty:'WIF 为草案未上机验证；DST 为绣花打样口径'},
'3d':{label:'泥陶与铜鼓工坊',heritage:'钦州坭兴陶/壮族铜鼓',honesty:'STL 未真打印验证'},
papercut:{label:'广西剪纸工坊',heritage:'广西剪纸',honesty:'描样原型，未激光切割验证'},
embroidery:{label:'刺绣工坊',heritage:'壮族刺绣',honesty:'针迹为填充估算，未上机验证'},
batik:{label:'蜡染工坊',heritage:'瑶族/苗族蜡染',honesty:'冰裂为 Voronoi 模拟，未真实蜡染打样'},
silver:{label:'银饰工坊',heritage:'苗族/瑶族银饰',honesty:'花丝描样原型，未经银匠工艺验证'},
mortise:{label:'榫卯工坊',heritage:'侗族木构建筑',honesty:'直榫教具原型，非建筑结构验算'},
bamboo:{label:'竹编花竹帽工坊',heritage:'毛南族花竹帽',honesty:'锥面近似展开，真实曲面与压挑顺序未复刻'}
};
function mod(){return window.GuiyiCraftModule||null;}
function craftId(){var m=mod();return (m&&m.id)||document.body.getAttribute('data-craft')||'craft';}
function draftKey(){return 'guiyi_draft_'+craftId();}
function lsGet(k){try{return localStorage.getItem(k);}catch(e){return null;}}
function lsSet(k,v){try{localStorage.setItem(k,v);return true;}catch(e){return false;}}
function formState(){
var o={};
document.querySelectorAll('input[id],select[id],textarea[id]').forEach(function(el){
if(el.type==='file')return;
o[el.id]=el.type==='checkbox'?el.checked:el.value;
});
return {__form:o};
}
function applyForm(s){
if(!s||!s.__form)return false;
Object.keys(s.__form).forEach(function(id){
var el=document.getElementById(id); if(!el)return;
if(el.type==='checkbox')el.checked=!!s.__form[id]; else el.value=s.__form[id];
el.dispatchEvent(new Event('input',{bubbles:true}));
el.dispatchEvent(new Event('change',{bubbles:true}));
});
return true;
}
function getState(){
var m=mod();
try{ if(m&&typeof m.getState==='function')return m.getState();}catch(e){}
return formState();
}
function setState(s){
var m=mod();
try{ if(m&&typeof m.setState==='function'){m.setState(s);return true;}}catch(e){}
return applyForm(s);
}
var lastSaved='';
function saveDraft(force){
var s; try{s=JSON.stringify({v:1,at:new Date().toISOString(),state:getState()});}catch(e){return;}
if(!force&&s===lastSaved)return;
if(s.length>900000)return; /* 防 localStorage 爆仓（如蜡染留白图过大时跳过） */
if(lsSet(draftKey(),s)){lastSaved=s;setStatus('草稿已自动保存 '+new Date().toLocaleTimeString());}
}
function loadDraft(){
var raw=lsGet(draftKey()); if(!raw)return false;
try{var d=JSON.parse(raw); if(d&&d.state&&setState(d.state)){
lastSaved=raw; setStatus('已恢复上次草稿（'+(d.at||'').slice(0,16).replace('T',' ')+'）'); return true;}}catch(e){}
return false;
}
function clearDraft(){try{localStorage.removeItem(draftKey());}catch(e){} lastSaved='';setStatus('草稿已清除');}
function validate(){
var m=mod();
try{ if(m&&typeof m.validate==='function'){var v=m.validate();
if(v&&Array.isArray(v.items))return v;}}catch(e){}
return {ok:true,items:[{name:'工艺校验',pass:true,detail:'本品类暂无自动校验项'}]};
}
function processSheet(){
var id=craftId(),meta=META[id]||{label:id,heritage:'',honesty:''},m=mod(),v=validate();
var state=getState(),stateText;
try{stateText=JSON.stringify(state,null,1);}catch(e){stateText='（参数不可序列化）';}
if(stateText.length>1800)stateText=stateText.slice(0,1800)+'\n…（参数过长已截断，完整参数见作品 params）';
var lines=[
'桂遗智传 · 智造工坊工艺单',
'- 品类：'+meta.label+'（'+meta.heritage+'）',
'- 编辑方式：'+((m&&m.edit)||'—'),
'- 导出格式：'+(((m&&m.exportFormats)||[]).join(' / ')||'—'),
'- 工艺校验：'+(v.ok?'全部通过':'有未通过项，见下'),
];
v.items.forEach(function(i){lines.push(' '+(i.pass?'✓ ':'⚠ ')+i.name+'：'+i.detail);});
lines.push('- 使用说明：'+meta.honesty);
lines.push('- 参数快照：\n'+stateText);
lines.push('- 生成时间：'+new Date().toLocaleString());
return {title:meta.label+'作品 · '+new Date().toLocaleDateString(),text:lines.join('\n'),
validate:v,state:state,meta:meta};
}
function saveToCreator(){
var id=craftId(),sheet=processSheet(),items=[];
try{var w=JSON.parse(lsGet('guiyi_ws_creator')||'{}');items=Array.isArray(w.items)?w.items:[];}catch(e){}
var item={id:'craft_'+id+'_'+Date.now(),type:'智造作品 · '+sheet.meta.label,craft_id:id,
title:sheet.title,text:sheet.text,params:sheet.state,validate:sheet.validate,
exports:(mod()&&mod().exportFormats)||[],honesty:sheet.meta.honesty,
done:false,source_verified:false,created_at:new Date().toISOString()};
items.unshift(item);
var w2={}; try{w2=JSON.parse(lsGet('guiyi_ws_creator')||'{}');}catch(e){}
w2.items=items;
var ok=lsSet('guiyi_ws_creator',JSON.stringify(w2));
saveDraft(true);
try{window.parent&&window.parent.postMessage({type:'guiyi_workspace_updated',craft_id:id},'*');}catch(e){}
setStatus(ok?'已存入创作者空间（含工艺单），回主站「创作者空间」查看':'保存失败：本机存储空间不足');
return item;
}
var statusEl=null;
function setStatus(t){if(statusEl)statusEl.textContent=t;}
function injectBar(){
if(document.getElementById('guiyiCraftBar'))return;
var bar=document.createElement('div');bar.id='guiyiCraftBar';
bar.style.cssText='display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0;padding:9px 12px;'
+'background:#FFFDF8;border:1px solid #d8cfc0;border-left:3px solid #A8843C;border-radius:7px;font-size:13px';
var btn=document.createElement('button');btn.type='button';btn.textContent='存入创作者空间（含工艺单）';
btn.style.cssText='padding:7px 14px;border:0;border-radius:7px;background:#1E3A4C;color:#fff;cursor:pointer;font-size:14px';
btn.onclick=saveToCreator;
var clr=document.createElement('button');clr.type='button';clr.textContent='清除草稿';
clr.style.cssText='padding:7px 12px;border:1px solid #d8cfc0;border-radius:7px;background:#FFFDF8;cursor:pointer;font-size:14px';
clr.onclick=function(){if(confirm('清除本品类自动保存的草稿？当前画面不清空，刷新后回到默认。'))clearDraft();};
statusEl=document.createElement('span');statusEl.style.color='#6b7280';
statusEl.textContent='草稿自动保存中，切标签/刷新不丢';
bar.appendChild(btn);bar.appendChild(clr);bar.appendChild(statusEl);
var wrap=document.querySelector('.wrap')||document.body;
wrap.insertBefore(bar,wrap.firstChild);
}
function init(){
injectBar();
/* 等品类页自身初始化（含预设）完成后再恢复草稿，避免被预设覆盖 */
setTimeout(function(){loadDraft();},350);
setInterval(function(){saveDraft(false);},1500);
['input','change','pointerup','keyup'].forEach(function(ev){
document.addEventListener(ev,function(){setTimeout(function(){saveDraft(false);},60);},true);
});
window.addEventListener('beforeunload',function(){saveDraft(true);});
document.addEventListener('visibilitychange',function(){if(document.hidden)saveDraft(true);});
}
window.GuiyiCraftCommon={saveDraft:saveDraft,loadDraft:loadDraft,clearDraft:clearDraft,
saveToCreator:saveToCreator,processSheet:processSheet,META:META};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);
else init();
})();

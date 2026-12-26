/* 桂遗智传 · 工坊共享层（v9.7.0 清修）
8 品类统一：草稿 localStorage 持久化（切标签/刷新不丢）+ 存入创作者空间 + 工艺单
+ 统一导出入口（调用品类 exportFile，导出前过 validate 门禁）。
品类页只需实现 window.GuiyiCraftModule={id,edit,validate(),exportFormats,exportFile(fmt),
getState(),setState(s)}；setState 须返回 true/false 表示是否真的恢复成功（不许假报），
getState/setState 缺省时回退到表单字段快照。
草稿口径：清除后状态不变则定时器/关页面都不再存回（改动后才恢复自动保存）；
恢复在初始化时同步完成、恢复前不自动保存，避免预设/定时器覆盖草稿或草稿覆盖用户新改动；
保存失败（过大/空间不足）如实提示，绝不显示「已保存」。 */
(function(){
var META={
'2d':{label:'壮锦纹样工坊',heritage:'壮族织锦技艺（国家级）',honesty:'DST / BMP / WIF 均未上机验证（WIF 为穿综草案），上机前先小样试织/试绣'},
'3d':{label:'泥陶与铜鼓工坊',heritage:'钦州坭兴陶/壮族铜鼓',honesty:'STL 未真打印验证；铜鼓立蛙/环耳与鼓体相交，需切片软件并集后打印'},
papercut:{label:'广西剪纸工坊',heritage:'广西剪纸',honesty:'描样原型，未激光切割验证'},
embroidery:{label:'刺绣工坊',heritage:'壮族刺绣',honesty:'针迹为填充估算，未上机验证'},
batik:{label:'蜡染工坊',heritage:'瑶族/苗族蜡染',honesty:'冰裂为 Voronoi 模拟，未真实蜡染打样'},
silver:{label:'银饰工坊',heritage:'苗族/瑶族银饰',honesty:'花丝描样原型，未经银匠工艺验证'},
mortise:{label:'榫卯工坊',heritage:'侗族木构建筑',honesty:'直榫教具原型，非建筑结构验算'},
bamboo:{label:'竹编花竹帽工坊',heritage:'毛南族花竹帽',honesty:'锥面近似展开，真实曲面与压挑顺序未复刻'}
};
var DRAFT_MAX=900000; /* 防 localStorage 爆仓的单草稿上限（字符数） */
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
var applied=0;
Object.keys(s.__form).forEach(function(id){
var el=document.getElementById(id); if(!el)return;
if(el.type==='checkbox')el.checked=!!s.__form[id]; else el.value=s.__form[id];
applied++;
el.dispatchEvent(new Event('input',{bubbles:true}));
el.dispatchEvent(new Event('change',{bubbles:true}));
});
return applied>0;
}
function getState(){
var m=mod();
try{ if(m&&typeof m.getState==='function')return m.getState();}catch(e){}
return formState();
}
function setState(s){
var m=mod();
if(m&&typeof m.setState==='function'){
try{return m.setState(s)===true;}catch(e){return false;}
}
return applyForm(s);
}
var lastSaved='';        /* 上次成功写入的完整草稿串 */
var lastSavedState='';   /* 上次成功写入的状态串（去重比较忽略 at 时间戳） */
var preserveDraftState=null; /* 不兼容草稿保护：用户未改动前不许默认画面覆盖它 */
var clearedStateJson=null; /* 清除草稿时的状态快照：状态不变就不许定时器存回 */
var restoreDone=false;   /* 恢复完成前禁止自动保存，防覆盖待恢复草稿 */
function saveDraft(force){
if(!restoreDone)return false;
var stateJson;
try{stateJson=JSON.stringify(getState());}catch(e){
setStatus('草稿未能自动保存：当前参数无法序列化');return false;}
if(clearedStateJson!==null){
if(stateJson===clearedStateJson)return true; /* 已清除且未改动：不存回，状态文案保持「已清除」 */
clearedStateJson=null; /* 用户已改动，恢复自动保存 */
}
if(preserveDraftState!==null){
if(stateJson===preserveDraftState)return true; /* 不兼容草稿未被用户改动：保留原草稿不覆盖 */
preserveDraftState=null; /* 用户已改动，恢复自动保存（新草稿覆盖不兼容旧草稿） */
}
if(stateJson===lastSavedState)return true; /* 无改动不重写（at 时间戳不参与去重比较） */
var s=JSON.stringify({v:1,at:new Date().toISOString(),state:JSON.parse(stateJson)});
if(s.length>DRAFT_MAX){
setStatus('草稿过大（约 '+Math.round(s.length/1024)+' KB），未能自动保存；请存入创作者空间或减少内容后再试');
return false;
}
if(lsSet(draftKey(),s)){lastSaved=s;lastSavedState=stateJson;setStatus('草稿已自动保存 '+new Date().toLocaleTimeString());return true;}
setStatus('草稿未能自动保存：本机存储空间不足');
return false;
}
function loadDraft(){
var raw=lsGet(draftKey()); if(!raw)return false;
var d;
try{d=JSON.parse(raw);}catch(e){
try{localStorage.removeItem(draftKey());}catch(_){}
setStatus('上次草稿已损坏，已清除并保留默认画面');return false;}
if(d&&d.state&&setState(d.state)){
lastSaved=raw; try{lastSavedState=JSON.stringify(d.state);}catch(e){lastSavedState='';}
clearedStateJson=null; preserveDraftState=null;
setStatus('已恢复上次草稿（'+(d.at||'').slice(0,16).replace('T',' ')+'）'); return true;}
try{preserveDraftState=JSON.stringify(getState());}catch(e){preserveDraftState='';}
setStatus('上次草稿与当前版本不兼容，未能恢复；原草稿已保留，改动画面前不会被覆盖');
return false;
}
function clearDraft(){
try{localStorage.removeItem(draftKey());}catch(e){}
lastSaved=''; lastSavedState=''; preserveDraftState=null;
try{clearedStateJson=JSON.stringify(getState());}catch(e){clearedStateJson='';}
setStatus('草稿已清除（改动画面后才会重新自动保存）');
}
function validate(){
var m=mod();
try{ if(m&&typeof m.validate==='function'){var v=m.validate();
if(v&&Array.isArray(v.items))return v;}}catch(e){}
return {ok:false,items:[{name:'工艺校验',pass:false,detail:'本品类暂无自动校验项，导出前请人工核对'}]};
}
/* 导出门禁：校验未通过时强警告确认，取消则拦截导出。各品类导出函数统一调用。 */
function guardExport(label){
var v=validate();
if(v.ok)return true;
var bad=v.items.filter(function(i){return !i.pass;})
.map(function(i){return '· '+i.name+'：'+i.detail;}).join('\n');
return confirm('工艺校验未通过，导出的 '+(label||'文件')+' 可能无法上机/打印/使用：\n'+bad+
'\n\n仍要导出吗？（建议先按提示调整，或点「取消」返回修改）');
}
function processSheet(){
var id=craftId(),meta=META[id]||{label:id,heritage:'',honesty:''},m=mod(),v=validate();
var state=getState(),stateText;
try{stateText=JSON.stringify(state,null,1);}catch(e){stateText='（参数不可序列化）';}
if(stateText.length>1800)stateText=stateText.slice(0,1800)+'\n…（参数过长已截断，完整参数见作品记录）';
var lines=[
'桂遗智传 · 智造工坊工艺单',
'- 品类：'+meta.label+'（'+meta.heritage+'）',
'- 编辑方式：'+((m&&m.edit)||'—'),
'- 导出格式：'+(((m&&m.exportFormats)||[]).join(' / ')||'—'),
'- 工艺校验：'+(v.ok?'全部通过':'有未通过项，见下'),
];
v.items.forEach(function(i){lines.push(' '+(i.pass?'✓ ':'⚠ ')+i.name+'：'+i.detail);});
lines.push('- 使用说明：'+meta.honesty);
lines.push('- 实物实测回标（打样后在创作者空间填写，勿填模拟值）：');
lines.push(' 打样方式：未实测');
lines.push(' 设计尺寸 / 实测尺寸 / 误差：未实测');
lines.push(' 材料与设备 / 结论 / 实测日期 / 实测人：未实测');
lines.push('- 设计参数记录：\n'+stateText);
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
done:false,source_verified:false,created_at:new Date().toISOString(),
measurement:{method:'',design_size:'',actual_size:'',error:'',material:'',conclusion:'',date:'',tester:''}};
items.unshift(item);
var w2={}; try{w2=JSON.parse(lsGet('guiyi_ws_creator')||'{}');}catch(e){}
w2.items=items;
var ok=lsSet('guiyi_ws_creator',JSON.stringify(w2));
var draftOk=saveDraft(true);
try{window.parent&&window.parent.postMessage({type:'guiyi_workspace_updated',craft_id:id},'*');}catch(e){}
setStatus(ok?('已存入创作者空间（含工艺单），回主站「创作者空间」查看'+(draftOk?'':'；注意草稿过大，未能自动保存'))
:'保存失败：本机存储空间不足');
return item;
}
var statusEl=null;
function setStatus(t){if(statusEl)statusEl.textContent=t;}
function isEmbedded(){
try{
if(/[?&]embed=1/.test(location.search))return true;
return window.self!==window.top;
}catch(e){return true;}
}
/* 嵌入主站时隐藏品类页自带的重复导出/存入按钮与后端徽章：
   统一入口只保留本文件注入的导出/存入条，后端状态只看主站顶栏。
   仅当统一条确有导出按钮（品类实现了 exportFile）时才隐藏，避免无入口。 */
function hideEmbeddedDuplicates(hasUnifiedExport){
if(!isEmbedded())return;
document.querySelectorAll('[data-run-badge]').forEach(function(el){el.style.display='none';});
if(!hasUnifiedExport)return;
document.querySelectorAll('button').forEach(function(b){
if(b.closest&&b.closest('#guiyiCraftBar'))return;
var t=(b.textContent||'').trim();
if(/^导出/.test(t)||/^存入创作者空间/.test(t))b.style.display='none';
});
}
function injectBar(){
if(document.getElementById('guiyiCraftBar'))return;
var bar=document.createElement('div');bar.id='guiyiCraftBar';
bar.style.cssText='display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 12px;padding:9px 12px;'
+'background:#FFFDF8;border:1px solid #d8cfc0;border-left:3px solid #A8843C;border-radius:7px;font-size:13px;box-sizing:border-box;max-width:100%';
var btn=document.createElement('button');btn.type='button';btn.textContent='存入创作者空间（含工艺单）';
btn.style.cssText='padding:7px 14px;border:0;border-radius:7px;background:#1E3A4C;color:#fff;cursor:pointer;font-size:14px';
btn.onclick=saveToCreator;
var clr=document.createElement('button');clr.type='button';clr.textContent='清除草稿';
clr.style.cssText='padding:7px 12px;border:1px solid #d8cfc0;border-radius:7px;background:#FFFDF8;cursor:pointer;font-size:14px';
clr.onclick=function(){if(confirm('清除本品类自动保存的草稿？当前画面不清空，刷新后回到默认。'))clearDraft();};
bar.appendChild(btn);bar.appendChild(clr);
/* 统一导出入口：真正调用品类 exportFile(fmt)；门禁在各品类导出函数内执行，避免重复弹窗 */
var m=mod();
if(m&&typeof m.exportFile==='function'&&Array.isArray(m.exportFormats)){
m.exportFormats.forEach(function(fmt){
var eb=document.createElement('button');eb.type='button';eb.textContent='导出 '+fmt;
eb.style.cssText='padding:7px 12px;border:1px solid #d8cfc0;border-radius:7px;background:#FFFDF8;cursor:pointer;font-size:14px';
eb.onclick=function(){try{m.exportFile(fmt);}catch(e){setStatus('导出 '+fmt+' 失败：'+(e&&e.message||e));}};
bar.appendChild(eb);
});
}
statusEl=document.createElement('span');statusEl.style.cssText='color:#46525a;flex:1 1 160px;min-width:0';
statusEl.textContent='草稿自动保存中，切标签/刷新不丢';
bar.appendChild(statusEl);
/* 导出/存入条放在品类标题之后（原先插到 body 首位，压在引擎标题之前结构倒置） */
var anchor=document.querySelector('header.topbar')||document.querySelector('.topbar');
if(anchor&&anchor.parentNode){
anchor.parentNode.insertBefore(bar,anchor.nextSibling);
}else{
var wrap=document.querySelector('.wrap')||document.body;
var sub=wrap.querySelector('.sub');
var h1=wrap.querySelector('h1');
var after=sub||h1;
if(after&&after.parentNode===wrap)wrap.insertBefore(bar,after.nextSibling);
else wrap.insertBefore(bar,wrap.firstChild);
}
hideEmbeddedDuplicates(!!(m&&typeof m.exportFile==='function'&&Array.isArray(m.exportFormats)&&m.exportFormats.length));
}
function init(){
injectBar();
/* 同步恢复：品类页脚本在本文件之前已完成初始化（含预设），无需延时等待；
   延时恢复会让定时器先把默认画面存回覆盖草稿，或让草稿覆盖用户刚做的改动。 */
try{loadDraft();}finally{restoreDone=true;}
setInterval(function(){saveDraft(false);},1500);
['input','change','pointerup','keyup'].forEach(function(ev){
document.addEventListener(ev,function(){setTimeout(function(){saveDraft(false);},60);},true);
});
window.addEventListener('beforeunload',function(){saveDraft(true);});
document.addEventListener('visibilitychange',function(){if(document.hidden)saveDraft(true);});
}
window.GuiyiCraftCommon={saveDraft:saveDraft,loadDraft:loadDraft,clearDraft:clearDraft,
saveToCreator:saveToCreator,processSheet:processSheet,guardExport:guardExport,validate:validate,META:META};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);
else init();
})();

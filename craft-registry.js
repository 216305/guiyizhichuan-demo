/* 桂遗智传 · 智造工坊品类注册表（v9.0.0 模块化架构）
   增删品类只改本文件一行：register({...})。主站标签、首页入口、路线图均由注册表驱动。
   统一模块接口（每个品类页须实现 window.GuiyiCraftModule）：
     { id, edit: 编辑能力说明/入口, validate(): {ok, items:[{name,pass,detail}]},
       exportFormats: ['SVG'|'DST'|'STL'|...], exportFile(fmt) }
   校验口径：每品类至少一项真实工艺约束校验（浮长/连通/针密/冰裂留白/线宽/公差干涉/展开几何），
   导出为设计/描样文件（未上机/未真打印验证）；未上机/未实物验证的在 honesty 字段如实标注，不冒充已落地。 */
(function(){
  var registry=[];
  function register(cat){
    if(!cat||!cat.id||!cat.label||!cat.src) throw new Error('品类注册缺 id/label/src');
    if(registry.some(function(c){return c.id===cat.id;})) throw new Error('品类 id 重复: '+cat.id);
    registry.push(cat); return cat;
  }
  /* —— 8 品类，一行一个；顺序即标签顺序 —— */
  register({id:'2d',label:'壮锦纹样工坊',small:'2D · 纹样绘图与织造校验',src:'craft.html',group:'纹样绘图',heritage:'壮族织锦技艺（国家级）',edit:'语义编译+像素工具箱',validate:'浮长校验/固结',exports:['BMP','DST','WIF','SVG','CSV','PNG'],honesty:'DST / BMP / WIF 均未上机验证（WIF 为穿综草案），上机前先小样试织/试绣',desc:'语义编译 · 像素工具箱自由绘图 · 浮长校验 · BMP / DST 导出（未上机验证）· WIF 草案，作品存入左侧「创作者空间」'});
  register({id:'3d',label:'泥陶与铜鼓工坊',small:'3D · 拉坯塑形与铜鼓建模',src:'craft3d.html',group:'器物塑形',heritage:'钦州坭兴陶/壮族铜鼓',edit:'拉坯节点+参数化建模',validate:'壁厚/网格闭合/悬垂自检',exports:['STL','OBJ'],honesty:'STL 未真打印验证；铜鼓立蛙/环耳与鼓体相交，需切片软件并集后打印',desc:'坭兴陶拉坯塑形 · 铜鼓参数化建模 · 壮锦纹样刻绘 · 导出 STL 打印 / OBJ 预览（参数化 GLB 需连接后端生成）'});
  register({id:'papercut',label:'广西剪纸工坊',small:'对称折剪 · 连通校验',src:'papercut.html',group:'纹样绘图',heritage:'广西剪纸',edit:'对折/团花镂空编辑',validate:'纸面连通校验',exports:['SVG'],honesty:'描样原型，未激光切割验证',desc:'左右对折 / 四折 / 八折团花 · 纸面连通校验 · 导出 SVG 矢量描样'});
  register({id:'embroidery',label:'刺绣工坊',small:'纹样转针迹 · DST 导出',src:'embroidery.html',group:'纹样绘图',heritage:'壮族刺绣',edit:'纹样自绘落针',validate:'针数/色段估算',exports:['DST'],honesty:'针迹为往返填充估算，未上机验证',desc:'纹样转针迹预览 · 针数估算 · 复用 DST 绣花导出引擎'});
  register({id:'batik',label:'蜡染工坊',small:'Voronoi 冰裂 · 留白校验',src:'batik.html',group:'纹样绘图',heritage:'瑶族/苗族蜡染',edit:'冰裂种子点+蜡封留白涂抹',validate:'冰裂密度/留白比校验',exports:['SVG'],honesty:'冰裂为 Voronoi 模拟，未真实蜡染打样',desc:'冰裂纹生成 · 蜡封留白涂抹 · 冰裂密度与留白比校验 · 分色 SVG 导出'});
  register({id:'silver',label:'银饰工坊',small:'旋轮花丝 · 线宽校验',src:'silver.html',group:'器物塑形',heritage:'苗族/瑶族银饰',edit:'旋轮参数化花丝',validate:'最小线宽/线距校验',exports:['SVG'],honesty:'花丝描样原型，未银匠工艺验证',desc:'旋轮曲线参数化花丝 · 最小线宽与线距校验 · 毫米级 SVG 描样导出'});
  register({id:'mortise',label:'榫卯工坊',small:'直榫参数 · 公差干涉校验',src:'mortise.html',group:'器物塑形',heritage:'侗族木构建筑',edit:'榫头/榫眼尺寸参数',validate:'公差配合/干涉校验',exports:['STL','SVG'],honesty:'直榫教具原型，非建筑结构验算',desc:'直榫参数化 · 公差配合与干涉校验 · 导出 STL 打印教具与剖面 SVG'});
  register({id:'bamboo',label:'竹编花竹帽工坊',small:'锥面展开 · 篾条排布',src:'bamboo.html',group:'器物塑形',heritage:'毛南族花竹帽',edit:'帽型/篾条数参数',validate:'展开几何/篾距校验',exports:['SVG'],honesty:'锥面近似展开，真实曲面与压挑顺序未复刻',desc:'花竹帽锥面展开图 · 经纬篾条排布 · 篾距校验 · 毫米级 SVG 展开图导出'});
  window.GuiyiCraftRegistry={
    register:register,
    list:function(){return registry.slice();},
    get:function(id){return registry.filter(function(c){return c.id===id;})[0]||null;},
    groups:function(){var g=[];registry.forEach(function(c){if(g.indexOf(c.group)<0)g.push(c.group);});return g;}
  };
})();

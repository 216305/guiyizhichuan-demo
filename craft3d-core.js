/* 桂遗智传 · 坭兴陶3D拉坯几何核心（浏览器+Node共用，纯计算无依赖）
   参数化回转体：侧剖面控制点 -> Catmull-Rom采样 -> 闭合壁厚截面 -> 旋转成水密网格
   纹样刻绘：CPU顶点径向位移烘焙（非displacementMap），导出二进制STL */
(function (root) {
  'use strict';

  var WALL = 3.5; // mm 壁厚（3-4mm区间）
  var PRESETS = {
    meiping: { name: '梅瓶', pts: [[26,0],[34,10],[40,34],[38,62],[26,88],[15,104],[14,118]] },
    chabei:  { name: '茶杯', pts: [[20,0],[26,6],[32,24],[36,44],[38,62],[39,74],[39,80]] },
    huacha:  { name: '花插', pts: [[22,0],[30,8],[36,30],[30,58],[18,82],[15,100],[17,112]] },
    bitong:  { name: '笔筒', pts: [[34,0],[36,8],[37,36],[37,66],[37,92],[37,104],[37,110]] },
    gaiwan:  { name: '盖碗', pts: [[16,0],[24,5],[34,18],[42,36],[46,52],[47,62],[47,66]] }
  };

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  // 护栏：半径8-70mm，y单调递增且相邻间距>=4mm
  function sanitize(pts) {
    var out = pts.map(function (p) { return [clamp(+p[0] || 20, 8, 70), +p[1] || 0]; });
    for (var i = 1; i < out.length; i++) out[i][1] = Math.max(out[i][1], out[i-1][1] + 4);
    out[0][1] = 0;
    return out;
  }

  // Catmull-Rom 采样外轮廓（底->口）
  function sampleProfile(pts, n) {
    pts = sanitize(pts);
    var P = [pts[0]].concat(pts, [pts[pts.length-1]]);
    var out = [];
    for (var s = 0; s < n; s++) {
      var t = s / (n - 1) * (pts.length - 1);
      var i = Math.min(Math.floor(t), pts.length - 2), u = t - i;
      var p0=P[i],p1=P[i+1],p2=P[i+2],p3=P[i+3];
      function cr(a,b,c,d){return 0.5*((2*b)+(-a+c)*u+(2*a-5*b+4*c-d)*u*u+(-a+3*b-3*c+d)*u*u*u);}
      out.push([Math.max(4, cr(p0[0],p1[0],p2[0],p3[0])), cr(p0[1],p1[1],p2[1],p3[1])]);
    }
    out[0][1] = 0;
    for (var j = 1; j < out.length; j++) out[j][1] = Math.max(out[j][1], out[j-1][1] + 0.01);
    return out;
  }

  // 闭合截面环：轴心底 -> 外壁上 -> 口沿 -> 内壁下 -> 内底轴心
  // 每点 [r, y, isOuter]
  function crossSection(pts, wall, n) {
    wall = wall || WALL;
    var outer = sampleProfile(pts, n || 90);
    var H = outer[outer.length-1][1];
    var loop = [[0, 0, 0]];
    outer.forEach(function (p) { loop.push([p[0], p[1], 1]); });
    for (var i = outer.length - 1; i >= 0; i--) {
      var rIn = Math.max(2, outer[i][0] - wall);
      var yIn = Math.max(wall, outer[i][1] - (i === outer.length-1 ? 0 : wall * 0.0));
      if (i === outer.length - 1) yIn = H; // 口沿同高
      loop.push([rIn, Math.max(wall, yIn), 0]);
    }
    loop.push([0, wall, 0]);
    return { loop: loop, height: H };
  }

  // 母题矩阵双线性采样，u/v 0-1（u环绕）
  function sampleMotif(matrix, u, v) {
    if (!matrix || !matrix.length) return 0;
    var h = matrix.length, w = matrix[0].length;
    var x = ((u % 1) + 1) % 1 * w - 0.5, y = clamp(v, 0, 1) * h - 0.5;
    var x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    function cell(cx, cy) {
      cx = ((cx % w) + w) % w; cy = clamp(cy, 0, h - 1);
      var row = matrix[cy];
      var c = typeof row === 'string' ? row.charAt(cx) : row[cx];
      return (c === '1' || c === 1) ? 1 : 0;
    }
    return cell(x0,y0)*(1-fx)*(1-fy) + cell(x0+1,y0)*fx*(1-fy) +
           cell(x0,y0+1)*(1-fx)*fy + cell(x0+1,y0+1)*fx*fy;
  }

  /* 建网格 opts:{wall, radial, profileN, motif, motifRepeat, band:[v0,v1], depth, mode:'yin'|'yang'}
     返回 {positions:Float32Array, indices:Uint32Array, height, stats} */
  function buildMesh(pts, opts) {
    opts = opts || {};
    var wall = clamp(opts.wall || WALL, 3, 4);
    var radial = opts.radial || 96;
    var cs = crossSection(pts, wall, opts.profileN || 90);
    var loop = cs.loop, L = loop.length, H = cs.height;
    var depth = clamp(opts.depth == null ? 0.8 : opts.depth, 0, 1.2);
    var sign = opts.mode === 'yang' ? 1 : -1;
    var band = opts.band || [0.25, 0.75];
    var repeat = opts.motifRepeat || 6;
    var pos = new Float32Array(radial * L * 3);
    var displaced = 0, maxDisp = 0;
    for (var i = 0; i < radial; i++) {
      var th = i / radial * Math.PI * 2, c = Math.cos(th), s = Math.sin(th);
      for (var j = 0; j < L; j++) {
        var r = loop[j][0], y = loop[j][1];
        if (loop[j][2] === 1 && opts.motif && depth > 0) {
          var v = y / H;
          if (v >= band[0] && v <= band[1]) {
            var bv = (v - band[0]) / (band[1] - band[0]);
            var m = sampleMotif(opts.motif, i / radial * repeat, 1 - bv);
            var d = sign * depth * m;
            r = Math.max(2.5, r + d);
            if (Math.abs(d) > 0.01) displaced++;
            maxDisp = Math.max(maxDisp, Math.abs(d));
          }
        }
        var k = (i * L + j) * 3;
        pos[k] = r * c; pos[k+1] = y; pos[k+2] = r * s;
      }
    }
    var idx = [];
    for (var a = 0; a < radial; a++) {
      var b = (a + 1) % radial;
      for (var j2 = 0; j2 < L - 1; j2++) {
        var v00=a*L+j2, v01=a*L+j2+1, v10=b*L+j2, v11=b*L+j2+1;
        idx.push(v00, v10, v01, v10, v11, v01);
      }
      // 截面环首尾相接（内底轴心->轴心底）闭合
      idx.push(a*L+L-1, b*L+L-1, a*L, b*L+L-1, b*L, a*L);
    }
    return { positions: pos, indices: new Uint32Array(idx), height: H,
             stats: { vertices: radial * L, triangles: idx.length / 3,
                      displacedVertices: displaced, maxDisplacement: +maxDisp.toFixed(3), wall: wall } };
  }

  // 边流形/水密检查：每条无向边恰被2个三角共用（轴心退化边除外计数报告）
  function checkManifold(mesh) {
    var edges = {}, idx = mesh.indices, pos = mesh.positions;
    // 按坐标焊接重合顶点（轴心/接缝）后再查边流形，与切片软件口径一致
    var weld = {}, wid = new Uint32Array(pos.length / 3), nw = 0;
    for (var vi = 0; vi < wid.length; vi++) {
      var wk = pos[vi*3].toFixed(3) + ',' + pos[vi*3+1].toFixed(3) + ',' + pos[vi*3+2].toFixed(3);
      if (weld[wk] === undefined) weld[wk] = nw++;
      wid[vi] = weld[wk];
    }
    function key(p, q) { p = wid[p]; q = wid[q]; return p < q ? p + '_' + q : q + '_' + p; }
    var degenerate = 0;
    for (var t = 0; t < idx.length; t += 3) {
      var a=idx[t], b=idx[t+1], c=idx[t+2];
      // 退化三角（两顶点同坐标，轴心处）
      function same(p,q){return pos[p*3]===pos[q*3]&&pos[p*3+1]===pos[q*3+1]&&pos[p*3+2]===pos[q*3+2];}
      if (same(a,b)||same(b,c)||same(a,c)) { degenerate++; continue; }
      [[a,b],[b,c],[c,a]].forEach(function(e){ var k=key(e[0],e[1]); edges[k]=(edges[k]||0)+1; });
    }
    var bad = 0, total = 0;
    for (var k in edges) { total++; if (edges[k] !== 2) bad++; }
    return { edges: total, nonManifoldEdges: bad, degenerateTriangles: degenerate,
             watertight: bad === 0 };
  }

  // 二进制STL（跳过退化三角）
  function toSTL(mesh, name) {
    var idx = mesh.indices, pos = mesh.positions, tris = [];
    function same(p,q){return pos[p*3]===pos[q*3]&&pos[p*3+1]===pos[q*3+1]&&pos[p*3+2]===pos[q*3+2];}
    for (var t = 0; t < idx.length; t += 3) {
      var a=idx[t],b=idx[t+1],c=idx[t+2];
      if (same(a,b)||same(b,c)||same(a,c)) continue;
      tris.push([a,b,c]);
    }
    var buf = new ArrayBuffer(84 + tris.length * 50);
    var dv = new DataView(buf);
    var header = 'GuiYiZhiChuan NixingTao ' + (name || '');
    for (var i = 0; i < Math.min(80, header.length); i++) dv.setUint8(i, header.charCodeAt(i) & 0x7f);
    dv.setUint32(80, tris.length, true);
    tris.forEach(function (tri, ti) {
      var o = 84 + ti * 50;
      var A=tri[0]*3,B=tri[1]*3,C=tri[2]*3;
      var ux=pos[B]-pos[A],uy=pos[B+1]-pos[A+1],uz=pos[B+2]-pos[A+2];
      var vx=pos[C]-pos[A],vy=pos[C+1]-pos[A+1],vz=pos[C+2]-pos[A+2];
      var nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx;
      var len = Math.hypot(nx,ny,nz) || 1;
      dv.setFloat32(o, nx/len, true); dv.setFloat32(o+4, ny/len, true); dv.setFloat32(o+8, nz/len, true);
      [A,B,C].forEach(function (p, pi) {
        dv.setFloat32(o+12+pi*12, pos[p], true);
        dv.setFloat32(o+16+pi*12, pos[p+1], true);
        dv.setFloat32(o+20+pi*12, pos[p+2], true);
      });
      dv.setUint16(o+48, 0, true);
    });
    return { buffer: buf, triangles: tris.length };
  }

  // 悬垂护栏：外轮廓斜率检查（dr/dy 过大=打印悬垂风险）
  function overhangWarnings(pts) {
    var outer = sampleProfile(pts, 90), warns = [];
    for (var i = 1; i < outer.length; i++) {
      var dr = outer[i][0] - outer[i-1][0], dy = Math.max(0.01, outer[i][1] - outer[i-1][1]);
      if (dr / dy > 1.2) warns.push({ y: +outer[i][1].toFixed(1), slope: +(dr/dy).toFixed(2) });
    }
    return warns;
  }

  /* ---- 广西铜鼓：鼓面极坐标浮雕 + 收腰鼓身 + 立蛙/环耳预制件 ---- */
  var DRUM_PRESET = { name: '广西铜鼓', pts: [[50,0],[54,7],[47,25],[43,48],[48,72],[57,90],[60,100]] };

  function sanitizeDrum(pts) {
    var out = pts.map(function (p) { return [clamp(+p[0] || 50, 30, 75), +p[1] || 0]; });
    out[0][1] = 0;
    for (var i = 1; i < out.length; i++) out[i][1] = Math.max(out[i][1], out[i-1][1] + 5);
    return out;
  }

  // 鼓面太阳纹：中心太阳 + 放射芒 + 同心弦纹，返回0-1浮雕强度
  function drumFacePattern(rn, theta, rings) {
    rings = clamp(Math.round(rings || 6), 3, 12);
    var sun = rn < 0.13 ? 1 : 0;
    var rays = (rn >= 0.13 && rn < 0.34 && Math.cos(theta * 12) > 0.25) ? 0.9 : 0;
    var band = rn >= 0.38 ? Math.pow(0.5 + 0.5 * Math.cos(rn * rings * Math.PI * 2), 3) : 0;
    var ticks = (rn > 0.78 && rn < 0.94 && Math.cos(theta * 36) > 0.55) ? 0.65 : 0;
    return clamp(Math.max(sun, rays, band, ticks), 0, 1);
  }

  function mergeMeshes(parts) {
    var vTotal = 0, iTotal = 0;
    parts.forEach(function (p) { vTotal += p.positions.length / 3; iTotal += p.indices.length; });
    var pos = new Float32Array(vTotal * 3), idx = new Uint32Array(iTotal), vo = 0, io = 0;
    parts.forEach(function (p) {
      pos.set(p.positions, vo * 3);
      for (var i = 0; i < p.indices.length; i++) idx[io++] = p.indices[i] + vo;
      vo += p.positions.length / 3;
    });
    return { positions: pos, indices: idx };
  }

  // 闭合二十面体细分椭球（立蛙身体/头/腿/眼，无退化三角）
  function ellipsoid(center, scale, rotY) {
    var t = (1 + Math.sqrt(5)) / 2;
    var verts = [[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]];
    var faces = [[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]];
    for (var sub = 0; sub < 2; sub++) {
      var cache = {}, next = [];
      function mid(a, b) {
        var k = Math.min(a,b) + '_' + Math.max(a,b);
        if (cache[k] !== undefined) return cache[k];
        var A=verts[a],B=verts[b],m=[(A[0]+B[0])/2,(A[1]+B[1])/2,(A[2]+B[2])/2];
        verts.push(m); return cache[k] = verts.length - 1;
      }
      faces.forEach(function (f) {
        var ab=mid(f[0],f[1]),bc=mid(f[1],f[2]),ca=mid(f[2],f[0]);
        next.push([f[0],ab,ca],[f[1],bc,ab],[f[2],ca,bc],[ab,bc,ca]);
      });
      faces = next;
    }
    var c=Math.cos(rotY||0),s=Math.sin(rotY||0),pos=new Float32Array(verts.length*3);
    verts.forEach(function (v,i) {
      var len=Math.hypot(v[0],v[1],v[2])||1;
      var x=v[0]/len*scale[0],y=v[1]/len*scale[1],z=v[2]/len*scale[2];
      pos[i*3]=center[0]+x*c+z*s; pos[i*3+1]=center[1]+y; pos[i*3+2]=center[2]-x*s+z*c;
    });
    var idx=[]; faces.forEach(function(f){idx.push(f[0],f[1],f[2]);});
    return {positions:pos,indices:new Uint32Array(idx)};
  }

  // 闭合圆环（环耳），局部平面为XY，法向Z
  function torus(center, R, r, rotY) {
    var A=36,B=14,pos=new Float32Array(A*B*3),idx=[];
    var c=Math.cos(rotY||0),s=Math.sin(rotY||0);
    for(var i=0;i<A;i++)for(var j=0;j<B;j++){
      var u=i/A*Math.PI*2,v=j/B*Math.PI*2;
      var x=(R+r*Math.cos(v))*Math.cos(u),y=(R+r*Math.cos(v))*Math.sin(u),z=r*Math.sin(v);
      var k=(i*B+j)*3;
      pos[k]=center[0]+x*c+z*s;pos[k+1]=center[1]+y;pos[k+2]=center[2]-x*s+z*c;
    }
    for(var a=0;a<A;a++)for(var b=0;b<B;b++){
      var a2=(a+1)%A,b2=(b+1)%B;
      idx.push(a*B+b,a2*B+b,a*B+b2,a2*B+b,a2*B+b2,a*B+b2);
    }
    return {positions:pos,indices:new Uint32Array(idx)};
  }

  function frog(angle, radius, topY) {
    var dirx=Math.cos(angle),dirz=Math.sin(angle),tx=-dirz,tz=dirx;
    function at(radial,tangent,y){return [dirx*radial+tx*tangent,y,dirz*radial+tz*tangent];}
    var rot=-angle;
    return [
      ellipsoid(at(radius,0,topY+3.2),[8,3.6,5.2],rot),          // 身体（朝外）
      ellipsoid(at(radius+6.5,0,topY+4.4),[4.2,3,4.4],rot),      // 头
      ellipsoid(at(radius+7.8,-2.4,topY+7),[1.25,1.25,1.25],rot),// 眼
      ellipsoid(at(radius+7.8,2.4,topY+7),[1.25,1.25,1.25],rot),
      ellipsoid(at(radius-4,-5.5,topY+1.6),[5.5,1.7,2.1],rot+0.55),
      ellipsoid(at(radius-4,5.5,topY+1.6),[5.5,1.7,2.1],rot-0.55),
      ellipsoid(at(radius+5,-5,topY+1.3),[4.4,1.4,1.7],rot-0.4),
      ellipsoid(at(radius+5,5,topY+1.3),[4.4,1.4,1.7],rot+0.4)
    ];
  }

  /* opts:{radial,rings,depth,profileN,faceRings,frogs,ears}
     主体为单一闭合回转网格；立蛙/环耳为闭合预制件并与主体相交，切片时由软件并集。 */
  function buildDrumMesh(pts, opts) {
    opts = opts || {};
    pts = sanitizeDrum(pts);
    var radial = opts.radial || 144;
    var profile = sampleProfile(pts, opts.profileN || 72).map(function(p){return [clamp(p[0],30,75),p[1]];});
    var H = profile[profile.length-1][1], R = profile[profile.length-1][0];
    var faceRings = opts.faceRings || 42;
    var depth = clamp(opts.depth == null ? 0.9 : opts.depth, 0, 1.5);
    var rings = clamp(Math.round(opts.rings || 6), 3, 12);
    var loop = [];
    for (var fi = 0; fi <= faceRings; fi++) loop.push([R * fi / faceRings, H, 1]); // 鼓面中心->边缘
    for (var pi = profile.length - 2; pi >= 0; pi--) loop.push([profile[pi][0], profile[pi][1], 0]); // 鼓身向下
    loop.push([0, 0, 0]); // 鼓底中心
    var L = loop.length, pos = new Float32Array(radial * L * 3);
    var displaced = 0, maxDisp = 0;
    for (var i = 0; i < radial; i++) {
      var th = i / radial * Math.PI * 2, c = Math.cos(th), s = Math.sin(th);
      for (var j = 0; j < L; j++) {
        var r=loop[j][0], y=loop[j][1];
        if (loop[j][2] === 1 && depth > 0) {
          var d = depth * drumFacePattern(r / R, th, rings);
          y += d;
          if (d > 0.01) displaced++;
          maxDisp = Math.max(maxDisp, d);
        }
        var k=(i*L+j)*3; pos[k]=r*c; pos[k+1]=y; pos[k+2]=r*s;
      }
    }
    var idx=[];
    for (var a=0;a<radial;a++) {
      var b=(a+1)%radial;
      for (var jj=0;jj<L-1;jj++) {
        var v00=a*L+jj,v01=a*L+jj+1,v10=b*L+jj,v11=b*L+jj+1;
        idx.push(v00,v01,v10,v10,v01,v11);
      }
      idx.push(a*L+L-1,a*L,b*L+L-1,b*L+L-1,a*L,b*L);
    }
    var parts=[{positions:pos,indices:new Uint32Array(idx)}];
    var frogCount = opts.frogs == null ? 4 : clamp(Math.round(opts.frogs),0,4);
    for (var f=0;f<frogCount;f++) parts=parts.concat(frog(f*Math.PI/2+Math.PI/4, R*0.72, H));
    if (opts.ears !== false) {
      var earY=H*0.68, earR=profile[Math.floor(profile.length*0.68)][0];
      [0,Math.PI].forEach(function(ang){
        parts.push(torus([Math.cos(ang)*(earR+3),earY,Math.sin(ang)*(earR+3)],8,2.1,-ang));
      });
    }
    var merged=mergeMeshes(parts);
    return { positions:merged.positions, indices:merged.indices, height:H+8.3, drumHeight:H, radius:R,
      stats:{vertices:merged.positions.length/3,triangles:merged.indices.length/3,
        displacedVertices:displaced,maxDisplacement:+maxDisp.toFixed(3),components:parts.length,
        frogs:frogCount,ears:opts.ears===false?0:2,rings:rings} };
  }

  var api = { PRESETS: PRESETS, WALL: WALL, sanitize: sanitize, sampleProfile: sampleProfile,
              crossSection: crossSection, sampleMotif: sampleMotif, buildMesh: buildMesh,
              checkManifold: checkManifold, toSTL: toSTL, overhangWarnings: overhangWarnings,
              DRUM_PRESET: DRUM_PRESET, sanitizeDrum: sanitizeDrum,
              drumFacePattern: drumFacePattern, buildDrumMesh: buildDrumMesh };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Craft3D = api;
})(typeof window !== 'undefined' ? window : globalThis);

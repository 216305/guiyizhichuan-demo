/* 桂遗智传全站诚实运行徽章 v8.0.1
   三态：smart=智能模式 / offline=离线检索 / degraded=已降级离线。
   状态必须与真实链路一致：没连后端或没配 Key 绝不显示智能模式；
   智能调用失败降级后显示 degraded，直到下一次成功或重新检测。
   用法：页面放 <span data-run-badge></span> 并引入本脚本自动检测；
   主站另加 data-run-badge-manual，由主站按所选模式调用 GuiyiRunBadge.set。 */
(function () {
  'use strict';
  var LABELS = { smart: '智能模式', offline: '离线检索', degraded: '已降级离线', disconnected: '后端未连接' };
  var current = { state: 'offline', detail: '本地知识库' };

  function ensureStyle() {
    if (document.getElementById('run-badge-style')) return;
    var s = document.createElement('style');
    s.id = 'run-badge-style';
    s.textContent =
      '.run-badge{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;font-weight:700;' +
      'border:1.5px solid;border-radius:999px;padding:4px 12px;white-space:nowrap;line-height:1.3}' +
      '.run-badge .rb-dot{width:8px;height:8px;border-radius:50%;background:currentColor;flex:none}' +
      '.run-badge.smart{color:#1d6b45;background:#e3f2e8;border-color:#2e8b5e}' +
      '.run-badge.offline{color:#33506b;background:#e8eef4;border-color:#7d97ad}' +
      '.run-badge.degraded{color:#8a5a00;background:#fdf0d3;border-color:#d99a16}' +
      '.run-badge.disconnected{color:#9c2b1d;background:#fbe7e4;border-color:#c0503f;border-style:dashed}' +
      '.pending-review{display:inline-flex;align-items:center;gap:4px;font-size:11.5px;font-weight:700;' +
      'color:#5b2d8e;background:#efe7fa;border:1px solid #8b5cc7;border-radius:999px;padding:1px 8px;white-space:nowrap}';
    document.head.appendChild(s);
  }

  function render() {
    ensureStyle();
    document.querySelectorAll('[data-run-badge]').forEach(function (el) {
      el.className = (el.className.replace(/\brun-badge\b|\bsmart\b|\boffline\b|\bdegraded\b|\bdisconnected\b/g, '').trim() + ' run-badge ' + current.state).trim();
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      el.title = '当前真实运行状态：' + LABELS[current.state] + (current.detail ? '（' + current.detail + '）' : '');
      el.innerHTML = '<span class="rb-dot" aria-hidden="true"></span>' +
        LABELS[current.state] + (current.detail ? ' · ' + current.detail : '');
    });
  }

  function set(state, detail) {
    if (!LABELS[state]) state = 'offline';
    current = { state: state, detail: detail || '' };
    render();
    return current;
  }

  /* 自动检测（子页面用）：只看后端与 Key 是否真实就绪，不猜。 */
  function refresh() {
    if (location.protocol !== 'http:' && location.protocol !== 'https:') {
      return Promise.resolve(set('disconnected', '本地知识库'));
    }
    var ctrl = ('AbortController' in window) ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 3000) : null;
    return fetch('/api/health', ctrl ? { signal: ctrl.signal } : {})
      .then(function (r) { if (!r.ok) throw new Error('health ' + r.status); return r.json(); })
      .then(function (d) {
        if (timer) clearTimeout(timer);
        if (d.degraded) return set('degraded', d.degrade_reason || '后端降级');
        return (d.mode === 'smart' || d.llm_configured)
          ? set('smart', '后端大模型已接入')
          : set('offline', '后端知识库 · 未配置 Key');
      })
      .catch(function () {
        if (timer) clearTimeout(timer);
        return set('disconnected', '本地知识库');
      });
  }

  window.GuiyiRunBadge = { set: set, refresh: refresh, get: function () { return current; }, LABELS: LABELS };

  document.addEventListener('DOMContentLoaded', function () {
    render();
    /* 主站徽章由主站按所选模式手动驱动，避免自动检测覆盖降级态 */
    if (!document.querySelector('[data-run-badge-manual]')) refresh();
  });
})();

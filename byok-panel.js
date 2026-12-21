/* ============================================================================
 * 桂遗智传 v8.2.0 BYOK 按需配置面板（纯原生 JS，零外部依赖）
 * - 默认离线，不主动开屏弹窗；由 run-badge.js 徽章点击触发 GuiyiBYOK.open()
 * - Key 仅存 sessionStorage（关闭标签页即销毁，不入 localStorage，不入导出备份）
 * - 未测试连通不置 verified=true，严格保证“没配 Key / 未测通不显智能绿”
 * ============================================================================ */
(function (global) {
  "use strict";

  const SESSION_KEY = "guiyi_byok_v1";

  const PRESETS = {
    deepseek: {
      label: "DeepSeek",
      baseUrl: "https://api.deepseek.com",
      model: "deepseek-flash",
      consoleUrl: "https://platform.deepseek.com/api_keys",
      consoleName: "DeepSeek 开放平台",
      hint: "默认 deepseek-flash（旧模型已于2026-07-24停用）",
    },
    zhipu: {
      label: "智谱 GLM",
      baseUrl: "https://open.bigmodel.cn/api/paas/v4",
      model: "glm-4-flash",
      consoleUrl: "https://bigmodel.cn/usercenter/proj-mgmt/apikeys",
      consoleName: "智谱开放平台",
      hint: "OpenAI 兼容路径为 /api/paas/v4，常用 glm-4-flash",
    },
    qwen: {
      label: "通义千问（百炼）",
      baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
      model: "qwen-plus",
      consoleUrl: "https://bailian.console.aliyun.com/",
      consoleName: "阿里云百炼控制台",
      hint: "登录百炼控制台后在 API-KEY 管理创建 Key；支持 qwen-plus / qwen-turbo 等 OpenAI 兼容模型",
    },
    custom: {
      label: "自定义 OpenAI 兼容",
      baseUrl: "",
      model: "",
      consoleUrl: "",
      consoleName: "",
      hint: "须为 HTTPS 且域名在服务端白名单内（防 SSRF）",
    },
  };

  function escHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
    }[c]));
  }

  function readStore() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const obj = JSON.parse(raw);
      return obj && typeof obj === "object" ? obj : null;
    } catch (_) {
      return null;
    }
  }

  function writeStore(obj) {
    try {
      if (!obj) {
        sessionStorage.removeItem(SESSION_KEY);
      } else {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(obj));
      }
    } catch (_) {}
    emitChange();
  }

  function getState() {
    const s = readStore();
    const hasKey = !!(s && s.apiKey && s.apiKey.trim());
    const enabled = !!(s && s.enabled && hasKey);
    const verified = !!(enabled && s.verified);
    return {
      provider: (s && s.provider && PRESETS[s.provider]) ? s.provider : "deepseek",
      baseUrl: (s && s.baseUrl) || PRESETS.deepseek.baseUrl,
      model: (s && s.model) || PRESETS.deepseek.model,
      hasKey,
      enabled,
      verified,
      latencyMs: (s && s.latencyMs) || null,
    };
  }

  function getHeaders() {
    const s = readStore();
    if (!s || !s.enabled || !s.verified || !s.apiKey) return {};
    const h = {
      "X-LLM-Provider": s.provider || "deepseek",
      "X-LLM-Api-Key": s.apiKey,
      "X-LLM-Model": s.model || "",
    };
    if (s.provider === "custom" && s.baseUrl) {
      h["X-LLM-Base-Url"] = s.baseUrl;
    }
    return h;
  }

  function emitChange() {
    const detail = getState();
    try {
      global.dispatchEvent(new CustomEvent("guiyi:byok-change", { detail }));
    } catch (_) {}
  }

  function ensureStyles() {
    if (document.getElementById("byok-modal-styles")) return;
    const style = document.createElement("style");
    style.id = "byok-modal-styles";
    style.textContent = `
@keyframes guiyiBubbleIn{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
.byok-mask{position:fixed;inset:0;z-index:10050;background:rgba(20,30,48,.52);backdrop-filter:blur(2px);
  display:flex;align-items:center;justify-content:center;padding:16px}
.byok-mask[hidden]{display:none!important}
.byok-dialog{width:min(520px,100%);max-height:90vh;overflow-y:auto;background:var(--c-porcelain,#FFFDF8);color:var(--c-ink,#232A2E);
  border:1px solid var(--line,#E3DAC6);border-left:3px solid var(--c-indigo,#1E3A4C);border-radius:10px;box-shadow:0 20px 50px rgba(20,42,57,.28);
  animation:guiyiBubbleIn .28s cubic-bezier(.22,.61,.36,1) both;
  font-family:"PingFang SC","Microsoft YaHei",system-ui,sans-serif;font-size:13.5px;line-height:1.55}
.byok-dialog *{box-sizing:border-box}
.byok-hd{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 18px;border-bottom:1px solid #e7decb}
.byok-hd h3{margin:0;font-size:16px;color:#142A39}
.byok-close{border:none;background:transparent;color:#6b7686;font-size:18px;padding:4px 8px;cursor:pointer;border-radius:6px}
.byok-close:hover{background:#f3ecdb;color:#22304a}
.byok-bd{padding:16px 18px;display:flex;flex-direction:column;gap:13px}
.byok-banner{background:#f3ecdb;border:1px solid #e2d9c4;border-left:3px solid var(--c-gold,#A8843C);border-radius:6px;
  padding:9px 12px;font-size:12.5px;color:#554c39}
.byok-field{display:flex;flex-direction:column;gap:5px}
.byok-field label{font-size:12.5px;font-weight:600;color:#334155;display:flex;justify-content:space-between;align-items:center}
.byok-field small{font-weight:400;color:#6b7686;font-size:11.5px}
.byok-input,.byok-select{width:100%;padding:8px 10px;border:1px solid #cfc4ad;border-radius:6px;background:#fff;
  color:#22304a;font-size:13px;font-family:inherit}
.byok-input:focus,.byok-select:focus{outline:none;border-color:var(--c-indigo,#1E3A4C);box-shadow:0 0 0 3px rgba(39,75,115,.14)}
.byok-input[readonly]{background:#f6f1e5;color:#5a6472;cursor:not-allowed}
.byok-key-wrap{display:flex;gap:6px}
.byok-key-wrap .byok-input{flex:1}
.byok-row2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
@media(max-width:520px){.byok-row2{grid-template-columns:1fr}}
.byok-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.byok-btn{appearance:none;border:1px solid #c9bea8;background:#fff;color:#22304a;padding:8px 13px;border-radius:7px;
  font-size:13px;font-weight:600;cursor:pointer;line-height:1.2}
.byok-btn:hover{background:#f3ecdb}
.byok-btn:disabled{opacity:.55;cursor:wait}
.byok-btn-primary{background:var(--c-indigo,#1E3A4C);border-color:var(--c-indigo,#1E3A4C);color:#fff}
.byok-btn-primary:hover{background:#142A39}
.byok-btn-danger{color:#b3261e;border-color:#e5b4b0}
.byok-btn-danger:hover{background:#fbeae7}
.byok-btn-ghost{background:transparent;border-color:transparent;color:#5a6472}
.byok-btn-ghost:hover{background:#f3ecdb;color:#22304a}
.byok-msg{padding:9px 11px;border-radius:6px;font-size:12.5px;display:none}
.byok-msg.on{display:block}
.byok-msg.ok{background:#e7f2ea;color:#1d4d31;border:1px solid #b5dec6}
.byok-msg.err{background:#fbeae7;color:#7c1d14;border:1px solid #f0bbb6}
.byok-msg.info{background:#edf2f8;color:#142A39;border:1px solid #c7d6e8}
.byok-guide{border:1px solid #e2d9c4;border-radius:8px;background:#faf6ec;padding:10px 12px}
.byok-guide summary{cursor:pointer;font-weight:600;color:var(--c-indigo,#1E3A4C);font-size:13px;user-select:none}
.byok-guide ol{margin:8px 0 10px 18px;padding:0;font-size:12.5px;color:#475569}
.byok-guide li{margin:4px 0}
.byok-vendors{display:flex;flex-wrap:wrap;gap:7px;margin-bottom:8px}
.byok-vendor-link{display:inline-flex;align-items:center;gap:4px;padding:6px 10px;border-radius:6px;
  border:1px solid var(--c-indigo,#1E3A4C);color:var(--c-indigo,#1E3A4C);background:#fff;text-decoration:none;font-size:12px;font-weight:600}
.byok-vendor-link:hover{background:var(--c-indigo,#1E3A4C);color:#fff}
.byok-disclaimer{font-size:11.5px;color:#6b7686;margin:0}
.byok-ft{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;
  padding:12px 18px;border-top:1px solid #e7decb;background:#faf6ec}
.byok-sec-tip{font-size:11.5px;color:#6b7686}
`;
    document.head.appendChild(style);
  }

  function ensureModal() {
    ensureStyles();
    let mask = document.getElementById("byokModalMask");
    if (mask) return mask;

    mask = document.createElement("div");
    mask.id = "byokModalMask";
    mask.className = "byok-mask";
    mask.hidden = true;
    mask.innerHTML = `
<div class="byok-dialog" role="dialog" aria-modal="true" aria-labelledby="byokModalTitle">
  <div class="byok-hd">
    <h3 id="byokModalTitle">大模型接入配置（BYOK · 可选）</h3>
    <button type="button" class="byok-close" id="byokCloseBtn" aria-label="关闭">✕</button>
  </div>
  <div class="byok-bd">
    <div class="byok-banner" id="byokStateBanner">
      默认使用<strong>离线核源检索</strong>，无需配置即可查非遗、做工坊；如需大模型深度问答，可自带 API Key。
    </div>

    <!-- 路径 1：已有 Key -->
    <div class="byok-row2">
      <div class="byok-field">
        <label for="byokProvider">厂商预设</label>
        <select id="byokProvider" class="byok-select">
          <option value="deepseek">DeepSeek</option>
          <option value="zhipu">智谱 GLM</option>
          <option value="qwen">通义千问（百炼）</option>
          <option value="custom">自定义 OpenAI 兼容</option>
        </select>
      </div>
      <div class="byok-field">
        <label for="byokModel">模型名称</label>
        <input id="byokModel" class="byok-input" type="text" autocomplete="off" spellcheck="false" placeholder="如 deepseek-flash">
      </div>
    </div>

    <div class="byok-field">
      <label for="byokBaseUrl">Base URL <small id="byokUrlHint"></small></label>
      <input id="byokBaseUrl" class="byok-input" type="url" autocomplete="off" spellcheck="false" placeholder="https://...">
    </div>

    <div class="byok-field">
      <label for="byokApiKey">API Key <small>仅存当前标签页 sessionStorage，关闭即销毁</small></label>
      <div class="byok-key-wrap">
        <input id="byokApiKey" class="byok-input" type="password" autocomplete="new-password" spellcheck="false" placeholder="粘贴你的 API Key（如 sk-...）">
        <button type="button" class="byok-btn" id="byokToggleKeyBtn">显示</button>
      </div>
    </div>

    <div class="byok-actions">
      <button type="button" class="byok-btn byok-btn-primary" id="byokTestBtn">测试连通并启用</button>
      <button type="button" class="byok-btn byok-btn-danger" id="byokClearBtn">一键清除 Key</button>
    </div>

    <div class="byok-msg" id="byokStatusMsg" role="status"></div>

    <!-- 路径 2：还没有 Key（默认折叠） -->
    <details class="byok-guide" id="byokGuide">
      <summary>还没有 API Key？展开 3 步获取教程与官方入口</summary>
      <ol>
        <li>点击下方任一厂商官方平台，注册并登录控制台。</li>
        <li>在「API Keys / 密钥管理」页面新建密钥并立即复制。</li>
        <li>回到本窗口选择对应厂商、粘贴密钥，点「测试连通并启用」即可。</li>
      </ol>
      <div class="byok-vendors">
        <a class="byok-vendor-link" href="${PRESETS.deepseek.consoleUrl}" target="_blank" rel="noopener noreferrer">DeepSeek 控制台 ↗</a>
        <a class="byok-vendor-link" href="${PRESETS.zhipu.consoleUrl}" target="_blank" rel="noopener noreferrer">智谱 GLM 控制台 ↗</a>
        <a class="byok-vendor-link" href="${PRESETS.qwen.consoleUrl}" target="_blank" rel="noopener noreferrer">阿里云百炼控制台 ↗</a>
      </div>
      <p class="byok-disclaimer">说明：各平台实名要求、免费/试用额度及计费规则以官方最新页面为准；本系统不代管账号，密钥仅通过请求头透传至本地后端，不写入磁盘和日志。</p>
    </details>
  </div>

  <!-- 路径 3：暂不配置 / 切回离线 -->
  <div class="byok-ft">
    <span class="byok-sec-tip">不写入 localStorage · 不随备份导出</span>
    <button type="button" class="byok-btn byok-btn-ghost" id="byokSkipBtn">暂不配置，继续离线模式</button>
  </div>
</div>`;
    document.body.appendChild(mask);
    bindModalEvents(mask);
    return mask;
  }

  function showMsg(text, kind) {
    const el = document.getElementById("byokStatusMsg");
    if (!el) return;
    if (!text) {
      el.className = "byok-msg";
      el.textContent = "";
      return;
    }
    el.className = "byok-msg on " + (kind || "info");
    el.textContent = text;
  }

  function applyProviderFields(provider, keepCustomValues) {
    const p = PRESETS[provider] || PRESETS.deepseek;
    const urlEl = document.getElementById("byokBaseUrl");
    const modelEl = document.getElementById("byokModel");
    const hintEl = document.getElementById("byokUrlHint");
    const isCustom = provider === "custom";

    if (hintEl) hintEl.textContent = p.hint;
    if (urlEl) {
      urlEl.readOnly = !isCustom;
      if (!isCustom) urlEl.value = p.baseUrl;
      else if (!keepCustomValues) urlEl.value = "";
    }
    if (modelEl && (!keepCustomValues || !modelEl.value.trim())) {
      modelEl.value = p.model;
    }
  }

  function syncFormFromStore() {
    const raw = readStore();
    const st = getState();
    const provEl = document.getElementById("byokProvider");
    const urlEl = document.getElementById("byokBaseUrl");
    const modelEl = document.getElementById("byokModel");
    const keyEl = document.getElementById("byokApiKey");
    const banner = document.getElementById("byokStateBanner");
    const skipBtn = document.getElementById("byokSkipBtn");

    if (provEl) provEl.value = st.provider;
    applyProviderFields(st.provider, true);
    if (st.provider === "custom" && urlEl) urlEl.value = (raw && raw.baseUrl) || "";
    if (modelEl) modelEl.value = (raw && raw.model) || PRESETS[st.provider].model;
    if (keyEl) {
      keyEl.value = (raw && raw.apiKey) || "";
      keyEl.type = "password";
    }
    const tog = document.getElementById("byokToggleKeyBtn");
    if (tog) tog.textContent = "显示";

    if (banner) {
      banner.innerHTML = st.verified
        ? `当前状态：<strong>智能模式已连通（${escHtml(PRESETS[st.provider].label)} · ${escHtml(st.model)}）</strong>。关闭本标签页后 Key 自动清除。`
        : `当前状态：<strong>离线核源检索</strong>（默认）。填入自有 Key 并测试连通后即可启用大模型。`;
    }
    if (skipBtn) {
      skipBtn.textContent = st.verified ? "切回离线模式" : "暂不配置，继续离线模式";
    }
    showMsg("", "");
  }

  function invalidateIfEdited() {
    const raw = readStore();
    if (raw && raw.verified) {
      raw.verified = false;
      raw.enabled = false;
      writeStore(raw);
      showMsg("配置已修改，请重新点击「测试连通并启用」（当前已切回离线）", "info");
    }
  }

  async function runTestAndEnable() {
    const prov = document.getElementById("byokProvider").value;
    const baseUrl = document.getElementById("byokBaseUrl").value.trim();
    const model = document.getElementById("byokModel").value.trim();
    const apiKey = document.getElementById("byokApiKey").value.trim();
    const btn = document.getElementById("byokTestBtn");

    if (!apiKey) {
      showMsg("请先粘贴 API Key，或点击下方「暂不配置，继续离线模式」", "err");
      document.getElementById("byokApiKey").focus();
      return;
    }
    if (prov === "custom" && !/^https:\/\/.+/i.test(baseUrl)) {
      showMsg("自定义模式必须填写合法的 https:// Base URL", "err");
      document.getElementById("byokBaseUrl").focus();
      return;
    }
    if (!model) {
      showMsg("请填写模型名称", "err");
      document.getElementById("byokModel").focus();
      return;
    }

    btn.disabled = true;
    btn.textContent = "测试连通中…";
    showMsg("正在经本地后端代理测试连通性（不写入日志）…", "info");

    const headers = {
      "Accept": "application/json",
      "X-LLM-Provider": prov,
      "X-LLM-Api-Key": apiKey,
      "X-LLM-Model": model,
    };
    if (prov === "custom") headers["X-LLM-Base-Url"] = baseUrl;

    try {
      const resp = await fetch("/api/byok/test", { method: "POST", headers });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data.ok) {
        writeStore({
          provider: prov,
          baseUrl: prov === "custom" ? baseUrl : PRESETS[prov].baseUrl,
          model: data.model || model,
          apiKey,
          enabled: true,
          verified: true,
          latencyMs: data.latency_ms || null,
        });
        syncFormFromStore();
        showMsg(`已启用智能模式：${data.message || "连通正常"}`, "ok");
      } else {
        showMsg(data.message || `连通失败（HTTP ${resp.status}），仍保持离线模式`, "err");
      }
    } catch (_) {
      showMsg("无法连接本地后端服务，请先确认后端已启动", "err");
    } finally {
      btn.disabled = false;
      btn.textContent = "测试连通并启用";
    }
  }

  function clearAll() {
    writeStore(null);
    syncFormFromStore();
    showMsg("已清除本会话 API Key，并恢复离线核源模式", "ok");
  }

  function closeModal() {
    const mask = document.getElementById("byokModalMask");
    if (mask) mask.hidden = true;
  }

  function openModal() {
    const mask = ensureModal();
    syncFormFromStore();
    mask.hidden = false;
  }

  function bindModalEvents(mask) {
    mask.addEventListener("click", (e) => {
      if (e.target === mask) closeModal();
    });
    document.getElementById("byokCloseBtn").addEventListener("click", closeModal);
    document.getElementById("byokProvider").addEventListener("change", (e) => {
      applyProviderFields(e.target.value, false);
      invalidateIfEdited();
    });
    ["byokBaseUrl", "byokModel", "byokApiKey"].forEach((id) => {
      document.getElementById(id).addEventListener("input", invalidateIfEdited);
    });
    document.getElementById("byokToggleKeyBtn").addEventListener("click", (e) => {
      const inp = document.getElementById("byokApiKey");
      const show = inp.type === "password";
      inp.type = show ? "text" : "password";
      e.target.textContent = show ? "隐藏" : "显示";
    });
    document.getElementById("byokTestBtn").addEventListener("click", runTestAndEnable);
    document.getElementById("byokClearBtn").addEventListener("click", clearAll);
    document.getElementById("byokSkipBtn").addEventListener("click", () => {
      const raw = readStore();
      if (raw && raw.enabled) {
        raw.enabled = false;
        raw.verified = false;
        writeStore(raw);
      }
      closeModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !mask.hidden) closeModal();
    });
  }

  global.GuiyiBYOK = {
    open: openModal,
    close: closeModal,
    clear: clearAll,
    getState,
    getHeaders,
    isSmartReady: () => getState().verified,
  };
})(window);
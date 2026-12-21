/* 系统监控台回执广播：问答/工艺真实接口回执推送给 monitor.html（同源） */
(function () {
  function broadcast(receipt) {
    receipt.ts = Date.now();
    try { new BroadcastChannel("guiyi-monitor").postMessage(receipt); } catch (e) {}
    try { localStorage.setItem("guiyi_monitor_receipt", JSON.stringify(receipt)); } catch (e) {}
  }
  window.__guiyiMonitorBroadcast = broadcast;
  var origFetch = window.fetch;
  if (!origFetch || origFetch.__guiyiWrapped) return;
  function wrapped(input, init) {
    var url = typeof input === "string" ? input : (input && input.url) || "";
    return origFetch.apply(this, arguments).then(function (resp) {
      try {
        if (url.indexOf("/api/chat") >= 0 || url.indexOf("/api/craft/float-check") >= 0 ||
            url.indexOf("/api/craft/compile") >= 0) {
          resp.clone().json().then(function (d) {
            if (url.indexOf("/api/chat") >= 0) {
              broadcast({ kind: "chat", refused: !!d.refused, retriever: d.retriever || "",
                          hits: (d.retrieval || []).length });
            } else if (url.indexOf("float-check") >= 0) {
              broadcast({ kind: "float", source: "接口校验", violation_count: d.violation_count,
                          max_float: d.max_float, ok: !!d.ok });
            } else if (d.float_report) {
              broadcast({ kind: "float", source: "语义编译", violation_count: d.float_report.violation_count,
                          max_float: d.float_report.max_float, ok: d.float_report.violation_count === 0 });
            }
          }).catch(function () {});
        }
      } catch (e) {}
      return resp;
    });
  }
  wrapped.__guiyiWrapped = true;
  window.fetch = wrapped;
})();

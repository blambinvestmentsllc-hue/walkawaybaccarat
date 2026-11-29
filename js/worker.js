/* Monte Carlo worker. Keeps the page thread free while shoes are dealt. */
importScripts(new URL("sim.js", self.location.href).href);

self.onmessage = function (event) {
  var data = event.data || {};
  try {
    if (data.cmd === "batch") {
      var results = (data.configs || []).map(function (cfg) {
        return self.WabSim.run(cfg);
      });
      self.postMessage({ type: "done", job: data.job, results: results });
      return;
    }
    if (data.cmd === "edge") {
      self.postMessage({
        type: "done",
        job: data.job,
        edge: self.WabSim.houseEdge(data.hands || 400000, data.seed || 1)
      });
      return;
    }
    var result = self.WabSim.run(data.config, function (done, total) {
      self.postMessage({ type: "progress", job: data.job, done: done, total: total });
    });
    self.postMessage({ type: "done", job: data.job, result: result });
  } catch (err) {
    self.postMessage({
      type: "error",
      job: data.job,
      message: err && err.message ? err.message : "The simulation failed."
    });
  }
};

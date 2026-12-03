(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var refreshBtn = $("refreshBtn");
  var loading = $("loading");
  var errorBox = $("errorBox");
  var lastReport = null;

  function fmtUsd(value) {
    if (typeof value !== "number" || !isFinite(value)) return "n/a";
    if (value >= 1e9) return "$" + (value / 1e9).toFixed(2) + "B";
    if (value >= 1e6) return "$" + (value / 1e6).toFixed(2) + "M";
    if (value >= 1e3) return "$" + (value / 1e3).toFixed(1) + "K";
    if (value >= 1) return "$" + value.toFixed(2);
    return "$" + value.toFixed(6);
  }
  function fmtPct(value) {
    if (typeof value !== "number" || !isFinite(value)) return "n/a";
    return (value >= 0 ? "+" : "") + value.toFixed(2) + "%";
  }
  function fmtCompact(value) {
    if (typeof value !== "number" || !isFinite(value)) return "n/a";
    if (value >= 1e9) return (value / 1e9).toFixed(2) + "B";
    if (value >= 1e6) return (value / 1e6).toFixed(2) + "M";
    if (value >= 1e3) return (value / 1e3).toFixed(1) + "K";
    return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
  }
  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  function kpi(label, value, sub, tone) {
    var card = el("div", "kpi");
    card.appendChild(el("div", "k", label));
    var v = el("div", "v", value);
    if (tone) v.classList.add(tone);
    card.appendChild(v);
    card.appendChild(el("div", "s", sub));
    return card;
  }

  function renderChart(tokens) {
    var chart = $("chart");
    clear(chart);
    var rows = tokens.filter(function (t) { return typeof t.change7d === "number"; }).sort(function (a, b) { return b.change7d - a.change7d; });
    if (!rows.length) {
      chart.appendChild(el("p", "chart-empty", "No 7-day returns in this snapshot."));
      return;
    }
    var w = 640, rowH = 22, padTop = 10, labelW = 100, barW = 390, center = labelW + barW / 2, h = padTop * 2 + rows.length * rowH;
    var maxAbs = Math.max.apply(null, rows.map(function (r) { return Math.abs(r.change7d); }).concat([1]));
    var parts = ['<svg viewBox="0 0 ' + w + " " + h + '" role="img" aria-label="Seven day returns by token">'];
    parts.push('<line x1="' + center + '" y1="0" x2="' + center + '" y2="' + h + '" stroke="rgba(148,163,184,.18)" stroke-width="1"/>');
    rows.forEach(function (t, i) {
      var y = padTop + i * rowH;
      var len = Math.abs(t.change7d) / maxAbs * (barW / 2 - 8);
      var x = t.change7d >= 0 ? center : center - len;
      var color = t.change7d >= 0 ? "#5eead4" : "#fb7185";
      parts.push('<text x="0" y="' + (y + 15) + '" fill="#93a4bb" font-size="11" font-family="ui-sans-serif,Segoe UI,Arial">' + t.symbol + "</text>");
      parts.push('<rect x="' + x.toFixed(1) + '" y="' + (y + 6) + '" width="' + Math.max(2, len).toFixed(1) + '" height="10" rx="3" fill="' + color + '" opacity=".8"/>');
      parts.push('<text x="' + (center + (t.change7d >= 0 ? len + 6 : -len - 6)) + '" y="' + (y + 15) + '" text-anchor="' + (t.change7d >= 0 ? "start" : "end") + '" fill="' + color + '" font-size="10" font-family="ui-sans-serif,Segoe UI,Arial">' + fmtPct(t.change7d) + "</text>");
    });
    parts.push("</svg>");
    chart.innerHTML = parts.join("");
  }

  function render(report) {
    lastReport = report;
    loading.hidden = true;
    errorBox.hidden = true;
    ["kpis", "breadthPanel", "chartPanel", "pulsePanel", "bucketsPanel", "moversPanel", "tablePanel", "memoPanel"].forEach(function (id) { $(id).hidden = false; });
    $("updatedAt").textContent = "Updated " + new Date(report.generatedAt).toLocaleString();

    var s = report.summary;
    var kpis = $("kpis");
    clear(kpis);
    kpis.appendChild(kpi("SOL price", fmtUsd(s.sol?.price), "7d " + fmtPct(s.sol?.change7d), s.sol?.change7d >= 0 ? "good" : "bad"));
    kpis.appendChild(kpi("Basket market cap", fmtUsd(s.totalMcap), "24h volume " + fmtUsd(s.totalVolume)));
    kpis.appendChild(kpi("Breadth (7d)", s.breadth === null ? "n/a" : s.breadth.toFixed(1) + "%", s.positive + " up · " + s.negative + " down", s.breadth >= 65 ? "good" : s.breadth < 40 ? "bad" : ""));
    kpis.appendChild(kpi("Median 7d", fmtPct(s.median7d), "cap-weighted " + fmtPct(s.weighted7d), s.median7d >= 0 ? "good" : "bad"));

    $("breadthTitle").textContent = "Breadth: " + s.breadthLabel;
    var width = s.breadth === null ? 0 : Math.max(0, Math.min(100, s.breadth));
    $("breadthFill").style.width = width + "%";
    $("breadthMarker").style.left = width + "%";
    $("breadthCopy").textContent = s.breadth === null
      ? "No 7-day returns were available for the basket."
      : s.positive + " of " + s.count + " tracked tokens are positive over 7 days. The median move is " + fmtPct(s.median7d) + "; the best-to-worst spread is " + (s.dispersion === null ? "n/a" : s.dispersion.toFixed(1) + " percentage points") + ".";

    renderChart(report.tokens);

    var pulse = $("pulse");
    clear(pulse);
    function pulseRow(label, value, tone) {
      var r = el("div", "pulse-row");
      r.appendChild(el("span", "", label));
      var b = el("b", tone || "", value);
      r.appendChild(b);
      pulse.appendChild(r);
    }
    var epoch = report.pulse.epoch;
    pulseRow("Solana slot", report.pulse.slot === null ? "n/a" : String(report.pulse.slot));
    pulseRow("Epoch", epoch ? "#" + epoch.epoch : "n/a");
    pulseRow("Epoch progress", epoch ? Math.round((epoch.slotIndex / epoch.slotsInEpoch) * 100) + "%" : "n/a");
    pulseRow("TPS (recent samples)", report.pulse.tps === null ? "n/a" : Math.round(report.pulse.tps).toLocaleString("en-US"), "good");
    pulseRow("Avg tx per slot", report.pulse.avgTxPerSlot === null ? "n/a" : report.pulse.avgTxPerSlot.toFixed(1));
    pulseRow("Circulating SOL", fmtCompact(report.pulse.supply?.circulating));

    var buckets = $("buckets");
    clear(buckets);
    report.buckets.forEach(function (b) {
      var row = el("div", "bucket");
      row.appendChild(el("span", "", b.key + " · " + b.count + " tokens"));
      var v = el("b", b.median7d >= 0 ? "pos" : "neg", fmtPct(b.median7d));
      row.appendChild(v);
      buckets.appendChild(row);
    });

    var movers = $("movers");
    clear(movers);
    function moverList(title, items, cls) {
      var wrap = el("div");
      wrap.appendChild(el("h4", "", title));
      items.forEach(function (t) {
        var row = el("div", "mover");
        row.appendChild(el("b", "", t.symbol));
        row.appendChild(el("span", cls, fmtPct(t.change7d)));
        wrap.appendChild(row);
      });
      return wrap;
    }
    movers.appendChild(moverList("Top 5 (7d)", report.topGainers, "pos"));
    movers.appendChild(moverList("Bottom 5 (7d)", report.laggards, "neg"));

    var tbody = $("tokenRows");
    clear(tbody);
    report.tokens.forEach(function (t) {
      var tr = document.createElement("tr");
      var td = document.createElement("td");
      var cell = el("div", "token-cell");
      if (t.image) {
        var img = document.createElement("img");
        img.src = t.image;
        img.alt = "";
        img.loading = "lazy";
        cell.appendChild(img);
      }
      var meta = el("div");
      meta.appendChild(el("b", "", t.symbol));
      meta.appendChild(el("span", "", t.name));
      cell.appendChild(meta);
      td.appendChild(cell);
      tr.appendChild(td);
      [fmtUsd(t.price), fmtPct(t.change24h), fmtPct(t.change7d), fmtPct(t.change30d), fmtUsd(t.marketCap)].forEach(function (value, index) {
        var c = document.createElement("td");
        c.textContent = value;
        if (index === 1 || index === 2 || index === 3) {
          var n = index === 1 ? t.change24h : index === 2 ? t.change7d : t.change30d;
          if (typeof n === "number") c.className = n >= 0 ? "pos" : "neg";
        }
        tr.appendChild(c);
      });
      tbody.appendChild(tr);
    });

    $("memo").textContent = report.memo;
    var warnings = $("warnings");
    clear(warnings);
    warnings.hidden = !report.warnings || report.warnings.length === 0;
    if (report.warnings && report.warnings.length) {
      warnings.appendChild(el("strong", "", "Data warnings"));
      report.warnings.forEach(function (w) { warnings.appendChild(el("div", "", "• " + w)); });
    }
  }

  function showError(message) {
    loading.hidden = true;
    errorBox.hidden = false;
    errorBox.textContent = message;
  }

  async function load() {
    refreshBtn.disabled = true;
    refreshBtn.textContent = "Refreshing…";
    loading.hidden = false;
    errorBox.hidden = true;
    try {
      var res = await fetch("/api/breadth");
      var data = await res.json().catch(function () { return {}; });
      if (!res.ok) throw new Error(data.error || "The server returned HTTP " + res.status);
      render(data);
    } catch (error) {
      showError(error.message || "Could not load the dashboard.");
    } finally {
      refreshBtn.disabled = false;
      refreshBtn.innerHTML = 'Refresh snapshot <span aria-hidden="true">→</span>';
    }
  }

  refreshBtn.addEventListener("click", load);
  $("copyBtn").addEventListener("click", async function () {
    if (!lastReport) return;
    try {
      await navigator.clipboard.writeText(lastReport.memo);
      $("copyBtn").textContent = "Copied";
      setTimeout(function () { $("copyBtn").textContent = "Copy"; }, 1500);
    } catch {
      var ta = document.createElement("textarea");
      ta.value = lastReport.memo;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      $("copyBtn").textContent = "Copied";
      setTimeout(function () { $("copyBtn").textContent = "Copy"; }, 1500);
    }
  });

  load();
}());

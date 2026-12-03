(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };
  var form = $("searchForm");
  var input = $("mint");
  var runBtn = $("runBtn");
  var progress = $("progress");
  var progressLabel = $("progressLabel");
  var progressSteps = Array.prototype.slice.call($("progressSteps").children);
  var errorBox = $("errorBox");
  var results = $("results");
  var progressTimer = null;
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
  function shortAddr(value) {
    if (!value) return "revoked";
    return value.slice(0, 6) + "…" + value.slice(-4);
  }
  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  function setProgress(active) {
    progress.hidden = !active;
    if (!active) {
      clearInterval(progressTimer);
      return;
    }
    progressSteps.forEach(function (s) { s.classList.remove("active"); });
    var i = 0;
    progressSteps[0].classList.add("active");
    progressLabel.textContent = "Reading Solana state and CoinGecko data…";
    clearInterval(progressTimer);
    progressTimer = setInterval(function () {
      i = Math.min(i + 1, progressSteps.length - 1);
      progressSteps.forEach(function (s, index) { s.classList.toggle("active", index <= i); });
      if (i === 1) progressLabel.textContent = "Scoring authorities, concentration and liquidity…";
      if (i === 2) progressLabel.textContent = "Writing the source-linked memo…";
    }, 900);
  }

  function showError(message) {
    errorBox.hidden = false;
    errorBox.textContent = message;
    results.hidden = true;
  }

  function renderChart(prices) {
    var chart = $("chart");
    clear(chart);
    if (!Array.isArray(prices) || prices.length < 2) {
      chart.appendChild(el("p", "chart-empty", "No chart data for this mint."));
      $("chartFoot").textContent = "CoinGecko returned no hourly price series.";
      return;
    }
    var values = prices.map(function (p) { return Number(p[1]); }).filter(function (v) { return isFinite(v); });
    if (values.length < 2) {
      chart.appendChild(el("p", "chart-empty", "No usable price points."));
      return;
    }
    var min = Math.min.apply(null, values);
    var max = Math.max.apply(null, values);
    var span = max - min || 1;
    var w = 600, h = 180, pad = 12;
    var pts = values.map(function (v, i) {
      var x = pad + (i / (values.length - 1)) * (w - pad * 2);
      var y = pad + (1 - (v - min) / span) * (h - pad * 2);
      return x.toFixed(1) + "," + y.toFixed(1);
    });
    var area = pts.join(" ") + " " + (w - pad) + "," + (h - pad) + " " + pad + "," + (h - pad);
    var svg = '<svg viewBox="0 0 ' + w + " " + h + '" preserveAspectRatio="none" role="img" aria-label="Seven day price chart">' +
      '<defs><linearGradient id="chartGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#5eead4" stop-opacity=".28"/><stop offset="100%" stop-color="#5eead4" stop-opacity="0"/></linearGradient></defs>' +
      '<polygon points="' + area + '" fill="url(#chartGrad)"/>' +
      '<polyline points="' + pts.join(" ") + '" fill="none" stroke="#5eead4" stroke-width="2" vector-effect="non-scaling-stroke"/>' +
      "</svg>";
    chart.innerHTML = svg;
    var first = values[0];
    var last = values[values.length - 1];
    var change = first ? ((last - first) / first) * 100 : null;
    $("chartFoot").innerHTML = "";
    $("chartFoot").appendChild(el("span", "", "7d change " + fmtPct(change)));
    var source = el("span", "", "Data by CoinGecko API");
    $("chartFoot").appendChild(source);
  }

  function metric(key, value, source, tone) {
    var card = el("div", "metric");
    card.appendChild(el("div", "k", key));
    var v = el("div", "v", value);
    if (tone) v.classList.add(tone);
    card.appendChild(v);
    card.appendChild(el("div", "s", source));
    return card;
  }

  function render(report) {
    lastReport = report;
    results.hidden = false;
    errorBox.hidden = true;
    var token = report.token;
    var risk = report.risk;
    var metrics = report.metrics;

    var img = $("tokenImage");
    if (token && token.image) {
      img.src = token.image;
      img.alt = (token.name || "Token") + " logo";
      img.hidden = false;
    } else {
      img.removeAttribute("src");
      img.alt = "";
      img.hidden = true;
    }
    $("tokenSymbol").textContent = token ? (token.symbol || "?").toUpperCase() : "UNKNOWN";
    $("tokenName").textContent = token ? token.name : "Unindexed Solana token";
    $("tokenMint").textContent = report.mint;

    $("verdictTitle").textContent = risk.verdict;
    $("verdictText").textContent = "The agent found " + risk.flags.length + " risk flag" + (risk.flags.length === 1 ? "" : "s") + " and " + risk.positives.length + " positive check" + (risk.positives.length === 1 ? "" : "s") + ". Read the memo and the raw sources before acting.";
    var tags = $("verdictTags");
    clear(tags);
    if (token && token.categories) {
      token.categories.slice(0, 3).forEach(function (c) { tags.appendChild(el("span", "", c)); });
    }
    if (metrics.rank) tags.appendChild(el("span", "", "Rank #" + metrics.rank));
    tags.appendChild(el("span", "", "Not financial advice"));

    var score = Math.max(0, Math.min(100, risk.score));
    $("scoreValue").textContent = String(score);
    $("scoreGrade").textContent = risk.grade;
    var ring = $("ringValue");
    var circumference = 314.16;
    ring.style.strokeDashoffset = String(circumference * (1 - score / 100));
    ring.style.stroke = score >= 80 ? "#5eead4" : score >= 65 ? "#fbbf24" : "#fb7185";

    var grid = $("metrics");
    clear(grid);
    grid.appendChild(metric("Price", fmtUsd(metrics.priceUsd), "CoinGecko"));
    grid.appendChild(metric("Market cap", fmtUsd(metrics.marketCap), "CoinGecko"));
    grid.appendChild(metric("24h volume", fmtUsd(metrics.volume24h), "CoinGecko"));
    grid.appendChild(metric("24h change", fmtPct(metrics.change24h), "CoinGecko", metrics.change24h >= 0 ? "good" : "bad"));
    grid.appendChild(metric("7d change", fmtPct(metrics.change7d), "CoinGecko", metrics.change7d >= 0 ? "good" : "bad"));
    grid.appendChild(metric("Top-10 share", metrics.top10Pct === null ? "n/a" : metrics.top10Pct.toFixed(1) + "%", metrics.holdersAvailable ? metrics.holderSource : "unavailable", metrics.top10Pct !== null && metrics.top10Pct >= 50 ? "bad" : ""));
    grid.appendChild(metric("Onchain liquidity", fmtUsd(metrics.liquidity), metrics.liquidity === null ? "unavailable" : "RugCheck"));
    grid.appendChild(metric("Holders", fmtCompact(metrics.totalHolders), metrics.totalHolders === null ? "unavailable" : "RugCheck"));

    renderChart(report.chart ? report.chart.prices : null);

    var onchain = $("onchain");
    clear(onchain);
    function row(label, value, tone) {
      var r = el("div", "onchain-row");
      r.appendChild(el("span", "", label));
      var b = el("b", tone || "", value);
      r.appendChild(b);
      onchain.appendChild(r);
    }
    row("Mint authority", metrics.mintAuthority ? shortAddr(metrics.mintAuthority) : "revoked", metrics.mintAuthority ? "bad" : "good");
    row("Freeze authority", metrics.freezeAuthority ? shortAddr(metrics.freezeAuthority) : "revoked", metrics.freezeAuthority ? "bad" : "good");
    row("Supply", fmtCompact(metrics.supplyUi) + " " + (token ? (token.symbol || "").toUpperCase() : ""));
    row("Decimals", metrics.decimals === null ? "n/a" : String(metrics.decimals));
    row("Top-10 share", metrics.top10Pct === null ? "unavailable" : metrics.top10Pct.toFixed(1) + "%", metrics.top10Pct !== null && metrics.top10Pct >= 50 ? "bad" : "");
    row("Top-1 share", metrics.top1Pct === null ? "unavailable" : metrics.top1Pct.toFixed(1) + "%");
    row("Solana slot", report.solana?.slot ? String(report.solana.slot) : "n/a");

    var flagBox = $("flags");
    clear(flagBox);
    $("flagCount").textContent = String(risk.flags.length);
    if (risk.flags.length === 0) {
      flagBox.appendChild(el("p", "empty-note", "No flags triggered by the current rule set. This is not proof of safety."));
    } else {
      risk.flags.forEach(function (f) {
        var box = el("div", "flag " + f.severity);
        var top = el("div", "ft");
        top.appendChild(el("span", "", f.title));
        top.appendChild(el("span", "fs", f.severity));
        box.appendChild(top);
        box.appendChild(el("p", "", f.detail + " (" + f.source + ")"));
        flagBox.appendChild(box);
      });
    }

    var posBox = $("positives");
    clear(posBox);
    $("positiveCount").textContent = String(risk.positives.length);
    if (risk.positives.length === 0) {
      posBox.appendChild(el("p", "empty-note", "No positive checks passed with the available data."));
    } else {
      risk.positives.forEach(function (p) {
        var box = el("div", "flag");
        var top = el("div", "ft");
        top.appendChild(el("span", "", p.title));
        top.appendChild(el("span", "fs", "passed"));
        box.appendChild(top);
        box.appendChild(el("p", "", p.detail + " (" + p.source + ")"));
        posBox.appendChild(box);
      });
    }

    var next = $("nextSteps");
    clear(next);
    var steps = [];
    if (metrics.mintAuthority) steps.push("Find out who controls the mint authority and whether there is a credible revocation plan.");
    if (metrics.freezeAuthority) steps.push("Confirm who controls the freeze authority and under what policy it can be used.");
    if (metrics.top10Pct === null) steps.push("Re-run with a dedicated Solana RPC to get the top-10 concentration check.");
    if (metrics.top10Pct !== null && metrics.top10Pct >= 50) steps.push("Label the largest accounts: pools, exchanges, lockers or team wallets?");
    if (metrics.volume24h !== null && metrics.volume24h < 50000) steps.push("Check pool depth and slippage for the position size you are considering.");
    if (metrics.change7d !== null && metrics.change7d < -30) steps.push("Read the project's recent announcements and onchain pool activity before averaging down.");
    if (!token) steps.push("Verify the mint against the project's official channels; CoinGecko has no market record for it yet.");
    if (!steps.length) steps.push("Verify the contract address, official links and token unlock schedule before acting.");
    steps.forEach(function (s) { next.appendChild(el("li", "", s)); });

    var sources = $("sources");
    clear(sources);
    report.sources.forEach(function (s) {
      var li = el("li");
      var a = el("a", "", s.label);
      a.href = s.url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      li.appendChild(a);
      li.appendChild(el("span", "", new Date(s.fetchedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })));
      sources.appendChild(li);
    });

    var traceBox = $("trace");
    clear(traceBox);
    (report.trace || []).forEach(function (step) {
      var row = el("div", "trace-row");
      var left = el("div", "trace-left");
      left.appendChild(el("span", "trace-dot " + (step.status || "ok"), ""));
      left.appendChild(el("b", "", step.step));
      row.appendChild(left);
      row.appendChild(el("span", "trace-detail", step.detail));
      row.appendChild(el("span", "trace-status " + (step.status || "ok"), step.status || "ok"));
      traceBox.appendChild(row);
    });
    $("tracePanel").hidden = !(report.trace && report.trace.length);

    $("memo").textContent = report.memo;
    $("downloadLink").href = "/api/memo?mint=" + encodeURIComponent(report.mint);

    var warnings = $("warnings");
    clear(warnings);
    warnings.hidden = !report.warnings || report.warnings.length === 0;
    if (report.warnings && report.warnings.length) {
      warnings.appendChild(el("strong", "", "Data warnings"));
      report.warnings.forEach(function (w) { warnings.appendChild(el("div", "", "• " + w)); });
    }

    results.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function run(mint) {
    var value = String(mint || input.value || "").trim();
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value)) {
      showError("That does not look like a Solana mint address. Paste a base58 address of 32–44 characters.");
      input.focus();
      return;
    }
    input.value = value;
    runBtn.disabled = true;
    runBtn.textContent = "Running…";
    errorBox.hidden = true;
    results.hidden = true;
    setProgress(true);
    try {
      var res = await fetch("/api/analyze?mint=" + encodeURIComponent(value));
      var data = await res.json().catch(function () { return {}; });
      if (!res.ok) throw new Error(data.error || "The agent returned HTTP " + res.status);
      render(data);
      history.replaceState(null, "", "?mint=" + encodeURIComponent(value));
    } catch (error) {
      showError(error.message || "Something went wrong while running the agent.");
    } finally {
      setProgress(false);
      runBtn.disabled = false;
      runBtn.textContent = "Run agent →";
      runBtn.innerHTML = 'Run agent <span aria-hidden="true">→</span>';
    }
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    run(input.value);
  });

  Array.prototype.forEach.call(document.querySelectorAll(".samples button"), function (button) {
    button.addEventListener("click", function () {
      input.value = button.getAttribute("data-mint");
      run(input.value);
    });
  });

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

  var params = new URLSearchParams(window.location.search);
  if (params.get("mint")) run(params.get("mint"));
}());

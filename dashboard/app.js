// Tokenless Atlas dashboard — renders entirely from window.ATLAS_DATA
// (generated data.js). No network, no libraries.
(function () {
  "use strict";
  var data = window.ATLAS_DATA || { meta: {}, categories: [], rows: [] };
  var meta = data.meta || {};
  // Rows arrive as compact arrays (see main.ts); decode, then write each
  // thesis, farm plan and risk list from the row's own figures.
  var rows = (data.rows || []).map(function (a) {
    var r = {
      rank: a[0], slug: a[1], name: a[2], category: (data.cats || [])[a[3]] || "Other",
      chains: (a[4] || []).map(function (i) { return (data.chainNames || [])[i] || ""; }), tvl_usd: a[5], change_7d_pct: a[6], age_days: a[7],
      watchlist: !!a[8], implied_value_usd: a[9], implied_multiple: a[10],
      confidence: a[11], farm_score: a[12],
      factors: {
        category_multiple: a[13][0], growth: a[13][1], maturity: a[13][2],
        breadth: a[13][3], quality: a[13][4], scale: a[13][5],
        live_peers: a[13][6], intermediation: a[13][7] == null ? 1 : a[13][7],
      },
    };
    r.thesis = thesis(r);
    r.farm_steps = farmPlan(r);
    r.risks = riskList(r);
    return r;
  });

  function band(tvl) {
    if (tvl >= 2e9) return "$25,000-$100,000";
    if (tvl >= 5e8) return "$10,000-$50,000";
    if (tvl >= 1e8) return "$5,000-$25,000";
    if (tvl >= 2e7) return "$1,000-$5,000";
    return "$250-$1,000";
  }
  // 12-week gas budget: mainnet actions cost dollars, L2/Solana cents.
  function gas(chains) {
    var cs = chains.map(function (c) { return c.toLowerCase(); });
    if (cs.length && cs.every(function (c) { return c === "ethereum"; })) return "$150-$400";
    return cs.indexOf("ethereum") >= 0 ? "$60-$200" : "$5-$30";
  }
  function thesis(r) {
    var age = r.age_days == null ? "an unreported age" :
      Math.round(r.age_days / 30) + " months tokenless";
    var growth = r.change_7d_pct == null ? "growth unreported in the snapshot" :
      "TVL " + (r.change_7d_pct >= 0 ? "+" : "") + r.change_7d_pct.toFixed(1) + "% in 7 days";
    var inter = r.factors.intermediation < 1 ?
      "; its TVL is intermediated third-party capital, cut to " +
        r.factors.intermediation.toFixed(2) + "x before pricing" : "";
    return r.name + " holds " + money(r.tvl_usd) + " across " + r.chains.length +
      " chain(s), " + age + "; " + r.factors.live_peers + " live-token peer" +
      (r.factors.live_peers === 1 ? "" : "s") + " in " +
      r.category + " anchor a " + r.factors.category_multiple.toFixed(2) +
      "x market-cap-to-TVL multiple; " + growth + inter + ".";
  }
  // Category playbooks: core action, cadence, edge. Each plan prices the
  // program in capital, gas and hours over a 12-week horizon.
  function playbook(category) {
    var c = category.toLowerCase();
    if (/curator|allocator|manager/.test(c)) return ["Deposit into its flagship vaults",
      "place capital in the largest vaults on two chains, hold through reward epochs; balance and duration are the signal",
      "check vault APY/allocation every two weeks; leaving resets duration"];
    if (/prediction/.test(c)) return ["Trade markets, provide liquidity",
      "trade liquid markets in modest size, rest limit orders both sides; stay open across one major resolution",
      "two or three 20-minute sessions a week; streaks beat one large bet"];
    if (/dex|exchange|amm/.test(c)) return ["Provide liquidity and trade",
      "seed two-sided liquidity in deep stable/blue-chip pairs; route a weekly swap so LP and trader activity register",
      "rebalance ranges weekly, claim fees monthly; concentrated ranges need active management"];
    if (/lend|borrow|money market/.test(c)) return ["Supply, borrow, loop once",
      "supply blue-chip collateral, borrow stablecoin under 50% LTV, re-supply it: both sides record activity",
      "check health factor twice a week; the borrow side carries points weight but liquidation risk caps the loop"];
    if (/deriv|perp|option|future/.test(c)) return ["Trade small, trade often, stay hedged",
      "modest perpetual positions, tight stops, delta-neutral leg where possible; rest maker orders",
      "several small sessions a week; volume tiers matter more than PnL"];
    if (/restak|staking|yield|farm|collateral/.test(c)) return ["Stake early and stay through epochs",
      "deposit in flagship vault/restaking pool, delegate to an active operator, leave untouched across epochs",
      "review operator monthly; churn resets loyalty clocks, duration multiplies"];
    if (/rwa|real world|treasur/.test(c)) return ["Hold the yield-bearing asset",
      "hold the tokenised treasury/credit product, complete any KYC tier, reinvest distributions through a yield cycle",
      "monthly check-ins only; RWA programs reward verified, sticky holders over mercenary deposits"];
    if (/cdp|stablecoin|mint|wrapper/.test(c)) return ["Mint and use the stablecoin",
      "open a collateralised position, mint the stablecoin, deploy it in a partner pool, do not sell it back",
      "keep the collateral ratio comfortably above liquidation through a full market swing"];
    if (/aggregat|router|intent/.test(c)) return ["Route everything through it",
      "default route for swaps/deposits across two chains, using limit/intent orders where offered",
      "weekly genuine flow beats one staged burst; consistency is the signal"];
    if (/insur|cover/.test(c)) return ["Buy cover and underwrite",
      "purchase a small cover policy on a position you hold and stake in the underwriting pool, so both sides of the market know your wallet",
      "renew cover before expiry; lapsed policies break streaks"];
    if (/nft|gaming|game|social/.test(c)) return ["Show up like a user, not a farmer",
      "complete the product's core loop weekly, hold its flagship asset or pass, and keep an unbroken activity streak across seasons",
      "short regular sessions; a 90-day streak outweighs one big spend"];
    if (/launchpad|ido/.test(c)) return ["Participate in every sale",
      "stake into the tier you can sustain, join each sale with a real allocation, and hold part of what you receive past listing day",
      "never miss a sale window; participation count compounds"];
    if (/bridge|cross/.test(c)) return ["Bridge real volume both ways",
      "move a meaningful amount across in both directions on different weeks, varying route and asset so the history reads as usage, not a loop",
      "one round trip every two to three weeks, timed with genuine portfolio moves"];
    return ["Use the core product weekly",
      "deposit in flagship pool/vault, use the main action weekly, hold through a full reward epoch",
      "steady weekly activity with size held, not churned; breadth of features touched beats depth in one pool"];
  }
  function farmPlan(r) {
    var play = playbook(r.category);
    var home = r.chains.slice(0, 3).join(", ") || "its home chain";
    var timing = r.change_7d_pct != null && r.change_7d_pct > 8 ?
      "TVL is up " + r.change_7d_pct.toFixed(0) + "% in 7 days, so enter this week before the crowd reprices the queue" :
      r.change_7d_pct != null && r.change_7d_pct < -10 ?
      "TVL is down " + Math.abs(r.change_7d_pct).toFixed(0) + "% in 7 days, so stage entries over three weeks and keep dry powder" :
      "7-day TVL is broadly stable, so size and duration matter more than entry timing";
    var steps = [
      "Week 0, about 30 minutes: open a fresh dedicated wallet, fund " + band(r.tvl_usd) +
        " of working capital on " + home + ", and budget " + gas(r.chains) +
        " of gas for roughly 30 transactions over 12 weeks.",
      play[0] + " on " + r.name + ": " + play[1] + ". Size inside the " + band(r.tvl_usd) +
        " band — visible against " + money(r.tvl_usd) + " TVL without dominating the pool — and hold at least 12 weeks.",
      "Timing: " + timing + ". Split the entry into two or three tranches a week apart rather than one print.",
      "Cadence, about 30 minutes a week: " + play[2] +
        ". Log every deposit, trade and claim with dates; review monthly against the rank-" + r.rank + " implied value.",
      "Breadth, one extra hour in week 2: touch a second surface of " + r.name +
        (r.chains.length > 1 ?
          " — it runs on " + r.chains.length + " chains, so split roughly " +
            Math.round(100 / r.chains.length) + "% of size per chain" :
          " — single-chain, so use two distinct pools") +
        ", so the wallet reads as a user, not a single-pool mercenary.",
      "Exit rule, pre-committed: unwind if TVL falls 40% from " + money(r.tvl_usd) +
        ", if a token launches with no community allocation, or after two reward epochs with no program. " +
        "Total cost if nothing launches: gas " + gas(r.chains) + " plus 12 weeks' opportunity cost on " + band(r.tvl_usd) + ".",
    ];
    if (r.watchlist) {
      steps.splice(1, 0, r.name + " is on the watchlist at rank " + r.rank +
        ": prioritise it over unranked peers and complete any official points, quest or testnet registration (about 10 minutes each) before adding size.");
    }
    return steps;
  }
  // Sensitivity band: thin peer evidence widens the range.
  // Scenario: 4% of supply to farmers pro-rata by TVL; giants dilute retail.
  function roi10k(r) { return r.implied_value_usd * 0.04 * 10000 / Math.max(r.tvl_usd, 1); }
  function bandRange(r) {
    var w = 0.18 + (1 - r.confidence) * 0.55;
    return money(r.implied_value_usd * (1 - w)) + "–" +
      money(r.implied_value_usd * (1 + w)) + " range (±" +
      Math.round(w * 100) + "%, widened when peer evidence is thin)";
  }
  function riskList(r) {
    var out = [];
    if (r.age_days != null && r.age_days > 1460) out.push("Tokenless for 4+ years: may never launch.");
    if (r.change_7d_pct != null && r.change_7d_pct < -10) out.push("TVL fell " + Math.abs(r.change_7d_pct).toFixed(1) + "% in 7 days: momentum is against it.");
    if (r.factors.live_peers < 3) out.push("Only " + r.factors.live_peers + " live peers anchor the multiple: wide error bars.");
    out.push("Implied value is a model estimate from a frozen snapshot, not a prediction.");
    return out.slice(0, 3);
  }

  function el(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
  function money(v) {
    if (v == null || !isFinite(v)) return "—";
    if (Math.abs(v) >= 1e9) return "$" + (v / 1e9).toFixed(2) + "B";
    if (Math.abs(v) >= 1e6) return "$" + (v / 1e6).toFixed(1) + "M";
    if (Math.abs(v) >= 1e3) return "$" + (v / 1e3).toFixed(0) + "K";
    return "$" + Math.round(v);
  }
  function pct(v) {
    if (v == null) return '<span class="tag">n/a</span>';
    var cls = v >= 0 ? "up" : "down";
    return '<span class="' + cls + '">' + (v >= 0 ? "+" : "") + v.toFixed(1) + "%</span>";
  }

  // ---------- hero stats + radar ----------
  var totalImplied = rows.reduce(function (a, r) { return a + r.implied_value_usd; }, 0);
  var stats = [
    [rows.length, "pre-token protocols ranked"],
    [meta.watchlist_rows || 0, "watchlist covered"],
    [meta.live_token_protocols || 0, "already trade — excluded, pricing peers only"],
    [money(totalImplied), "combined implied value"],
    [meta.peer_backtest ? meta.peer_backtest.rankCorrelation.toFixed(2) + " vs " +
        (meta.peer_backtest.tvlRankCorrelation || 0).toFixed(2) : "—",
      "backtest rank corr. vs TVL-only (" + (meta.peer_backtest ? meta.peer_backtest.peers : 0) + " live peers)"],
    [meta.snapshot_as_of || "—", "snapshot date"],
  ];
  el("hero-stats").innerHTML = stats.map(function (s) {
    return '<div class="stat"><b>' + esc(s[0]) + "</b><span>" + esc(s[1]) + "</span></div>";
  }).join("");

  var blips = rows.slice(0, 24).map(function (r, i) {
    var angle = (i / 24) * Math.PI * 2 - Math.PI / 2;
    var logV = Math.log10(Math.max(r.implied_value_usd, 1));
    var radius = 148 - Math.max(0, Math.min(1, (logV - 6) / 3.4)) * 118;
    var x = 160 + Math.cos(angle) * radius;
    var y = 160 + Math.sin(angle) * radius;
    var size = r.rank <= 3 ? 5.5 : 3.4;
    return '<circle class="blip' + (r.watchlist ? " watch" : "") + '" cx="' +
      x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + size + '"><title>' +
      esc(r.name) + " " + money(r.implied_value_usd) + "</title></circle>";
  }).join("");
  el("blips").innerHTML = blips;

  // ---------- podium ----------
  var medals = ["#1 · GOLD", "#2 · SILVER", "#3 · BRONZE"];
  el("podium").innerHTML = rows.slice(0, 3).map(function (r, i) {
    return '<article class="pod' + (i === 0 ? " first" : "") + '" data-slug="' + esc(r.slug) + '">' +
      '<div class="medal">' + medals[i] + (r.watchlist ? " · WATCHLIST" : "") + "</div>" +
      "<h3>" + esc(r.name) + "</h3>" +
      '<div class="cat">' + esc(r.category) + " · " + esc(r.chains.slice(0, 3).join(", ")) + "</div>" +
      '<div class="value">' + money(r.implied_value_usd) + "</div>" +
      '<div class="sub">implied launch value on ' + money(r.tvl_usd) + " TVL · " +
      r.implied_multiple.toFixed(2) + "x · farm score " + r.farm_score + "</div></article>";
  }).join("");

  // ---------- filter options ----------
  function fillSelect(id, values, allLabel) {
    var sel = el(id);
    sel.innerHTML = '<option value="">' + allLabel + "</option>" + values.map(function (v) {
      return '<option value="' + esc(v) + '">' + esc(v) + "</option>";
    }).join("");
  }
  var categories = [...new Set(rows.map(function (r) { return r.category; }))].sort();
  var chains = [...new Set(rows.flatMap(function (r) { return r.chains; }))].sort();
  fillSelect("category", categories, "All categories");
  fillSelect("chain", chains, "All chains");

  // ---------- board rendering ----------
  var maxImplied = rows.length ? rows[0].implied_value_usd : 1;
  function currentRows() {
    var q = el("q").value.trim().toLowerCase();
    var cat = el("category").value;
    var chain = el("chain").value;
    var minTvl = Number(el("mintvl").value || 0);
    var watchOnly = el("watchonly").checked;
    var sort = el("sort").value;
    var out = rows.filter(function (r) {
      if (q && (r.name + " " + r.slug).toLowerCase().indexOf(q) === -1) return false;
      if (cat && r.category !== cat) return false;
      if (chain && r.chains.indexOf(chain) === -1) return false;
      if (r.tvl_usd < minTvl) return false;
      if (watchOnly && !r.watchlist) return false;
      return true;
    });
    var key = {
      rank: function (r) { return r.rank; },
      tvl: function (r) { return -r.tvl_usd; },
      growth: function (r) { return -(r.change_7d_pct == null ? -999 : r.change_7d_pct); },
      farm: function (r) { return -r.farm_score; },
      confidence: function (r) { return -r.confidence; },
      density: function (r) { return -r.implied_multiple; },
      roi: function (r) { return -roi10k(r); },
      age: function (r) { return r.age_days == null ? 1e9 : r.age_days; },
    }[sort];
    return out.sort(function (a, b) { return key(a) - key(b) || a.rank - b.rank; });
  }

  function render() {
    var list = currentRows();
    el("board-count").textContent =
      "Showing " + list.length + " of " + rows.length + " ranked protocols · click a row for the detail view and farm plan";
    el("empty").hidden = list.length > 0;
    el("rows").innerHTML = list.map(function (r) {
      var width = Math.max(2, (Math.log10(Math.max(r.implied_value_usd, 1)) /
        Math.log10(Math.max(maxImplied, 10))) * 100);
      return '<tr data-slug="' + esc(r.slug) + '">' +
        '<td class="rank">' + r.rank + "</td>" +
        '<td class="proto"><b>' + esc(r.name) + "</b><span>" + esc(r.slug) + "</span>" +
          (r.watchlist ? ' <span class="tag watch">watchlist</span>' : "") +
          (r.change_7d_pct != null && r.change_7d_pct > 8 ?
            ' <span class="tag hot">surging +7d</span>' : "") + "</td>" +
        "<td>" + esc(r.category) + "</td>" +
        "<td>" + r.chains.slice(0, 3).map(function (c) {
            return '<span class="tag">' + esc(c) + "</span>";
          }).join("") + (r.chains.length > 3 ? '<span class="tag">+' + (r.chains.length - 3) + "</span>" : "") + "</td>" +
        '<td class="num">' + money(r.tvl_usd) + "</td>" +
        '<td class="num">' + pct(r.change_7d_pct) + "</td>" +
        '<td class="num value-cell">' + money(r.implied_value_usd) +
          '<div class="bar"><i style="width:' + width.toFixed(1) + '%"></i></div></td>' +
        '<td class="num">' + r.implied_multiple.toFixed(2) + "x</td>" +
        '<td class="num">' + r.farm_score + "</td>" +
        '<td class="num">' + Math.round(r.confidence * 100) + "%</td></tr>";
    }).join("");
  }

  // ---------- detail drawer ----------
  function openDetail(slug) {
    var r = rows.find(function (x) { return x.slug === slug; });
    if (!r) return;
    var f = r.factors;
    var factorRows = [
      ["Category multiple (" + f.live_peers + " live peers)", f.category_multiple.toFixed(3) + "x"],
      ["Growth (7d excess vs category, damped)", f.growth.toFixed(3) + "x"],
      ["Maturity (time running tokenless)", f.maturity.toFixed(3) + "x"],
      ["Chain breadth", f.breadth.toFixed(3) + "x"],
      ["Quality signals", f.quality.toFixed(3) + "x"],
      ["Scale (fitted size elasticity " + (meta.effective_elasticity || "") + ")", f.scale.toFixed(3) + "x"],
      ["Intermediation (fee capture vs gross TVL)", f.intermediation.toFixed(3) + "x"],
    ].map(function (x) {
      var v = parseFloat(x[1]);
      var w = Math.max(3, Math.min(100, 50 + Math.log10(Math.max(v, 0.001)) * 55));
      return "<tr><td>" + esc(x[0]) +
        '<div class="bar"><i style="width:' + w.toFixed(0) + '%"></i></div></td>' +
        '<td class="num">' + esc(x[1]) + "</td></tr>";
    }).join("");
    el("drawer-body").innerHTML =
      '<p class="eyebrow">RANK #' + r.rank + (r.watchlist ? " · WATCHLIST" : "") + "</p>" +
      "<h2>" + esc(r.name) + "</h2>" +
      '<p class="thesis">' + esc(r.category) + " · " + esc(r.chains.join(", ") || "single chain") + "</p>" +
      '<div class="value">' + money(r.implied_value_usd) + "</div>" +
      '<p class="thesis">implied launch value · ' + r.implied_multiple.toFixed(2) +
        "x its " + money(r.tvl_usd) + " TVL · " + bandRange(r) + "</p>" +
      '<p class="thesis">Farm scenario: if 4% of supply went to farmers pro-rata by TVL, a $10,000 position grosses about <b>' +
        money(roi10k(r)) + "</b> before gas and opportunity cost — compare the costed plan below.</p>" +
      '<div class="kv">' +
        "<div><b>" + money(r.tvl_usd) + "</b><span>TVL</span></div>" +
        "<div><b>" + (r.change_7d_pct == null ? "n/a" : (r.change_7d_pct >= 0 ? "+" : "") + r.change_7d_pct.toFixed(1) + "%") + "</b><span>7d TVL</span></div>" +
        "<div><b>" + (r.age_days == null ? "n/a" : r.age_days + "d") + "</b><span>age</span></div>" +
        "<div><b>" + r.farm_score + "/100</b><span>farm score</span></div>" +
        "<div><b>" + Math.round(r.confidence * 100) + "%</b><span>confidence</span></div>" +
        "<div><b>" + r.chains.length + "</b><span>chains</span></div>" +
      "</div>" +
      '<p class="thesis">' + esc(r.thesis) + "</p>" +
      "<h3>Value breakdown</h3>" +
      '<table class="factors">' + factorRows + "</table>" +
      "<h3>Farm plan</h3>" +
      '<ol class="steps">' + r.farm_steps.map(function (s) {
        return "<li>" + esc(s) + "</li>";
      }).join("") + "</ol>" +
      "<h3>Risks</h3>" +
      '<ul class="risks">' + r.risks.map(function (s) {
        return "<li>" + esc(s) + "</li>";
      }).join("") + "</ul>";
    el("drawer").hidden = false;
    el("backdrop").hidden = false;
    el("drawer").scrollTop = 0;
  }
  function closeDetail() {
    el("drawer").hidden = true;
    el("backdrop").hidden = true;
  }
  el("drawer-close").addEventListener("click", closeDetail);
  el("backdrop").addEventListener("click", closeDetail);
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") closeDetail();
    if (e.key === "/" && document.activeElement !== el("q")) {
      e.preventDefault();
      el("q").focus();
    }
  });
  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-slug]");
    if (t) openDetail(t.getAttribute("data-slug"));
  });

  // ---------- multiples chart ----------
  var cats = (data.categories || []).slice(0, 14);
  var maxMult = cats.length ? cats[0].multiple : 1;
  el("multiples").innerHTML = cats.map(function (c) {
    return '<div class="mult-row"><span class="name">' + esc(c.category) + "</span>" +
      '<span class="track"><span class="fill" style="display:block;width:' +
      Math.max(3, (c.multiple / maxMult) * 100).toFixed(1) + '%"></span></span>' +
      '<span class="val">' + c.multiple.toFixed(2) + "x · " + c.live_peers + " peers</span></div>";
  }).join("") +
    '<p class="fineprint">Global median multiple: ' +
    (meta.global_multiple ? meta.global_multiple.toFixed(3) + "x" : "n/a") +
    " at $100M reference size. Fitted size elasticity " +
    (meta.size_elasticity || "n/a") + " (applied " + (meta.effective_elasticity || "n/a") +
    " after shrinkage): bigger TVL, thinner multiple. Peer backtest on " +
    (meta.peer_backtest ? meta.peer_backtest.peers : 0) + " live tokens: rank correlation " +
    (meta.peer_backtest ? meta.peer_backtest.rankCorrelation.toFixed(2) : "n/a") +
    " vs " + (meta.peer_backtest ? (meta.peer_backtest.tvlRankCorrelation || 0).toFixed(2) : "n/a") +
    " for raw TVL alone — the model orders live peers better than size does, and every estimate still carries a wide band.</p>";

  el("fineprint").textContent =
    "Snapshot: " + (meta.protocols_in_snapshot || "?") + " protocols as of " +
    (meta.snapshot_as_of || "the sealed date") + " — " +
    (meta.live_token_protocols || 0) + " already trade and are never ranked; " +
    "they only price the board as live peers. " + (meta.disclaimer || "");

  // ---------- controls + deep links (also used for screenshots) ----------
  ["q", "category", "chain", "mintvl", "sort", "watchonly"].forEach(function (id) {
    el(id).addEventListener("input", render);
    el(id).addEventListener("change", render);
  });
  el("reset").addEventListener("click", function () {
    el("q").value = ""; el("category").value = ""; el("chain").value = "";
    el("mintvl").value = "0"; el("sort").value = "rank"; el("watchonly").checked = false;
    render();
  });

  var params = new URLSearchParams(location.search);
  if (params.get("category")) el("category").value = params.get("category");
  if (params.get("chain")) el("chain").value = params.get("chain");
  if (params.get("q")) el("q").value = params.get("q");
  if (params.get("watch") === "1") el("watchonly").checked = true;
  if (params.get("sort")) el("sort").value = params.get("sort");
  render();
  var detail = params.get("detail");
  if (detail) openDetail(detail === "top" && rows[0] ? rows[0].slug : detail);
})();

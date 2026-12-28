/* Screens. All arithmetic is in amc.js; everything typed is put on the page as text, never as HTML. */
(function () {
  "use strict";
  var KEY = "omsme-amc-pricing", A = window.Amc, panel = document.getElementById("panel"), msg = document.getElementById("store-msg");
  var st, tab = "costs", blocked = false;

  /* ---- storage: one quote, in this browser ---- */
  function load() {
    var raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { say("This browser does not allow saving. Nothing you enter will be kept."); }
    st = A.emptyState(); blocked = false;
    if (raw === null) return;
    try { st = A.cleanState(JSON.parse(raw)); }
    catch (e) {
      blocked = true; // keep the unreadable data; do not save over it
      st = A.emptyState();
      say("The quote saved in this browser could not be read, so nothing is being saved now. Open a quote file under Your costs, or press “Start a new quote” to replace it.");
    }
  }
  function say(t) { msg.textContent = t; }
  function save() {
    if (blocked) return false;
    try { localStorage.setItem(KEY, JSON.stringify(st)); if (/^Not saved/.test(msg.textContent)) say(""); return true; }
    catch (e) { say("Not saved: the browser refused to store the quote (a large logo can do this). Save a quote file now."); return false; }
  }
  window.addEventListener("storage", function (e) {
    if (e.key !== KEY && e.key !== null) return;
    load(); say("The quote was changed in another window, so this screen was reloaded."); render();
  });
  function newId() { return (Date.now().toString(36) + Math.random().toString(36).slice(2, 10)).replace(/[^a-z0-9]/g, ""); }

  /* ---- small DOM helpers ---- */
  function h(tag, props) {
    var el = document.createElement(tag);
    Object.keys(props || {}).forEach(function (k) {
      var v = props[k];
      if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), v);
      else if (k in el && k !== "list") el[k] = v;
      else if (v !== null && v !== false && v !== undefined) el.setAttribute(k, v);
    });
    for (var i = 2; i < arguments.length; i++) put(el, arguments[i]);
    return el;
  }
  function put(el, kid) {
    if (Array.isArray(kid)) kid.forEach(function (k) { put(el, k); });
    else if (kid !== null && kid !== undefined && kid !== false) el.append(kid);
  }
  function btn(text, cls, fn, o) { return h("button", Object.assign({ type: "button", className: "btn " + cls, onclick: fn }, o), text); }
  var uid = 0;
  /* A text box bound to obj[key]: every keystroke is saved and the live figures redrawn, the box itself is kept. */
  function text(obj, key, o) {
    o = o || {};
    return h(o.area ? "textarea" : "input", Object.assign({ autocomplete: "off", maxLength: o.max || 40, value: obj[key] || "",
      oninput: function (e) { obj[key] = e.target.value; save(); live(); } }, o.area ? { rows: 3 } : { type: "text", inputMode: o.mode || "decimal" },
      o.placeholder ? { placeholder: o.placeholder } : {}, o.id ? { id: o.id } : {}));
  }
  function field(label, hint, input) {
    input.id = input.id || "f" + (++uid);
    return h("div", { className: "field" }, h("label", { htmlFor: input.id }, label, hint ? h("span", { className: "hint" }, " " + hint) : null), input);
  }
  function card() { var s = h("section", { className: "card" }); put(s, [].slice.call(arguments)); return s; }
  function errorList(title, errs) { return h("div", { className: "errors", role: "alert" }, h("strong", {}, title), h("ul", {}, errs.map(function (e) { return h("li", {}, e); }))); }
  function verdict(cls, head, lines) { return h("div", { className: "verdict " + cls }, h("strong", {}, head), (lines || []).map(function (l) { return h("p", {}, l); })); }

  /* ---- words and numbers ---- */
  function sym() { return st.cur === "PHP" ? "₱" : "₹"; }
  function unit() { return st.cur === "PHP" ? "centavo" : "paisa"; }
  function group(s) { // "1234567.50" -> 12,34,567.50 (India) or 1,234,567.50
    var neg = s[0] === "-"; if (neg) s = s.slice(1);
    var p = s.split("."), i = p[0];
    i = st.cur === "INR" && i.length > 3 ? i.slice(0, -3).replace(/\B(?=(\d\d)+$)/g, ",") + "," + i.slice(-3) : i.replace(/\B(?=(\d{3})+$)/g, ",");
    return (neg ? "−" : "") + i + (p[1] ? "." + p[1] : "");
  }
  /* A fraction or BigInt of minor units, rounded half away from zero to the minor unit. */
  function money(x) {
    if (typeof x === "bigint") x = A.q(x);
    var s = group(A.fix(A.div(x, A.q(100)), 2));
    return s[0] === "−" ? "−" + sym() + s.slice(1) : sym() + s;
  }
  function moneyDown(x) { return money(A.q(A.floor(x))); }
  function pct(x) { return x === null || x === undefined ? "–" : A.fix(x, 1).replace("-", "−") + "%"; }
  function hours(x) { return A.fix(x, 2).replace(/\.?0+$/, ""); }

  /* ---- 1 your costs ---- */
  function costs() {
    var c = st.c, rate = h("p", { className: "fine", id: "rate-line", "aria-live": "polite" });
    var cur = h("div", { className: "field" }, h("span", { className: "fine" }, "Currency (changes the sign only; nothing is converted)"),
      h("div", { className: "seg", role: "group", "aria-label": "Currency" }, [["INR", "₹ INR"], ["PHP", "₱ PHP"]].map(function (x) {
        return h("button", { type: "button", "aria-pressed": String(st.cur === x[0]), onclick: function () { st.cur = x[0]; save(); render(); } }, x[1]);
      })));
    return [card(h("h2", {}, "Your costs for this contract"), cur,
      h("h3", {}, "Technicians"),
      h("div", { className: "row2" },
        field("Monthly cost of one technician, " + sym(), "pay + contributions + allowances", text(c, "techMonthly", { placeholder: "per month" })),
        field("Productive hours a month", "hours at sites or travelling", text(c, "techHours", { placeholder: "hours" }))),
      rate,
      h("div", { className: "row2" },
        field("Technicians per visit", "the crew sent each time", text(c, "crew", { mode: "numeric", placeholder: "people" })),
        field("Overhead, %", "admin, supervision, tools, phones", text(c, "overhead", { placeholder: "%" }))),
      h("h3", {}, "Visits and travel"),
      h("div", { className: "row2" },
        field("Scheduled visits a year", "site trips for preventive service", text(c, "trips", { mode: "numeric", placeholder: "visits" })),
        field("Travel cost per trip, " + sym(), "fare or fuel and tolls, whole crew", text(c, "travelCost", { placeholder: "per trip" }))),
      h("div", { className: "row2" },
        field("Travel time per trip, hours", "there and back", text(c, "travelHours", { placeholder: "hours" }))),
      h("p", { className: "fine" }, "Each breakdown call is counted as a trip of its own, with the same travel cost and time.")),
      quoteFile()];
  }
  function rateLine() {
    var el = document.getElementById("rate-line"); if (!el) return;
    var e = [], m = A.read(st.c.techMonthly, "m", "money", e), hr = A.read(st.c.techHours, "h", "hours", e, { positive: true }), crew = A.read(st.c.crew, "c", "int", [], { positive: true });
    if (e.length) { el.textContent = "Cost per technician-hour appears here once both boxes are filled in."; return; }
    var r = A.div(m, hr);
    el.textContent = "One technician costs " + money(r) + " an hour" + (crew ? "; a crew of " + A.fix(crew, 0) + " costs " + money(A.mul(r, crew)) + " an hour." : ".");
  }
  function quoteFile() {
    var err = h("div", { className: "errors", role: "alert" });
    var s = card(h("h2", {}, "This quote"),
      h("p", { className: "fine" }, "One quote is kept in this browser and saved as you type. Save it as a file to keep it for this customer, before you start the next one. The file holds your costs and prices, so share it with care."),
      h("div", { className: "btnrow" },
        btn("Save quote file", "ghost", function () {
          var a = h("a", { href: URL.createObjectURL(new Blob([JSON.stringify(st, null, 1)], { type: "application/json" })), download: "amc-quote-" + A.isoDate(new Date()) + ".json" });
          document.body.append(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
        }),
        h("label", { className: "btn ghost filebtn" }, "Open quote file", h("input", { type: "file", accept: ".json,application/json", onchange: function (e) {
          var f = e.target.files[0]; if (!f) return;
          f.text().then(function (t) {
            if (!t.trim()) throw new Error("The file is empty.");
            var next = A.cleanState(JSON.parse(t));
            if (!confirm("Replace the quote in this browser with the one in the file (" + next.assets.length + " assets" + (next.p.customer ? ", for " + next.p.customer : "") + ")?")) return;
            st = next; blocked = false; say(""); save(); render();
          }).catch(function (x) { err.textContent = "Not opened. " + (x instanceof SyntaxError ? "The file is damaged or cut off, or it is not a quote file from this tool." : x.message); })
            .then(function () { e.target.value = ""; });
        } })),
        btn("Start a new quote", "ghost danger", function () {
          if (!confirm(blocked ? "Replace the unreadable saved quote with a new, empty one?" : "Clear this quote and start a new one? Save a quote file first if you want to keep it.")) return;
          st = A.emptyState(); blocked = false; say(""); save(); render();
        })), err);
    s.classList.add("noprint");
    return s;
  }

  /* ---- 2 assets ---- */
  function assets() {
    var list = st.assets.map(function (a, i) {
      return h("section", { className: "card asset" },
        h("div", { className: "asset-head" }, h("h2", {}, "Asset " + (i + 1)),
          btn("Remove", "ghost small danger", function () {
            if (!confirm("Remove " + (a.name.trim() || "asset " + (i + 1)) + " from this quote?")) return;
            st.assets.splice(i, 1); save(); render();
          }, { "aria-label": "Remove asset " + (i + 1) })),
        h("div", { className: "row2" },
          field("Asset", "type and size", text(a, "name", { mode: "text", max: 80, placeholder: "e.g. split AC 1.5 TR" })),
          field("Units", "how many of this asset", text(a, "qty", { mode: "numeric", placeholder: "units" }))),
        h("h3", {}, "Preventive service"),
        h("div", { className: "row3" },
          field("Services a year", "per unit", text(a, "pm", { mode: "numeric", placeholder: "per year" })),
          field("Hours on site", "per unit, per service", text(a, "pmHours", { placeholder: "hours" })),
          field("Consumables, " + sym(), "per unit, per service", text(a, "cons", { placeholder: "per service" }))),
        h("h3", {}, "Breakdowns and parts"),
        h("div", { className: "row3" },
          field("Breakdown calls a year", "per unit, expected; 0.5 = one every two years", text(a, "calls", { placeholder: "per year" })),
          field("Hours on site", "per call", text(a, "callHours", { placeholder: "hours" })),
          field("Parts reserve, " + sym(), "per unit a year; comprehensive only", text(a, "parts", { placeholder: "per year" }))));
    });
    return [list.length ? null : card(h("h2", {}, "Assets"), h("p", {}, "No assets yet. Add each kind of equipment the contract covers, with how many units there are.")),
      list, h("div", { className: "btnrow noprint" }, btn("Add an asset", "primary", function () { st.assets.push(A.blankAsset(newId())); save(); render(); var f = panel.querySelectorAll(".asset input"); if (f.length) f[f.length - 8].focus(); })),
      h("div", { id: "asset-status", "aria-live": "polite" })];
  }
  function assetStatus() {
    var el = document.getElementById("asset-status"); if (!el) return;
    var m = A.model(st);
    if (m.errors.length) el.replaceChildren(errorList("Still to fix before the price can be worked out:", m.errors));
    else el.replaceChildren(card(h("p", { className: "fine" }, m.compErrors.length ? "The non-comprehensive cost is ready. " + m.compErrors.join(" ") : "Both costs are ready. See Price & margin.")));
  }

  /* ---- 3 price and margin ---- */
  function price() {
    return [card(h("h2", {}, "Your prices for one year, before tax"),
      h("div", { className: "row2" },
        field("Non-comprehensive, " + sym(), "parts charged to the customer", text(st.price, "non", { placeholder: "annual price", id: "p-non" })),
        field("Comprehensive, " + sym(), "parts included", text(st.price, "comp", { placeholder: "annual price", id: "p-comp" }))),
      h("p", { className: "fine" }, "Leave a price blank to see only its break-even.")),
      h("div", { id: "price-result", "aria-live": "polite" })];
  }
  function priceResult() {
    var el = document.getElementById("price-result"); if (!el) return;
    var m = A.model(st);
    if (m.errors.length) { el.replaceChildren(errorList("Not calculated. Fix this first:", m.errors)); return; }
    var n = m.non, c = m.comp, L = m.lines, k = m.counts, none = "–";
    function row(label, a, b, cls) {
      return h("tr", { className: cls || "" }, h("th", { scope: "row" }, label), h("td", { className: "num", "data-label": "Non-comprehensive" }, a), h("td", { className: "num", "data-label": "Comprehensive" }, b));
    }
    function both(label, x, cls) { return row(label, money(x), c ? money(x) : none, cls); }
    function per(v, f) { return v && v.price !== null ? f(v) : none; }
    var profitText = function (v) { var r = A.round(v.profit); return r === 0n && v.status === "loss" ? "loss under " + sym() + "0.01" : money(v.profit); };
    var rows = [
      both("Preventive labour (" + hours(k.pmHours) + " h on site)", L.pmLabour),
      both("Visit travel (" + A.fix(k.trips, 0) + " trips)", L.pmFare),
      both("Crew time on the road, visits", L.pmTravelTime),
      both("Breakdown labour (" + hours(k.calls) + " calls, " + hours(k.callHours) + " h)", L.callLabour),
      both("Breakdown travel", L.callFare),
      both("Crew time on the road, breakdowns", L.callTravelTime),
      both("Consumables", L.cons),
      row("Parts reserve", "paid by customer", c ? money(c.parts) : none),
      row("Direct cost", money(n.direct), c ? money(c.direct) : none, "sub"),
      row("Overhead (" + A.fix(m.overheadPct, 2).replace(/\.?0+$/, "") + "%)", money(n.overhead), c ? money(c.overhead) : none),
      row("Break-even price, before tax", money(n.breakEven), c ? money(c.breakEven) : none, "total"),
      row("Your price, before tax", per(n, function (v) { return money(v.price); }), per(c, function (v) { return money(v.price); })),
      row("Profit or loss", per(n, profitText), per(c, profitText), "pl"),
      row("Margin on price", per(n, function (v) { return pct(v.marginPct); }), per(c, function (v) { return pct(v.marginPct); })),
      row("Markup on cost", per(n, function (v) { return pct(v.markupPct); }), per(c, function (v) { return pct(v.markupPct); }))
    ];
    var table = h("div", { className: "tw", tabIndex: 0, role: "region", "aria-label": "Cost and margin, both kinds of contract" },
      h("table", { className: "breakdown cmp" }, h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "One contract year"), h("th", { scope: "col", className: "num" }, "Non-comprehensive"), h("th", { scope: "col", className: "num" }, "Comprehensive"))), h("tbody", {}, rows)));
    var out = [];
    [["non", "Non-comprehensive", n], ["comp", "Comprehensive", c]].forEach(function (x) {
      var v = x[2];
      if (!v) { out.push(errorList("Comprehensive: not calculated. Fix this first:", m.compErrors)); return; }
      if (v.priceError) { out.push(errorList(x[1] + " price not read:", [v.priceError])); return; }
      if (v.price === null) { out.push(verdict("", x[1] + ": break-even " + money(v.breakEven) + " a year", ["Enter a price to see the margin."])); return; }
      var lines = [];
      if (v.status === "loss") lines.push("At " + money(v.price) + " the contract costs you more than it brings in" + (A.round(v.profit) === 0n ? ", by less than " + sym() + "0.01" : ", by " + money(A.sub(A.q(0), v.profit)) + " a year") + ". Break-even is " + money(v.breakEven) + ".");
      else lines.push("Margin on price " + pct(v.marginPct) + " · markup on cost " + pct(v.markupPct) + ". Break-even is " + money(v.breakEven) + ".");
      if (x[0] === "comp" && v.headroom) {
        if (A.cmp(v.headroom, A.q(0)) <= 0) lines.push("This price does not cover the other costs even if no parts are used at all.");
        else lines.push("This price can carry up to " + moneyDown(v.headroom) + " of parts in the year before it loses money" +
          (v.headroomRatio ? ": " + A.fix(A.q(A.floor(A.mul(v.headroomRatio, A.q(100))), 100), 2) + " times your reserve of " + money(v.parts) + "." : ". Your parts reserve is 0."));
      }
      out.push(verdict(v.status === "profit" ? "good" : v.status === "loss" ? "bad" : "warnv",
        x[1] + ": " + (v.status === "profit" ? "profit " + money(v.profit) : v.status === "loss" ? (A.round(v.profit) === 0n ? "loss under " + sym() + "0.01" : "loss of " + money(A.sub(A.q(0), v.profit))) : "exactly break-even, no profit") + " a year", lines));
    });
    if (c && n.price !== null && c.price !== null) {
      var prem = c.price - n.price, partsCost = A.sub(c.cost, n.cost), left = A.sub(A.q(prem), partsCost);
      out.push(verdict(A.cmp(left, A.q(0)) < 0 ? "bad" : "", "Comprehensive against non-comprehensive", [
        "The comprehensive price is " + money(prem) + " more. The expected parts with their overhead cost " + money(partsCost) + ".",
        A.cmp(left, A.q(0)) < 0 ? "So the comprehensive contract earns " + money(A.sub(A.q(0), left)) + " less than the non-comprehensive one, even in an average year."
          : "So the difference carries " + money(left) + " for a year that is worse than your estimate."]));
    }
    el.replaceChildren(); put(el, [card(h("h2", {}, "What the contract costs you"),
      h("p", { className: "fine" }, "One technician-hour costs " + money(m.rate) + "; the crew costs " + money(m.crewRate) + " an hour. " + hours(k.units) + " units in all. Amounts are rounded to the " + unit() + "; the totals come from the exact figures."),
      table), out]);
  }

  /* ---- 4 proposal ---- */
  var NAMES = { non: "Non-comprehensive", comp: "Comprehensive" };
  function proposal() {
    var p = st.p, logoErr = h("div", { className: "errors", role: "alert" });
    var date = h("input", { type: "date", value: p.date, oninput: function (e) { p.date = e.target.value; save(); live(); } });
    var offer = h("select", { onchange: function (e) { p.offer = e.target.value; save(); live(); } },
      [["both", "Both, side by side"], ["non", "Non-comprehensive only"], ["comp", "Comprehensive only"]].map(function (o) { return h("option", { value: o[0], selected: o[0] === p.offer }, o[1]); }));
    var logo = h("label", { className: "btn ghost filebtn" }, p.logo ? "Change logo" : "Add your logo", h("input", { type: "file", accept: "image/png,image/jpeg,image/webp", onchange: function (e) {
      var f = e.target.files[0]; if (!f) return;
      if (!/^image\/(png|jpeg|webp)$/.test(f.type)) { logoErr.textContent = "Use a PNG, JPEG or WebP image."; return; }
      if (f.size > 200 * 1024) { logoErr.textContent = "The logo is " + Math.ceil(f.size / 1024) + " KB. Use one under 200 KB so the quote can still be saved in this browser."; return; }
      var r = new FileReader();
      r.onload = function () { p.logo = String(r.result); if (save()) render(); else p.logo = ""; };
      r.onerror = function () { logoErr.textContent = "The image could not be read."; };
      r.readAsDataURL(f);
    } }));
    var form = card(h("h2", {}, "Proposal details"),
      h("h3", {}, "Your business"),
      h("div", { className: "row2" }, field("Business name", "", text(p, "biz", { mode: "text", max: 100 })),
        field("Registration or tax number", "only if you print one", text(p, "bizId", { mode: "text", max: 100 }))),
      field("Address and contact", "printed under your name", text(p, "bizLines", { area: true, max: 400 })),
      h("div", { className: "btnrow end" }, logo, p.logo ? btn("Remove logo", "ghost small", function () { p.logo = ""; save(); render(); }) : null), logoErr,
      h("h3", {}, "Customer"),
      h("div", { className: "row2" }, field("Customer name", "", text(p, "customer", { mode: "text", max: 100 })),
        field("Your reference", "optional", text(p, "ref", { mode: "text", max: 60 }))),
      field("Site address", "where the assets are", text(p, "site", { area: true, max: 400 })),
      h("div", { className: "row2" }, field("Proposal date", "blank = today", date),
        field("Offer valid for, days", "", text(p, "validDays", { mode: "numeric" }))),
      h("h3", {}, "Scope and service levels"),
      h("div", { className: "row2" }, field("Offer", "", offer),
        field("Breakdown calls covered", "e.g. unlimited, or up to a number a year", text(p, "callsCover", { mode: "text", max: 100 }))),
      h("p", { className: "fine", id: "calls-note" }),
      h("div", { className: "row2" }, field("Breakdown response time", "what you promise, e.g. within so many hours", text(p, "response", { mode: "text", max: 100 })),
        field("Service hours", "days and hours you attend", text(p, "window", { mode: "text", max: 100 }))),
      field("Exclusions", "what the contract does not cover", text(p, "exclusions", { area: true, max: 1200 })),
      field("Payment terms", "", text(p, "payment", { area: true, max: 600 })),
      h("h3", {}, "Tax line (optional)"),
      h("p", { className: "fine" }, "This tool knows no tax rate. Enter your own only after checking the current rate and that it applies to you; leave it blank to print prices before tax."),
      h("div", { className: "row2" }, field("Tax name", "as on your invoices", text(p, "taxLabel", { mode: "text", max: 30 })),
        field("Tax rate, %", "check current rules", text(p, "taxRate"))),
      h("div", { id: "ack-box" }),
      h("div", { id: "blockers", "aria-live": "polite" }),
      h("div", { className: "btnrow" }, btn("Print / save as PDF", "primary", function () { live(); window.print(); }, { id: "print-btn" })));
    form.classList.add("noprint");
    return [form, h("section", { className: "card doc", id: "doc", "aria-label": "Proposal preview" })];
  }
  function proposalLive() {
    var docEl = document.getElementById("doc"); if (!docEl) return;
    var p = st.p, m = A.model(st), chk = A.proposalBlockers(st, m), today = A.isoDate(new Date());
    var date = A.blank(p.date) ? today : p.date, until = chk.validDays ? A.addDays(date, Number(chk.validDays.n)) : null;
    var offered = chk.offered.filter(function (k) { return m[k]; });
    // below-cost tick, shown only when an offered price is below its break-even
    var below = m.errors.length ? [] : chk.offered.filter(function (k) { return m[k] && m[k].status === "loss" && m[k].price > 0n; });
    document.getElementById("calls-note").textContent = m.errors.length ? "" : "Your cost counts " + hours(m.counts.calls) + " breakdown calls a year (your expected figure). Whatever you promise here, a year with more calls costs you more.";
    var ack = document.getElementById("ack-box");
    ack.replaceChildren(below.length ? h("label", { className: "check" }, h("input", { type: "checkbox", checked: p.ackBelow === A.ackKey(st), onchange: function (e) { p.ackBelow = e.target.checked ? A.ackKey(st) : ""; save(); live(); } }),
      " I am quoting the " + below.map(function (k) { return NAMES[k].toLowerCase(); }).join(" and ") + " price below cost on purpose. (Changing a price, or a cost that moves the break-even, clears this tick.)") : "");
    document.getElementById("blockers").replaceChildren(chk.blockers.length ? errorList("Not ready to print:", chk.blockers) : verdict("good", "Ready to print", ["Check the preview below, then print or save it as a PDF."]));
    document.getElementById("print-btn").disabled = chk.blockers.length > 0;

    var kids = [];
    if (chk.blockers.length) kids.push(h("p", { className: "draft" }, "DRAFT — not ready to send"));
    kids.push(h("header", { className: "doc-head" }, p.logo ? h("img", { src: p.logo, alt: (p.biz || "Business") + " logo", className: "logo" }) : null,
      h("div", {}, h("p", { className: "doc-biz" }, p.biz || "Your business name"), p.bizLines ? h("p", { className: "pre" }, p.bizLines) : null, p.bizId ? h("p", {}, p.bizId) : null)));
    kids.push(h("h2", {}, "Annual maintenance contract proposal"));
    kids.push(h("dl", { className: "meta-dl" },
      p.ref ? [h("dt", {}, "Reference"), h("dd", {}, p.ref)] : null,
      h("dt", {}, "Date"), h("dd", {}, long(date)),
      h("dt", {}, "Valid until"), h("dd", {}, until ? long(until) : "–"),
      h("dt", {}, "To"), h("dd", {}, p.customer || "–", p.site ? h("span", { className: "pre block" }, p.site) : null)));
    if (!m.errors.length) {
      kids.push(h("h3", {}, "Equipment covered"), docTable(["Asset", "#Units", "#Preventive services a year, per unit"], m.rows.map(function (r) {
        return [r.name, A.fix(r.qty, 0), A.fix(r.pm, 0)];
      })), h("p", {}, A.fix(m.counts.trips, 0) + " scheduled visits a year, by a crew of " + A.fix(A.read(st.c.crew, "", "int", []), 0) + "."));
      var cols = offered.map(function (k) { return NAMES[k]; });
      if (offered.length) {
        kids.push(h("h3", {}, "What is included"), docTable(["Item"].concat(cols), [
          ["Preventive service at each scheduled visit"].concat(offered.map(function () { return "Included"; })),
          ["Consumables used in servicing"].concat(offered.map(function () { return "Included"; })),
          ["Breakdown calls: " + (p.callsCover || "–")].concat(offered.map(function () { return "Labour included"; })),
          ["Spare parts"].concat(offered.map(function (k) { return k === "comp" ? "Included" : "Charged separately"; }))
        ]));
        var t = offered.map(function (k) { return m[k].price !== null && !m[k].priceError ? A.tax(m[k].price, p.taxRate) : null; });
        var taxed = t.some(function (x) { return x && x.rate; });
        var label = (p.taxLabel || "Tax").trim();
        kids.push(h("h3", {}, "Price for one year"), docTable(["Option", "#Price before tax"].concat(taxed ? ["#" + label + " " + A.fix(t.find(function (x) { return x && x.rate; }).rate, 2).replace(/\.?0+$/, "") + "%", "#Total"] : []),
          offered.map(function (k, i) {
            var v = m[k], has = v.price !== null && !v.priceError, x = t[i];
            return [NAMES[k], has ? money(v.price) : "–"].concat(taxed ? [x && x.rate ? money(x.tax) : "–", x && x.rate ? money(x.total) : "–"] : []);
          })), h("p", { className: "fine-doc" }, taxed ? label + " worked out at the rate shown and rounded to the " + unit() + "." : "Prices are before tax; tax is not included in these figures."));
      }
    } else kids.push(h("p", {}, "The scope and prices appear here once the cost model has no errors."));
    kids.push(h("h3", {}, "Service levels"), h("dl", { className: "meta-dl" },
      h("dt", {}, "Breakdown response"), h("dd", {}, p.response || "–"),
      h("dt", {}, "Service hours"), h("dd", {}, p.window || "–")));
    if (p.exclusions) kids.push(h("h3", {}, "Exclusions"), h("p", { className: "pre" }, p.exclusions));
    if (p.payment) kids.push(h("h3", {}, "Payment terms"), h("p", { className: "pre" }, p.payment));
    kids.push(h("div", { className: "sign" }, h("div", {}, h("p", {}, "For " + (p.biz || "–")), h("p", { className: "line" }, "Signature and date")),
      h("div", {}, h("p", {}, "Accepted for " + (p.customer || "–")), h("p", { className: "line" }, "Signature and date"))));
    docEl.replaceChildren.apply(docEl, kids);
  }
  function long(iso) { var p = iso.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }); }
  function docTable(head, rows) {
    return h("div", { className: "tw", tabIndex: 0, role: "region", "aria-label": head[0] + " table" }, h("table", { className: "breakdown doc-t" },
      h("thead", {}, h("tr", {}, head.map(function (t) { return h("th", { scope: "col", className: t[0] === "#" ? "num" : "" }, t.replace(/^#/, "")); }))),
      h("tbody", {}, rows.map(function (r) { return h("tr", {}, r.map(function (x, i) { return h("td", { className: head[i][0] === "#" ? "num" : "", "data-label": head[i].replace(/^#/, "") }, x); })); }))));
  }

  /* ---- tabs ---- */
  var screens = { costs: costs, assets: assets, price: price, proposal: proposal };
  function live() { rateLine(); assetStatus(); priceResult(); proposalLive(); }
  function render() {
    document.querySelectorAll("[data-tab]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.tab === tab)); });
    document.getElementById("help").hidden = tab !== "help";
    panel.replaceChildren(); if (screens[tab]) put(panel, screens[tab]());
    live();
  }
  document.querySelectorAll("[data-tab]").forEach(function (b) { b.addEventListener("click", function () { tab = b.dataset.tab; render(); }); });
  // "Today" is taken when the proposal is looked at or printed, never kept from when the page was opened.
  window.addEventListener("focus", live);
  window.addEventListener("beforeprint", live);
  load(); render();
})();

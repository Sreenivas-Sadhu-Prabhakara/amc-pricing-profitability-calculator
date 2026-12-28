/* AMC cost model. Pure functions, no DOM. Exact fractions (BigInt) throughout.
   Every amount is in minor units (paise or centavos); hours are clock hours; one contract year. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Amc = factory();
})(this, function () {
  "use strict";

  /* ---- exact fractions ---- */
  function gcd(a, b) { if (a < 0n) a = -a; while (b) { var t = a % b; a = b; b = t; } return a; }
  function q(n, d) {
    n = BigInt(n); d = d === undefined ? 1n : BigInt(d);
    if (d < 0n) { n = -n; d = -d; }
    var g = gcd(n, d) || 1n;
    return { n: n / g, d: d / g };
  }
  var ZERO = q(0), ONE = q(1), HUNDRED = q(100);
  function add(a, b) { return q(a.n * b.d + b.n * a.d, a.d * b.d); }
  function sub(a, b) { return q(a.n * b.d - b.n * a.d, a.d * b.d); }
  function mul(a, b) { return q(a.n * b.n, a.d * b.d); }
  function div(a, b) { return q(a.n * b.d, a.d * b.n); }
  function sum(list) { return list.reduce(add, ZERO); }
  function cmp(a, b) { var x = a.n * b.d - b.n * a.d; return x < 0n ? -1 : x > 0n ? 1 : 0; }
  function floor(a) { var f = a.n / a.d; return a.n < 0n && f * a.d !== a.n ? f - 1n : f; }
  function ceil(a) { return -floor(q(-a.n, a.d)); }
  /* Half away from zero: 0.125 -> 0.13, -0.125 -> -0.13. */
  function round(a) { var m = a.n < 0n ? -a.n : a.n, r = (2n * m + a.d) / (2n * a.d); return a.n < 0n ? -r : r; }
  function fix(a, places) {
    var s = round(mul(a, q(10n ** BigInt(places)))), neg = s < 0n, t = (neg ? -s : s).toString().padStart(places + 1, "0");
    return (neg ? "-" : "") + (places ? t.slice(0, -places) + "." + t.slice(-places) : t);
  }

  /* ---- reading what was typed ----
     A comma is accepted only as a well-formed thousands separator: Indian (1,00,000) or international (100,000).
     Anything else ("1,5", "1,00,00", "80,50") is refused with the text that was typed, never guessed at. */
  var INDIAN = /^[1-9]\d?(,\d\d)*,\d{3}$/, INTL = /^[1-9]\d{0,2}(,\d{3})+$/; // a group never starts with 0: "0,750" is a decimal comma
  function blank(s) { return String(s === undefined || s === null ? "" : s).trim() === ""; }
  function parse(s, places) {
    s = String(s === undefined || s === null ? "" : s).trim();
    var m = /^([\d,]*)(?:\.(\d*))?$/.exec(s);
    if (!m || (m[1] === "" && !m[2])) return { err: "not a number" };
    var whole = m[1], frac = m[2] || "";
    if (whole.indexOf(",") >= 0) {
      if (!INDIAN.test(whole) && !INTL.test(whole)) return { err: "a comma may only separate thousands, as in 1,000 or 1,00,000; use a dot for decimals" };
      whole = whole.replace(/,/g, "");
    }
    if (whole.length > 12) return { err: "too large" };
    if (frac.length > places) return { err: places ? "at most " + places + " decimal places" : "a whole number is needed" };
    return { v: q(BigInt((whole || "0") + frac), 10n ** BigInt(frac.length)) };
  }
  var KINDS = { money: 2, hours: 2, pct: 2, int: 0, rate: 2 };
  /* Read one field. Blank is an error unless optional: a blank is never taken as 0. */
  function read(s, label, kind, errs, o) {
    o = o || {};
    if (blank(s)) { if (!o.optional) errs.push(label + " is blank." + (o.positive ? "" : " Type 0 if there is none.")); return null; }
    var r = parse(s, KINDS[kind]);
    if (r.err) { errs.push(label + ": “" + String(s).trim() + "” — " + r.err + "."); return null; }
    var v = r.v;
    if (kind === "money") v = mul(v, HUNDRED); // to minor units
    if (o.positive && v.n === 0n) { errs.push(label + " must be more than 0."); return null; }
    if (o.max !== undefined && cmp(v, q(o.max)) > 0) { errs.push(label + " cannot be more than " + o.max + "."); return null; }
    return v;
  }

  function emptyState() {
    return {
      v: 1, cur: "INR",
      c: { techMonthly: "", techHours: "", crew: "", trips: "", travelCost: "", travelHours: "", overhead: "" },
      assets: [],
      price: { non: "", comp: "" },
      p: { biz: "", bizLines: "", bizId: "", logo: "", customer: "", site: "", ref: "", date: "", validDays: "",
        response: "", window: "", callsCover: "", exclusions: "", payment: "", taxLabel: "", taxRate: "", offer: "both", ackBelow: "" }
    };
  }
  function blankAsset(id) { return { id: id, name: "", qty: "", pm: "", pmHours: "", cons: "", calls: "", callHours: "", parts: "" }; }
  /* Accept a stored or restored object only if it has the shape this version writes. */
  function cleanState(o) {
    if (!o || typeof o !== "object" || o.v !== 1 || !Array.isArray(o.assets) || !o.c || !o.p || !o.price) throw new Error("This is not a saved AMC quote from this tool.");
    var e = emptyState(), str = function (x) { return typeof x === "string" ? x : ""; };
    e.cur = o.cur === "PHP" ? "PHP" : "INR";
    Object.keys(e.c).forEach(function (k) { e.c[k] = str(o.c[k]); });
    e.price.non = str(o.price.non); e.price.comp = str(o.price.comp);
    Object.keys(e.p).forEach(function (k) { if (k !== "offer") e.p[k] = str(o.p[k]); });
    e.p.offer = ["both", "non", "comp"].indexOf(o.p.offer) >= 0 ? o.p.offer : "both";
    e.assets = o.assets.map(function (a, i) {
      var b = blankAsset(str(a && a.id) || "a" + i);
      Object.keys(b).forEach(function (k) { if (k !== "id") b[k] = str(a && a[k]); });
      return b;
    });
    return e;
  }

  /* ---- the cost model ----
     Returns { errors, compErrors, rate, counts, lines, non, comp }. errors stop both variants;
     compErrors (a blank parts reserve) stop only the comprehensive one. */
  function model(st) {
    var errs = [], compErrs = [], c = st.c;
    var monthly = read(c.techMonthly, "Monthly cost of one technician", "money", errs);
    var hrs = read(c.techHours, "Productive hours per technician per month", "hours", errs, { positive: true, max: 744 });
    var crew = read(c.crew, "Technicians per visit", "int", errs, { positive: true, max: 50 });
    var trips = read(c.trips, "Scheduled visits a year", "int", errs, { max: 366 });
    var fare = read(c.travelCost, "Travel cost per trip", "money", errs);
    var tHrs = read(c.travelHours, "Travel time per trip", "hours", errs, { max: 24 });
    var oh = read(c.overhead, "Overhead", "pct", errs, { max: 500 });
    if (!st.assets.length) errs.push("Add at least one asset on the Assets tab.");
    var rows = st.assets.map(function (a, i) {
      var who = "Asset " + (i + 1) + (blank(a.name) ? "" : " (" + a.name.trim() + ")");
      if (blank(a.name)) errs.push(who + ": the name is blank.");
      var r = {
        name: a.name.trim(),
        qty: read(a.qty, who + ": quantity", "int", errs, { positive: true, max: 100000 }),
        pm: read(a.pm, who + ": preventive services a year", "int", errs, { max: 366 }),
        pmHours: read(a.pmHours, who + ": hours on site per unit per service", "hours", errs, { max: 24 }),
        cons: read(a.cons, who + ": consumables per unit per service", "money", errs),
        calls: read(a.calls, who + ": breakdown calls per unit a year", "rate", errs, { max: 365 }),
        callHours: read(a.callHours, who + ": hours on site per breakdown call", "hours", errs, { max: 24 }),
        parts: read(a.parts, who + ": parts reserve per unit a year", "money", compErrs)
      };
      if (r.pm && trips && cmp(r.pm, trips) > 0) errs.push(who + " needs " + fix(r.pm, 0) + " preventive services a year, but only " + fix(trips, 0) + " scheduled visits are planned. Plan more visits, or fewer services.");
      return r;
    });
    if (errs.length) return { errors: errs, compErrors: compErrs };

    var rate = div(monthly, hrs), crewRate = mul(rate, crew); // per clock hour of the whole crew
    var pmH = sum(rows.map(function (r) { return mul(mul(r.qty, r.pm), r.pmHours); }));
    var calls = sum(rows.map(function (r) { return mul(r.qty, r.calls); }));
    var callH = sum(rows.map(function (r) { return mul(mul(r.qty, r.calls), r.callHours); }));
    var lines = {
      pmLabour: mul(crewRate, pmH),
      pmFare: mul(trips, fare),
      pmTravelTime: mul(mul(trips, tHrs), crewRate),
      callLabour: mul(crewRate, callH),
      callFare: mul(calls, fare),
      callTravelTime: mul(mul(calls, tHrs), crewRate),
      cons: sum(rows.map(function (r) { return mul(mul(r.qty, r.pm), r.cons); }))
    };
    var direct0 = sum(Object.keys(lines).map(function (k) { return lines[k]; }));
    var ohF = div(oh, HUNDRED), up = add(ONE, ohF);
    var out = {
      errors: [], compErrors: compErrs, rate: rate, crewRate: crewRate, overheadPct: oh,
      counts: { trips: trips, pmHours: pmH, calls: calls, callHours: callH, units: sum(rows.map(function (r) { return r.qty; })) },
      lines: lines, rows: rows
    };
    out.non = variant(direct0, ZERO, ohF, st.price.non, "Non-comprehensive price");
    if (!compErrs.length) {
      var parts = sum(rows.map(function (r) { return mul(r.qty, r.parts); }));
      lines.parts = parts;
      out.comp = variant(direct0, parts, ohF, st.price.comp, "Comprehensive price");
      // Parts spend at which the comprehensive price stops covering cost: P = (direct0 + X)(1 + oh).
      if (out.comp.price !== null) {
        var x = sub(div(q(out.comp.price), up), direct0);
        out.comp.headroom = x;
        out.comp.headroomRatio = parts.n > 0n && x.n > 0n ? div(x, parts) : null;
      }
    }
    return out;
  }

  function variant(direct0, parts, ohF, priceText, label) {
    var direct = add(direct0, parts), overhead = mul(direct, ohF), cost = add(direct, overhead);
    var v = { parts: parts, direct: direct, overhead: overhead, cost: cost, breakEven: ceil(cost), price: null, priceError: null };
    if (!blank(priceText)) {
      var e = [], p = read(priceText, label, "money", e);
      if (e.length) v.priceError = e[0];
      else v.price = p.n; // money is read to 2 places, so this is a whole number of minor units
    }
    if (v.price !== null) {
      var P = q(v.price);
      v.profit = sub(P, cost);
      v.status = cmp(P, cost) < 0 ? "loss" : cmp(P, cost) === 0 ? "even" : "profit";
      v.marginPct = v.price > 0n ? mul(div(v.profit, P), HUNDRED) : null;   // profit ÷ price
      v.markupPct = cost.n > 0n ? mul(div(v.profit, cost), HUNDRED) : null; // profit ÷ cost
    }
    return v;
  }

  /* ---- the proposal ---- */
  /* Tax on the quoted price, half away from zero to the minor unit. Rate is the user's own; null when none entered. */
  function tax(priceMinor, rateText) {
    if (blank(rateText)) return { rate: null };
    var e = [], r = read(rateText, "Tax rate", "pct", e, { max: 100 });
    if (e.length) return { error: e[0] };
    var t = round(mul(q(priceMinor), div(r, HUNDRED)));
    return { rate: r, tax: t, total: priceMinor + t };
  }
  function isoDate(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function addDays(iso, n) {
    var p = /^(\d{4})-(\d\d)-(\d\d)$/.exec(iso); if (!p) return null;
    var d = new Date(Date.UTC(+p[1], +p[2] - 1, +p[3]));
    if (d.getUTCMonth() !== +p[2] - 1) return null; // 2026-02-30 is not a date
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  /* The "below cost on purpose" tick holds only for the exact prices, and the exact below-cost options and break-evens,
     it was given for: change a price, or a cost that moves a break-even or puts another option below cost, and it lapses. */
  function ackKey(st) {
    var m = model(st), want = st.p.offer === "both" ? ["non", "comp"] : [st.p.offer];
    var below = m.errors.length ? [] : want.filter(function (k) { return m[k] && m[k].status === "loss"; }).map(function (k) { return k + "<" + m[k].breakEven; });
    return st.p.offer + "|" + String(st.price.non).trim() + "|" + String(st.price.comp).trim() + "|" + below.join(",");
  }
  /* What stops the proposal from being printed. An empty list means it may be printed. */
  function proposalBlockers(st, m) {
    var b = [], p = st.p, want = p.offer === "both" ? ["non", "comp"] : [p.offer];
    var names = { non: "non-comprehensive", comp: "comprehensive" };
    if (blank(p.biz)) b.push("Enter your business name.");
    if (blank(p.customer)) b.push("Enter the customer's name.");
    if (!blank(p.date) && !addDays(p.date, 0)) b.push("The proposal date is not a valid date.");
    var vd = [], days = read(p.validDays, "Days the offer is valid", "int", vd, { positive: true, max: 365 });
    if (vd.length) b.push(vd[0]);
    if (blank(p.response)) b.push("Enter the breakdown response time you promise (SLA).");
    if (blank(p.callsCover)) b.push("Say how many breakdown calls the contract covers.");
    if (m.errors.length) b.push("The cost model has errors. Fix them on the Costs and Assets tabs.");
    else want.forEach(function (k) {
      var v = m[k];
      if (k === "comp" && !v) b.push("The comprehensive price needs every parts reserve filled in (Assets tab).");
      else if (v.priceError) b.push(v.priceError);
      else if (v.price === null) b.push("Enter the " + names[k] + " price on the Price & margin tab.");
      else if (v.price <= 0n) b.push("The " + names[k] + " price is 0.");
      else if (v.status === "loss" && p.ackBelow !== ackKey(st)) b.push("The " + names[k] + " price is below its break-even. Raise it, or tick that you are quoting below cost on purpose.");
      if (v && v.price !== null && !v.priceError) { var t = tax(v.price, p.taxRate); if (t.error) b.push(t.error); }
    });
    return { blockers: b, offered: want, validDays: days };
  }

  return { q: q, add: add, sub: sub, mul: mul, div: div, cmp: cmp, floor: floor, ceil: ceil, round: round, fix: fix,
    blank: blank, parse: parse, read: read, emptyState: emptyState, blankAsset: blankAsset, cleanState: cleanState,
    model: model, tax: tax, ackKey: ackKey, isoDate: isoDate, addDays: addDays, proposalBlockers: proposalBlockers };
});

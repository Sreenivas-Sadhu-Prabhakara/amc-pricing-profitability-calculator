"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const A = require("../assets/amc.js");

const rs = (x) => A.fix(A.div(x, A.q(100)), 2); // minor units -> "1234.56"
const pct = (x) => A.fix(x, 1);
/* The made-up worked example printed in "How it works". Every figure below is worked by hand in that section. */
function example(o) {
  const st = A.emptyState();
  Object.assign(st.c, { techMonthly: "24,000", techHours: "160", crew: "2", trips: "4", travelCost: "400", travelHours: "1.5", overhead: "10" });
  st.assets = [
    Object.assign(A.blankAsset("a"), { name: "Split AC", qty: "6", pm: "4", pmHours: "0.75", cons: "60", calls: "0.5", callHours: "1.5", parts: "1,200" }),
    Object.assign(A.blankAsset("b"), { name: "Cassette AC", qty: "2", pm: "4", pmHours: "1.25", cons: "150", calls: "1", callHours: "2", parts: "3500" })
  ];
  st.price = { non: "28,000", comp: "45000" };
  if (o) o(st);
  return st;
}

test("every cost line matches the hand calculation", () => {
  const m = A.model(example());
  assert.deepEqual(m.errors, []);
  assert.equal(rs(m.rate), "150.00");                 // ₹24,000 ÷ 160 h
  const L = m.lines;
  assert.equal(rs(L.pmLabour), "8400.00");           // (6x4x0.75 + 2x4x1.25) = 28 h x 2 techs x ₹150
  assert.equal(rs(L.pmFare), "1600.00");             // 4 trips x ₹400
  assert.equal(rs(L.pmTravelTime), "1800.00");       // 4 x 1.5 h x 2 x ₹150
  assert.equal(rs(L.callLabour), "2550.00");         // (3 x 1.5 + 2 x 2) = 8.5 h x ₹300
  assert.equal(rs(L.callFare), "2000.00");           // 5 calls x ₹400
  assert.equal(rs(L.callTravelTime), "2250.00");     // 5 x 1.5 x ₹300
  assert.equal(rs(L.cons), "2640.00");               // 6x4x60 + 2x4x150
  assert.equal(rs(L.parts), "14200.00");             // 6 x 1,200 + 2 x 3,500
  assert.equal(rs(m.non.direct), "21240.00");
  assert.equal(rs(m.non.overhead), "2124.00");
  assert.equal(m.non.breakEven, 2336400n);
  assert.equal(rs(m.comp.direct), "35440.00");
  assert.equal(m.comp.breakEven, 3898400n);
});

test("margin is on price and markup is on cost, and they are not the same number", () => {
  const m = A.model(example());
  assert.equal(rs(m.non.profit), "4636.00");
  assert.equal(pct(m.non.marginPct), "16.6");  // 4,636 ÷ 28,000
  assert.equal(pct(m.non.markupPct), "19.8");  // 4,636 ÷ 23,364
  assert.equal(rs(m.comp.profit), "6016.00");
  assert.equal(pct(m.comp.marginPct), "13.4"); // 6,016 ÷ 45,000
  assert.equal(pct(m.comp.markupPct), "15.4"); // 6,016 ÷ 38,984
  assert.equal(m.comp.status, "profit");
});

test("the comprehensive price shows how much parts spend it can absorb before it loses money", () => {
  const m = A.model(example());
  // 45,000 ÷ 1.10 − 21,240 = 19,669.0909...; floor to the paisa, the user's reserve is 14,200
  assert.equal(A.floor(m.comp.headroom), 1966909n);
  assert.equal(A.fix(A.q(A.floor(A.mul(m.comp.headroomRatio, A.q(100)))), 0), "138"); // 1.38x the reserve
  // A price that cannot cover the non-parts cost has no headroom at all
  const low = A.model(example((s) => { s.price.comp = "20000"; }));
  assert.equal(A.cmp(low.comp.headroom, A.q(0)), -1);
  assert.equal(low.comp.headroomRatio, null);
});

test("a blank is never read as 0; a blank parts reserve stops only the comprehensive price", () => {
  const m = A.model(example((s) => { s.assets[1].parts = ""; }));
  assert.deepEqual(m.errors, []);
  assert.ok(m.non, "the non-comprehensive price still works");
  assert.equal(m.comp, undefined);
  assert.match(m.compErrors[0], /Cassette AC.*parts reserve per unit a year is blank\. Type 0/);
  const n = A.model(example((s) => { s.c.travelCost = " "; s.assets[0].calls = ""; }));
  assert.equal(n.non, undefined);
  assert.equal(n.errors.length, 2);
  assert.match(n.errors.join("\n"), /Travel cost per trip is blank/);
  assert.match(n.errors.join("\n"), /Split AC.*breakdown calls per unit a year is blank/);
  // Typing 0 is accepted and is not the same as blank
  const z = A.model(example((s) => { s.assets[1].parts = "0"; }));
  assert.equal(rs(z.lines.parts), "7200.00");
});

test("commas: Indian and international grouping are read; anything else is refused with what was typed", () => {
  const v = (s) => { const r = A.parse(s, 2); return r.err ? "ERR" : A.fix(r.v, 2); };
  assert.equal(v("1,00,000"), "100000.00");
  assert.equal(v("12,34,567.50"), "1234567.50");
  assert.equal(v("100,000"), "100000.00");
  assert.equal(v("1,234,567"), "1234567.00");
  assert.equal(v("1,000"), "1000.00");
  for (const bad of ["1,5", "1,00,00", "80,50", "1,0000", ",100", "1,,000", "1,000,00", "12,3456", "-5", "1e3", "5.123", ".", "", "₹100"]) assert.equal(v(bad), "ERR", bad);
  // Review fix: a group starting with 0 is a decimal comma ("0,250" calls a year is a quarter, not 250)
  for (const bad of ["0,250", "00,500", "0,00,500"]) assert.equal(v(bad), "ERR", bad);
  const errs = [];
  A.read("80,50", "Travel cost per trip", "money", errs);
  assert.match(errs[0], /“80,50”.*comma may only separate thousands/);
  // In the model: a decimal comma in an hours field stops the calculation rather than becoming 15 hours
  const m = A.model(example((s) => { s.assets[0].pmHours = "1,5"; }));
  assert.equal(m.non, undefined);
  assert.match(m.errors[0], /“1,5”/);
});

test("a price a fraction under cost is a loss, never a rounded break-even; break-even is rounded up", () => {
  // ₹10,000 a month over 3 h gives ₹3,333.333... an hour: a cost that is not a whole number of paise
  const st = A.emptyState();
  Object.assign(st.c, { techMonthly: "10000", techHours: "3", crew: "1", trips: "1", travelCost: "0", travelHours: "0", overhead: "0" });
  st.assets = [Object.assign(A.blankAsset("x"), { name: "RO unit", qty: "1", pm: "1", pmHours: "1", cons: "0", calls: "0", callHours: "0", parts: "0" })];
  st.price = { non: "3333.33", comp: "3333.34" };
  const m = A.model(st);
  assert.equal(m.non.breakEven, 333334n);    // 3,333.333... rounded UP to the paisa
  assert.equal(m.non.status, "loss");        // 3,333.33 is 0.33 paise short
  assert.equal(A.round(m.non.profit), 0n);   // ...which rounds to 0.00: the status must not
  assert.equal(m.comp.status, "profit");     // quoting the break-even never loses money
  st.price.non = "3,333.34";
  assert.equal(A.model(st).non.status, "profit");
});

test("a price of 0 or a zero-cost contract does not divide by zero", () => {
  const m = A.model(example((s) => { s.price.non = "0"; }));
  assert.equal(m.non.marginPct, null);
  assert.equal(m.non.status, "loss");
  const st = A.emptyState();
  Object.assign(st.c, { techMonthly: "0", techHours: "1", crew: "1", trips: "0", travelCost: "0", travelHours: "0", overhead: "0" });
  st.assets = [Object.assign(A.blankAsset("x"), { name: "Lift", qty: "1", pm: "0", pmHours: "0", cons: "0", calls: "0", callHours: "0", parts: "0" })];
  st.price.non = "100";
  const z = A.model(st);
  assert.equal(z.non.markupPct, null);
  assert.equal(pct(z.non.marginPct), "100.0");
});

test("more preventive services than visits is refused, and impossible inputs are named", () => {
  const m = A.model(example((s) => { s.c.trips = "3"; }));
  assert.match(m.errors.join("\n"), /Split AC\) needs 4 preventive services a year, but only 3 scheduled visits/);
  const n = A.model(example((s) => { s.c.techHours = "0"; s.c.crew = "1.5"; s.assets[0].qty = "0"; s.assets[1].name = " "; }));
  const all = n.errors.join("\n");
  assert.match(all, /Productive hours.*more than 0/);
  assert.match(all, /Technicians per visit: “1.5” — a whole number is needed/);
  assert.match(all, /quantity must be more than 0/);
  assert.match(all, /Asset 2: the name is blank/);
  assert.match(A.model(A.emptyState()).errors.join("\n"), /Add at least one asset/);
});

test("PHP works the same way, in centavos", () => {
  const m = A.model(example((s) => { s.cur = "PHP"; }));
  assert.equal(m.non.breakEven, 2336400n);
});

test("tax on the proposal is the user's rate, rounded half away from zero; none entered means none applied", () => {
  assert.deepEqual(A.tax(2800000n, ""), { rate: null });
  const t = A.tax(2800050n, "18");   // 28,000.50 x 18% = 5,040.09
  assert.equal(t.tax, 504009n); assert.equal(t.total, 3304059n);
  assert.equal(A.tax(25n, "10").tax, 3n);   // 0.25 x 10% = 0.025 -> 0.03
  assert.match(A.tax(100n, "1,8").error, /“1,8”/);
});

test("the proposal will not print with a missing, stale-acknowledged or below-cost price", () => {
  const ready = example((s) => Object.assign(s.p, { biz: "My firm", customer: "A customer", validDays: "30", response: "24 hours", callsCover: "Unlimited" }));
  assert.deepEqual(A.proposalBlockers(ready, A.model(ready)).blockers, []);
  const low = example((s) => { Object.assign(s.p, ready.p); s.price.comp = "38983.99"; });
  assert.match(A.proposalBlockers(low, A.model(low)).blockers.join(), /comprehensive price is below its break-even/);
  low.p.ackBelow = A.ackKey(low);
  assert.deepEqual(A.proposalBlockers(low, A.model(low)).blockers, []);
  low.price.comp = "30000";   // a new, lower price: the old tick does not carry over
  assert.match(A.proposalBlockers(low, A.model(low)).blockers.join(), /below its break-even/);
  // Review fix: the tick was given for the comprehensive price alone. A cost that later rises puts the
  // non-comprehensive price below cost too, and moves the comprehensive break-even: the old tick must not cover either.
  const ack = example((s) => { Object.assign(s.p, ready.p); s.price.comp = "38900"; });
  ack.p.ackBelow = A.ackKey(ack);
  assert.deepEqual(A.proposalBlockers(ack, A.model(ack)).blockers, []);
  ack.c.techMonthly = "32,000"; // non-comprehensive break-even 28,864 > its 28,000 price
  assert.equal(A.model(ack).non.status, "loss");
  assert.match(A.proposalBlockers(ack, A.model(ack)).blockers.join("\n"), /non-comprehensive price is below its break-even/);
  const only = example((s) => { Object.assign(s.p, ready.p, { offer: "comp" }); s.price.comp = "38900"; });
  only.p.ackBelow = A.ackKey(only); // ticked for a ₹84 loss...
  assert.deepEqual(A.proposalBlockers(only, A.model(only)).blockers, []);
  only.c.techMonthly = "32,000";   // ...which a cost change turns into a ₹5,584 loss: tick again
  assert.match(A.proposalBlockers(only, A.model(only)).blockers.join("\n"), /comprehensive price is below its break-even/);
  const noParts = example((s) => { Object.assign(s.p, ready.p); s.assets[0].parts = ""; });
  assert.match(A.proposalBlockers(noParts, A.model(noParts)).blockers.join(), /parts reserve/);
  noParts.p.offer = "non"; // offering only the non-comprehensive contract does not need parts
  assert.deepEqual(A.proposalBlockers(noParts, A.model(noParts)).blockers, []);
  const empty = A.emptyState();
  const b = A.proposalBlockers(empty, A.model(empty)).blockers.join("\n");
  assert.match(b, /business name/); assert.match(b, /customer/); assert.match(b, /response time/); assert.match(b, /cost model has errors/);
});

test("dates: validity is counted from the proposal date and an impossible date is refused", () => {
  assert.equal(A.addDays("2026-12-29", 30), "2027-01-28");
  assert.equal(A.addDays("2028-02-28", 1), "2028-02-29");
  assert.equal(A.addDays("2026-02-30", 0), null);
  assert.equal(A.isoDate(new Date(2026, 0, 5)), "2026-01-05");
});

test("a saved quote is checked before it is used; damaged or foreign data is refused, not opened as empty", () => {
  const st = example();
  const back = A.cleanState(JSON.parse(JSON.stringify(st)));
  assert.deepEqual(back, st);
  for (const bad of [null, {}, { v: 2, assets: [], c: {}, p: {}, price: {} }, { v: 1, assets: "x", c: {}, p: {}, price: {} }]) assert.throws(() => A.cleanState(bad), /not a saved AMC quote/);
  const odd = A.cleanState({ v: 1, cur: "USD", assets: [{ qty: 5 }], c: { crew: 2 }, p: { offer: "x" }, price: {} });
  assert.equal(odd.cur, "INR"); assert.equal(odd.assets[0].qty, ""); assert.equal(odd.c.crew, ""); assert.equal(odd.p.offer, "both");
});

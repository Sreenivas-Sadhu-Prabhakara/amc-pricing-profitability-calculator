# AMC pricing and profitability calculator

A free, single-page tool that prices an **annual maintenance contract (AMC)** from what it really costs you to
service it. It is part of **Open MSME**, a set of open-source tools for micro and small businesses in India and the
Philippines: <https://sreenivas-sadhu-prabhakara.github.io/openmsme/>

## What it does

Firms often price AMCs by gut feel, underprice comprehensive contracts, and only find out at year-end that parts and
extra visits ate the margin. This tool builds the contract from its parts:

- **Your costs.** Technician cost per hour (monthly cost ÷ productive hours), the crew sent per visit, scheduled visits a
  year, travel cost and travel time per trip, and your overhead percentage.
- **Assets.** For each kind of equipment: units, preventive services a year, hours per service, consumables per
  service, expected breakdown calls a year, hours per call, and the parts reserve per unit a year.
- **Price & margin.** Every cost line for one contract year, side by side for **non-comprehensive** (parts charged to
  the customer) and **comprehensive** (parts included): the **break-even price**, and at your price the profit, the
  **margin on price** and the **markup on cost**. For the comprehensive price it shows how much parts spend the price
  can carry before it loses money, and it compares the comprehensive premium with the expected parts cost.
- **Proposal.** A printable, branded AMC proposal: your name, address, tax or registration number and logo, the
  customer and site, the equipment covered, what each option includes, the prices, the breakdown response time and
  service hours you promise, exclusions and payment terms, and signature lines. Print it or save it as a PDF.

It works on your figures only. Nothing is looked up, no rate is built in, and nothing leaves the browser.

## Who it's for

AMC operators (aircon, RO, lift, DG set, fire, IT) who are quoting a new annual contract and want to know what it
will cost them before they name a price.

## The rules it implements

There is no statute behind AMC pricing, so the tool prints **no statutory rate, threshold or deadline**. What it
implements is plain cost arithmetic, set out in the table and on the page under "How it works".

| Rule | What the tool does | Source |
|---|---|---|
| Technician cost per hour | monthly cost of one technician ÷ productive hours a month, exact | this tool's method |
| Preventive labour | units × services a year × hours per service × crew × cost per hour | this tool's method |
| Travel | one trip per scheduled visit and one per expected breakdown call; fare per trip + crew × travel hours × cost per hour | this tool's method (stated in the UI) |
| Parts reserve | units × reserve per unit; counted in comprehensive only | this tool's method |
| Overhead | your % on all direct cost, parts included | your figure |
| Break-even | direct cost + overhead, rounded **up** to the paisa/centavo | this tool's method |
| Margin / markup | margin = profit ÷ price; markup = profit ÷ cost; one decimal, half away from zero | standard definitions |
| Tax on the proposal | **your own rate**, entered by you and labelled "check current rules"; half away from zero to the paisa/centavo. Blank = prices before tax only | none built in: check the current GST/VAT rule that applies to you |

## Install and run

It is a static page with no build step and no dependencies. Serve the folder and open it:

```sh
python3 -m http.server 8137
```

Then visit <http://localhost:8137/>. Tests use Node's built-in runner:

```sh
node --test
```

## Scope and accuracy

- **It prices what you tell it.** The parts reserve, breakdown rate and hours are your own estimates; the tool cannot
  know what will fail. The parts headroom figure shows how wrong the reserve can be before the contract loses money.
- **One contract year, one crew size, one travel cost per trip.** Multi-year escalation, instalments, SLA penalties,
  standby stock and technicians on standby for a faster response are not modelled.
- **The breakdown calls you promise are not the calls you cost.** The cost uses your expected number of calls. If the
  proposal promises unlimited calls, a bad year costs more, and the page says so next to that box.
- **No tax rate is built in.** If you enter one for the proposal, it is your own figure. The proposal is your own
  commercial document, not a tax invoice and not a prescribed form.
- **Money is exact.** Amounts are kept in whole paise or centavos and worked as exact fractions, never floating point.
  A blank box stops the calculation instead of counting as 0, and a comma is read only as a well-formed thousands
  separator (1,000 or 1,00,000), so "1,5" or "80,50" is refused rather than misread.
- **Currencies are not converted.** Switching between ₹ and ₱ changes the sign only.
- **Your data.** One quote is kept in this browser's local storage on this device, readable by anyone who uses this
  browser profile. Clearing site data deletes it, and other devices do not see it. "Save quote file" writes a JSON
  file holding your costs and your customer's details: anyone you give it to can read them. If the stored quote is
  damaged, the tool says so and stops saving rather than overwriting it.
- After you sign, the [AMC Renewal Revenue Engine](https://sreenivas-sadhu-prabhakara.github.io/amc-renewal-revenue-engine/)
  (another Open MSME tool) keeps the visit register and renewals.

MIT licensed.

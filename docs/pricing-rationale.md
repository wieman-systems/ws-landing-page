# Wieman OS launch pricing

Decision date: 2026-09-07. Canonical implementation: `lib/product.ts`.

This is a launch hypothesis aimed at profitable sales. Market research cannot
establish a profit-maximizing price without this product's actual conversion,
activation, refund, support, and acquisition data. No sales or income outcome is
guaranteed.

## Offer and buyer

| Offer | One-time price | Delivery scope |
| --- | ---: | --- |
| Self-serve | $799 | One business; customer-hosted source package and installation tools; setup guide; perpetual use of the delivered version; 12 months of released updates; 30 days of installation email support. |
| Assisted setup | $2,499 total | Same product, hosting/database setup help, up to three supported integrations, two 60-minute setup/walkthrough sessions, and 14 days of follow-through after those sessions. |

The initial buyer is a solo service founder running an agency, software studio,
or automation practice. The useful outcome is keeping client follow-ups, open
invoices, and daily work visible together. Self-serve buyers must be comfortable
creating provider accounts and following technical installation steps. The
current architecture is one private console per business with one operator;
team logins and permission roles are not part of the launch offer.

Customer hosting keeps infrastructure and variable AI expense with the party
controlling usage. There is no mandatory Wieman subscription and no bundled
unlimited AI. The source license covers use in one business, not redistribution
or resale. Perpetual use of a delivered version does not promise perpetual
updates or continued compatibility with every third-party provider.

Custom development, data migrations, ongoing account administration, and
unlimited consulting are outside both offers. The assisted price includes the
product; it is not an additional charge on top of $799.

The final public product terms provide a full purchase-price refund when
requested within 14 calendar days of payment, for either edition, including
setup sessions already used during that window. Third-party provider charges
are separate and are not refunded by Wieman. A full refund ends the Wieman
license and new-download access; it does not remotely delete a customer's
installation or data. Statutory rights remain intact.

Installation email support starts at purchase and lasts 30 calendar days;
released-update access lasts 12 months from purchase. Assisted follow-through
runs for 14 days after its sessions. Support is asynchronous with no 24/7 or
guaranteed-response-time commitment. Schedule sessions by agreement and measure
capacity; the offer does not imply immediate unlimited availability.

## Market observations

Primary sources checked September 7, 2026. Prices may change and do not measure
competitor conversion or profit.

| Comparable offer | Observed price | Relevance and limitation |
| --- | --- | --- |
| [The Founder OS](https://www.thefounderos.com/) | $1,497 cohort; $5,000 VIP | Paid instruction/implementation, separate AI costs. Its [public MIT repository](https://github.com/Bennettxai/FounderOS-DEMO) is explicitly a demo with placeholder data. Its audience and proof are not transferable to a new product. |
| [Lindy](https://docs.lindy.ai/pricing) | $30 / $100 / $200 per user per month | Hosted AI teammate with credit allowances. Fresh documentation superseded older indexed search prices. |
| [Sintra](https://sintra.ai/pricing) | Displayed promotion: $48.50 monthly; $15.60/month equivalent for an annual term | Promotional pricing, not an undiscounted benchmark. [The help page](https://help.sintra.ai/en/articles/9607367-plans-and-pricing) separately lists standard prices; the quoted annual total and equivalent there are not arithmetically consistent, so they are not used here. |
| [Motion](https://www.usemotion.com/pricing) | Rendered cards display $19 / $29 per seat per month | The extracted page also has monthly/annual selectors; the selected billing state was not independently established. Do not quote these as verified month-to-month prices. |

The $799 entry price positions a usable, customer-owned installation below a
live cohort, while the $2,499 assisted option funds defined implementation time.
This is a differentiated ownership/setup offer, not a claim to be cheaper than
every hosted productivity subscription.

## Customer running costs

[Vercel Pro](https://vercel.com/pricing) starts at $20/month. Vercel requires Pro
or Enterprise for [commercial use](https://vercel.com/docs/limits/fair-use-guidelines).
[Supabase Pro](https://supabase.com/pricing) starts at $25/month, including its
compute credit for one Micro instance. A paid-production baseline is therefore
about $45/month before AI, optional services, taxes, and overages. Supabase Pro
is the planning baseline, not a claim that a paid database is mandatory for
every possible experiment.

The following are assumed monthly token scenarios, not measured customer usage.
They include all billed system/history/tool input and output, without assuming
caching discounts. Published [Anthropic prices](https://claude.com/pricing):
Opus 4.8 is $5/$25 per million input/output tokens; Sonnet 5 is $2/$10.

| Scenario | Input / output, million tokens | Opus AI cost | $45 hosting + Opus | $45 hosting + Sonnet |
| --- | ---: | ---: | ---: | ---: |
| Light | 0.5 / 0.1 | $5 | $50 | $47 |
| Regular | 5 / 1 | $50 | $95 | $65 |
| Heavy | 50 / 10 | $500 | $545 | $245 |

Optional voice, bank connections, transactional email, domains, additional
seats, larger compute, and other services are excluded. The user should set
provider budgets and understand that heavier use increases costs. The delivery
must not include a shared vendor-funded AI key.

[Anthropic's commercial API terms](https://www.anthropic.com/legal/commercial-terms)
permit powering customer applications and place account usage fees on the
account holder. API access is distinct from a consumer AI subscription. Account
owners also retain operational responsibilities under the
[Supabase shared-responsibility model](https://supabase.com/docs/guides/deployment/shared-responsibility-model).

## Seller contribution scenarios

Assumptions: domestic online card fee of 2.9% plus $0.30 from
[Stripe's standard pricing](https://stripe.com/pricing); a 3% refund reserve;
$25 per order allocated to shared delivery/update expenses; labor valued at
$75/hour. Labor covers the setup/support period in the offer. Acquisition cost
includes attributable selling effort or paid acquisition at the assumed value.
These inputs are planning assumptions, not historical costs.

The 3% reserve is an unvalidated scenario, not evidence that refunds will stay
that low. Labor assumptions must include time spent on buyers who later receive
a refund. Stripe generally does not return the original
[processing fees on refunds](https://support.stripe.com/questions/understanding-fees-for-refunded-payments).
Do not deduct those fees or used-session charges from a refund promised as full.

Formula, independently recomputed with JavaScript and decimal PowerShell:

`contribution = price * 0.941 - 0.30 - 25 - (75 * labor_hours) - acquisition_cost`

| Scenario | Self-serve labor / acquisition | Self-serve contribution | Assisted labor / acquisition | Assisted contribution |
| --- | --- | ---: | --- | ---: |
| Light | 0.5 hr / $25 | $664.06 | 3 hr / $50 | $2,051.26 |
| Regular | 2 hr / $150 | $426.56 | 6 hr / $200 | $1,676.26 |
| Heavy | 6 hr / $400 | -$123.44 | 12 hr / $500 | $926.26 |

These are per-order contributions after the stated costs, before fixed product
development, general overhead, tax-compliance services, and income tax. The model does not promise net
profit. International cards, disputes, additional payment products, or a refund
rate above the reserve will change it. Paid buyers alone do not prove a healthy
business: high acquisition cost and installation support can make Self-serve
lose money.

Holding the regular labor/acquisition assumptions fixed, a 10% refund rate
reduces expected contribution per initial order to $370.63 Self-serve and
$1,501.33 Assisted; at 20% it becomes $290.73 and $1,251.43. These sensitivity
figures include original processing fees on all initial orders, not only the
orders retained. A single fully refunded Assisted order with six hours already
spent and $200 acquisition cost loses $747.77 under the stated allocations.
Track actual refunded-order labor separately and keep refund cash available.

The table excludes Stripe Tax fees and the extra card-processing fee on tax
collected. Stripe's published [Tax Basic Checkout price](https://stripe.com/tax/pricing)
is 0.5% per transaction where registered to collect tax (about $4 on $799 or
$12.50 on $2,499 before considering transaction tax). Registration, filing,
remittance, provider charges, and any account-specific pricing are additional
inputs. Tax collected for a taxing authority is not product revenue. Validate
the account's actual tax setup before treating these examples as a forecast.

## Price validation

1. Launch the two clearly scoped offers. Observe the first five real customer
   installations to find setup failures, without treating that sample as a
   statistically conclusive pricing test.
2. Measure qualified visits, checkout starts, paid orders, seven-day activation,
   support time, refunds, and acquisition source. Activation means a customer
   has installed their private console, persisted a task, and verified a chosen
   connection with their own account.
3. Test $799 against $999 for the same Self-serve deliverable using comparable
   traffic and stable terms. Optimize contribution per qualified visitor while
   checking activation and refunds; conversion rate alone is insufficient.
4. Reprice or improve onboarding when actual support or acquisition cost erodes
   contribution. Keep existing customer purchases and promised terms intact.

Do not add invented countdowns, sales counts, testimonials, savings, or income
claims. Purchase availability depends on a verified paid-order-to-delivery flow,
not merely the presence of pricing cards.

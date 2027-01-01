# Energy tools review, December 2026 (first draft)

Every public energy tool was opened on a phone (390 px) and most on a desktop (1280 px), then judged on four questions: how soon do you get an answer, how much must you already know, does it feel good to use, and does it remember you.

This is a review by eye and by test script. No customers were watched using the tools, so the order below is a judgement, not data.

## What holds the tools back

1. **The form comes before the answer.** Most tools open with a headline, a paragraph and a long blank form. On a phone the result is several screens down.
2. **They ask for numbers people don't have.** kWh, L/100 km, watts and tilt are blank boxes with no starting point.
3. **Nothing moves until everything is filled in.** You can't play with it.
4. **They forget.** Use, parish and car were typed again in each tool.

## The pattern used for this draft

Ask one easy thing, show the answer straight away, let people drag it, and keep the detail underneath. Figures that aren't known stay blank; starting points are labelled as such.

## Done in this draft

| Tool | Before | Now |
|---|---|---|
| Garage | Empty page, then a form of about 15 fields | Tap your car from 16 pictures. Six or so fields, the rest under "More about this car". A battery slider shows km left, days of driving and time to fill |
| Hybrid owners | No running-cost figures at all | Petrol a month and cost per km |
| EV costs | Blank number boxes | Sliders with one-tap starting points, and "How far does J$5,000 take you?" |
| Solar roof estimator | Answer below three columns of detail | Result directly under the map. Drag the number of panels and they appear on the roof (drawn on satellite view too). A compass replaces the direction menu, showing only the ways the building faces. A 3D roof shows real panel sizes, shadows by hour and season, and tanks you can drag. Joined homes, several roof parts and levels, neighbours, trees and hills are covered, with shade taken off the estimate. Corners zoom when held, roofs split, single panels come off, and a customer’s own drone photo can go on the map |
| Bill explainer | One bill at a time | Up to 36 at once, or a screenshot of the JPS app's list, any period, with a month-by-month chart, what changed and why, and Jordyn's explanation |
| All of them | Use typed again each time | Kept bills fill in usual use in the solar, design, EV, My Energy and net-billing tools |

Faults fixed on the way: desktop map zoom buttons were hidden under the full-screen button; a map hint covered the drawing buttons on phones; someone could draw a "roof" the size of a district; solar health check scrolled sideways on phones; device names were cut off in Storm Ready; step numbers were missing on net billing and solar health; map tabs wrapped onto two lines.

## Draft 3

The suggestions below that were still open are now built: My Energy’s single next step, Storm Ready’s pictures and draining battery, the bill reminder and best month, the map’s folded filters, solar design from the roof estimate, and the home-charging clock. Find My Power, financing, the work tools, solar health, net billing and the going-solar guide were rebuilt on the same pattern. The table is kept as the record of why. Next useful evidence: watch a few customers use them.

## Suggested next, in order

| # | Tool | Suggestion | Why | Size |
|---|---|---|---|---|
| 1 | My Energy | Replace the eight "Needs…" cards with one next step and a progress ring | A new visitor meets a wall of things they haven't done | Medium |
| 2 | Storm Ready | Tap pictures of what you want kept on (fridge, fan, Wi-Fi) and watch a battery drain hour by hour | Now asks for watts and hours for each device; page is over 7,000 px on a phone | Large |
| 3 | Bill explainer | Monthly reminder to add the newest bill, and a "beat your best month" streak | Turns a one-off tool into a habit. Reminders need the customer's permission | Medium |
| 4 | Energy map | Map first, filters in a drawer, search as the main control | Filters push the map off the first screen | Medium |
| 5 | Solar design | Start from the roof estimate instead of asking again | Two solar tools with separate answers | Medium |
| 6 | Home charging | "Plug in at 6 pm, ready by…" clock you can drag | Now a form for a question about time | Small |
| 7 | Find My Power | Drag devices into a bag and see which power bank still fits | Closest tool to a sale | Medium |
| 8 | Financing | Slider for deposit and term, with the monthly payment against the monthly bill saving | People compare payment with bill, not interest rates | Small |
| 9 | Business tools | Pick a business type for a starting list of equipment, all editable | Generator, pump and outage tools each start blank | Medium |
| 10 | Net billing | Checklist that shows only your current step | All steps show at once; over 7,000 px on a phone | Small |
| 11 | Going solar guide | Break into short chapters with one question each | Nearly 9,000 px on a phone | Medium |
| 12 | Solar health | Lead with the screenshot reader; typing days last | The easiest way in is currently the second tab | Small |
| 13 | Tools page | Show your last three tools and any unfinished one first | Same list for everyone, every time | Small |
| 14 | Every page | Hide the cookie button once a choice is made, or move it to the footer | It and Jordyn's button cover fields on phones | Small |

## Draft 4 (1 Jan 2027)

Done: business outage cost (item 9, in part: pick a business type, sliders), generator size, battery budget and cutting back (pictures and sliders, no answer until there is a figure), what will this power (tap an appliance), storm prep in four groups, bulk orders by quantity. Details: checklist row M3bz.

Still open: a starting equipment list per business type, and a generator figure that includes starting watts (needs figures we can source).

## How bills make the system better

- With sharing on (a visible switch, on by default), each bill adds rounded figures: use a day, price per kWh, fuel rate, month, and parish and household size if given. No name, address, account number, exact dates or file.
- Jordyn sees patterns only for groups of 8 or more homes. Below that she says nothing about "homes like yours".
- When a customer corrects a figure, the correction is counted. A field that is often misread is flagged to the bill reader on the next read.
- Staff see all this at Admin → Energy platform → Bill insights.
- It never changes an approved tariff or anyone's own figures. The AI model itself is not retrained; it reads this store each time.

## Decisions for the owner

1. Should sharing bill figures be **on** by default (as built) or off until the customer agrees?
2. Which of the suggestions above come next?

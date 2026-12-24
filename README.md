# My time, yours

For when you are arranging a call with people in other time zones and want to see the hour each of you would get.

Live: https://bypasshubpremium.github.io/my-time-yours/

## Use it

1. Pick a date and time, and say where that time is. It starts in your own time zone.
2. Add the places the others are in. Type a city or a time zone name.
3. Read the times. A row says "next day" or "previous day" when the date is different there.
4. Press "Copy link" and send it. Whoever opens it sees their own local time first.

The strip under each time is that place's day from midnight to midnight, with night hours darker and the chosen hour marked.

## Daylight saving

When clocks jump forward, some times do not exist. The page says so and shows the time moved forward by the size of the jump. When clocks go back, some times happen twice. The page says so and lets you choose the first or the second.

## The link

The part of the address after `#` holds the moment in UTC, the zone it was picked in and the places you added. Browsers do not send that part to a web server.

## Running it

The page is plain files with no build step. It has to be served; opening `index.html` from disk does not work.

```
python -m http.server
```

Then open http://localhost:8000/.

## Tests

```
npm test
```

No build and no dependencies. The tests run the logic in Node and read the page's source; they do not click through the page.

## What it does not do

- It does not find a good meeting time for you, and it knows nothing about holidays or working hours.
- It uses the time zone rules built into your browser. If a government has changed its clocks and the browser is out of date, the answer is wrong.
- Zones are named after large cities, so a smaller town may not be in the list. Pick the large city that keeps the same time.
- Up to 12 added places. Years from 1900 to 9998.

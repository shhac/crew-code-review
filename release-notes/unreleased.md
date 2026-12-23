# Unreleased

New since v0.61.1.

**The dashboard's twelve monthly themes are now one scene** that changes a
little every day and comes round to where it began. Snow, frost, thaw, flowers,
moss, straw and fallen leaves, the sidebar's sky and tree, and the animals each
run on dates of their own, so one season grows into the next instead of swapping
on the first of the month. A bank of moss on the corner of a card, with a
burrow, a pine or a snowman's stick in it, is there all year. Easter's rabbits,
basket and eggs follow the real date.

Each installation has a page of its own, laid out from a random seed kept in the
state directory (`/api/config` gains `theme_day` and `theme_seed`).

A cursor brushes snow away, snaps icicles, melts frost ferns, opens buds, kicks
up leaves and petals, shakes the tree and makes whoever is in the burrow duck.
None of it reacts while someone is typing.

The sidebar's sky goes from day to night and back every 43 minutes, with long
days in June and short ones in December: a sun, birds and lit clouds, then
stars, the moon, the northern lights, fireworks and fireflies. The page stays
dark throughout.

The old set names (`christmas`, `aurora`, `bluebells` and the rest) still work,
each holding the scene at a day of its own. `?theme-day=02-03`,
`?theme-seed=7`, `?theme-time=18:30` and `?theme-tour` preview it.

Animal fixes: the bees visit the sidebar's bluebells again, July's hawk comes
down rows it used to miss, crows on a narrower window no longer feed alone when
there is a ledge free for another, November's woodpile keeps clear of whatever
stands at the end of its ledge, and Halloween's spiders and webs never cover a
button's words or a box to type in. A robin looking for somewhere to fly no
longer holds up the page for 50 to 60 ms.

Pages declare the edges a theme may use with `data-ledge`, and corner radii and
the sidebar's layout are read from the page, so a new page or layout needs no
change to a theme.

**Reviews and the daemon**

- Reviews are priced at current model rates. The daemon used to keep the rates
  it started with until it was restarted.
- Restarting the daemon in the middle of a review no longer uses up the one
  retry a PR gets after an error.
- A PR whose review is cut off by the daemon stopping three times in a row at
  the same commit is now retired instead of being tried again for ever. New
  commits or `queue add` bring it back.
- The dashboard refuses changes that another website open in your browser tries
  to send it. `curl` and scripts are not affected.
- If `gh` is briefly unavailable, the dashboard recognises the reviewing account
  again within about a minute, without a restart.

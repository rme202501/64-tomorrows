# Final submission edits (story page, site/story/)

Agreed 2026-11-29.

1. Remove "Classic site" button (top corner) and the finale's "Explore the classic site" link. Root URL stays as is.
2. Scroll lock: while an autoplay animation plays forward, swallow forward scroll input (wheel, touch, keys). Scrolling up still works. Each lock capped.
3. Audit scroll transitions for smoothness; fix glitches found.
4. Shrink the black gap after "Your weather app is lying to you".
5. "One number, or a whole curve?": description says plainly these are probability distributions. The app's number is drawn as its own distribution (a spike: all probability on one value) next to the WeatherNext distribution (the true spread), with labels making that contrast obvious.
6. Jacket: threshold 48F. Remove "Do laundry today". Show that you can decide the morning of: animation of checking the forecast that morning, then grabbing a jacket (or not) right before heading out. Contrast with the party as long-range planning.
7. Party: synthetic member mix (about 24 sunny, 14 cloudy/drizzle, 14 rain, 12 storms), app claims "Sunny, 74F". Note in the top left that the party uses synthetic data.
8. Finale: remove the red/blue member streaks; plain sky.
9. Butterfly explorer: add drag-to-rotate in 3D and controls to shape the starting distribution of observations.
10. Verify in Claude in Chrome, commit and push to main (GitHub Pages redeploys).

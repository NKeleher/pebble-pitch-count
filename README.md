# Alloy spike

A throwaway Alloy (JavaScript on the watch) test for Dugout Relief's watch app,
for Pebble Time 2 and Round 2. Not the app: the C app is on `spike/phone-link`.

It checks:

- Big Shoulders at 100 px, anti-aliased, as the count (red at the limit).
- The limit bar on Pebble Time 2, the 300° arc on Round 2.
- Up = ball, Select = strike, Down = foul, long Select = in play.
- Touch: tap in the top, middle or bottom third for ball, strike or foul.
- Vibration patterns, the light kept on and tinted red at the limit.
- The launcher glance ("Spike: 11 of 10"), Quiet Time (`QT` at the top).
- A fetch to a local relay at startup (fails quietly away from the laptop).

The limit is 10 so it's quick to reach.

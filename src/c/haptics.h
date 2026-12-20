#pragma once
#include <pebble.h>
#include "game.h"

// What the wrist feels, so the coach needn't look. Warnings always win over
// the small per-pitch ticks; a new pattern is never dropped behind an old one.

void haptics_tick(PitchType type);   // per pitch, when ticks are on
void haptics_undo(void);
void haptics_near_band(void);        // two pitches before a band or the limit
void haptics_band(void);             // crossed into a new rest band
void haptics_limit(void);            // at the limit; repeats once until acknowledged
void haptics_acknowledge(void);      // any press: stop the repeat
void haptics_set_ticks(bool on);
bool haptics_ticks(void);
void haptics_deinit(void);

#pragma once
#include <pebble.h>

// The watch's link to Dugout Relief, through PebbleKit JS and the relay.
//
// Every change on the watch (a pitch, an undo, a new pitcher) gets the next
// number (seq). The watch sends its latest state with that number, one message
// at a time, and keeps it until the relay has it, so a dropped message or a
// closed app loses nothing: the next send carries the latest state again.
// Numbers make resends safe.
//
// The message says "pitcher number P's count is now N". Either side may move
// to a new pitcher; the higher number wins.

typedef enum {
    LINK_WAITING = 0,   // no word from the phone yet
    LINK_OK      = 1,   // relay took the last message
    LINK_OFFLINE = 2,   // phone or relay unreachable; still trying
} LinkState;

typedef enum {
    LINK_NEWS_NONE = 0,
    LINK_NEWS_COUNT,     // Dugout Relief's count replaced the watch's
    LINK_NEWS_PITCHER,   // Dugout Relief changed pitchers
} LinkNews;

typedef void (*LinkChanged)(void);

void      link_init(LinkChanged on_change);
void      link_deinit(void);

// The game changed on the watch: send it.
void      link_changed(void);

uint32_t  link_waiting(void);   // changes the relay doesn't have yet
LinkState link_state(void);
bool      link_heard(void);     // Dugout Relief has told us about the pitcher
bool      link_tap_to_count(void);

// The count Dugout Relief last confirmed and how long ago; false before the
// first confirmation.
bool      link_app_count(uint16_t *count, int32_t *age_s);
// What Dugout Relief changed since the last call, once.
LinkNews  link_take_news(void);

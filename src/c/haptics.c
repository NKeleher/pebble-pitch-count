#include "haptics.h"

#define KEY_TICKS 24
#define LIMIT_REPEAT_MS 20000

static AppTimer *s_repeat;

static void play(const uint32_t *segments, uint32_t n) {
    // A new pattern is ignored while one runs: stop the old one first.
    vibes_cancel();
    VibePattern pat = { .durations = segments, .num_segments = n };
    vibes_enqueue_custom_pattern(pat);
}

bool haptics_ticks(void) {
    return persist_exists(KEY_TICKS) ? persist_read_bool(KEY_TICKS) : true;
}

void haptics_set_ticks(bool on) {
    persist_write_bool(KEY_TICKS, on);
}

void haptics_tick(PitchType type) {
    if (!haptics_ticks()) return;
    static const uint32_t ball[]    = { 30 };
    static const uint32_t strike[]  = { 30, 90, 30 };
    static const uint32_t foul[]    = { 60 };
    static const uint32_t in_play[] = { 120 };
    switch (type) {
    case PITCH_BALL:         play(ball, ARRAY_LENGTH(ball)); break;
    case PITCH_STRIKE:       play(strike, ARRAY_LENGTH(strike)); break;
    case PITCH_FOUL:         play(foul, ARRAY_LENGTH(foul)); break;
    case PITCH_IN_PLAY:
    case PITCH_HIT_BY_PITCH: play(in_play, ARRAY_LENGTH(in_play)); break;
    }
}

void haptics_undo(void) {
    static const uint32_t undo[] = { 30, 60, 30, 60, 30 };
    play(undo, ARRAY_LENGTH(undo));
}

void haptics_near_band(void) {
    static const uint32_t near[] = { 80, 120, 80 };
    play(near, ARRAY_LENGTH(near));
}

void haptics_band(void) {
    static const uint32_t band[] = { 300, 150, 300 };
    play(band, ARRAY_LENGTH(band));
}

static const uint32_t s_limit[] = { 500, 200, 500, 200, 500 };

static void repeat_cb(void *ctx) {
    s_repeat = NULL;
    play(s_limit, ARRAY_LENGTH(s_limit));
}

void haptics_limit(void) {
    play(s_limit, ARRAY_LENGTH(s_limit));
    if (s_repeat) app_timer_cancel(s_repeat);
    s_repeat = app_timer_register(LIMIT_REPEAT_MS, repeat_cb, NULL);
}

void haptics_acknowledge(void) {
    if (s_repeat) {
        app_timer_cancel(s_repeat);
        s_repeat = NULL;
    }
}

void haptics_deinit(void) {
    haptics_acknowledge();
}

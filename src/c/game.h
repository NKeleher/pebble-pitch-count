#pragma once
#include <pebble.h>

// The game as the watch keeps it: the current pitcher's count, the batter at
// the plate, outs and inning. Every pitch adds one to the count Dugout Relief
// sees; what kind of pitch it was stays here, where it marks where each batter
// started (Little League sets rest by the first pitch to the last batter).
//
// Pitches count only while we field. Three outs hands the game to our
// batters, and nothing counts until the coach takes the field again.

typedef enum {
    PITCH_BALL = 0,
    PITCH_STRIKE,
    PITCH_FOUL,
    PITCH_IN_PLAY,
    PITCH_HIT_BY_PITCH,
} PitchType;

// What a change led to, for the screen and the haptics.
#define EV_NONE          0
#define EV_BATTER_DONE   (1 << 0)
#define EV_WALK          (1 << 1)
#define EV_STRIKEOUT     (1 << 2)
#define EV_ASK_OUT       (1 << 3)  // a ball in play: ask whether it was an out
#define EV_THREE_OUTS    (1 << 4)
#define EV_IGNORED       (1 << 5)  // we're batting: nothing counted

#define SPORT_BASEBALL 0
#define SPORT_SOFTBALL 1
#define MAX_BANDS 6
#define NAME_LEN 16
#define COUNT_MAX 999

typedef struct {
    uint16_t count;          // pitches by the current pitcher, this game
    uint16_t batter_first;   // pitch number of the current (or last) batter's first pitch; 0 none
    uint8_t  balls;
    uint8_t  strikes;
    uint8_t  outs;
    uint8_t  inning;         // the innings we field, from 1
    uint8_t  innings_pitched;// softball: innings this pitcher threw in
    bool     batter_open;    // a batter has seen a pitch and is still up
    bool     pitched_this_inning;
    bool     batting;        // our half at the plate: pitches don't count
    bool     fielded_yet;    // we've fielded this game (the first Take the field keeps inning 1)
} Play;

// What Dugout Relief says about the pitcher. limit == 0: not heard yet.
typedef struct {
    char     name[NAME_LEN];        // empty: a new pitcher Dugout hasn't named yet
    uint16_t limit;                 // pitches (softball: innings) a day
    uint16_t band_pitch[MAX_BANDS]; // the pitch where rest goes up, ascending...
    uint8_t  band_days[MAX_BANDS];  // ...to this many days
    uint8_t  bands;
    uint8_t  sport;
    uint16_t number;                // which pitcher of the game; either side may move it on
} Pitcher;

void game_load(void);

const Play    *game_play(void);
const Pitcher *game_pitcher(void);

int  game_pitch(PitchType type);   // returns EV_* flags
int  game_out(void);               // an out with no pitch, or "yes" to Out?
bool game_minus_one(void);         // a pitch counted by mistake; false at 0
void game_end_fielding(void);      // three outs: our batters are up
void game_take_field(void);
void game_new_pitcher(void);       // also drops the undo history
void game_new_game(void);
bool game_undo(void);              // false when there is nothing to undo
bool game_can_undo(void);

// Seconds since the game last changed, or -1 when it never has.
int32_t game_idle_seconds(void);
// True when a count, an out or an inning is in play: worth a "New game?".
bool game_in_progress(void);

// Dugout Relief's view. Adopting its count drops the undo history, since the
// watch's earlier states no longer describe the pitcher's game. Both return
// true when something changed.
bool game_adopt_count(uint16_t count);
bool game_adopt_pitcher(uint16_t number, uint16_t count);
void game_set_pitcher(const char *name, uint16_t limit, const char *bands, uint8_t sport);

// Rest days a count would mean (pitch-count leagues), from the bands.
uint8_t game_rest_days(uint16_t pitches);
// The next band above `count`, or 0 when none is left.
uint16_t game_next_band(uint16_t count, uint8_t *days_out);
// The highest band the current batter has crossed since their first pitch, or 0.
uint16_t game_band_crossed_mid_batter(void);
// The number the big display shows: pitches, or innings in softball.
uint16_t game_headline(void);

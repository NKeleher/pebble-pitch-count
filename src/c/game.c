#include "game.h"

// Persist keys. New keys, so the old ball/strike app's saved struct (key 1)
// is never read as this one.
#define KEY_PLAY    21
#define KEY_UNDO    22
#define KEY_PITCHER 23
#define KEY_VERSION 26
#define KEY_CHANGED 27
// Bump when Play or Pitcher change shape: older saves are then left unread
// rather than read into the wrong fields.
#define GAME_VERSION 2

#define UNDO_MAX 12

static Play    s_play;
static Play    s_undo[UNDO_MAX];
static uint8_t s_undo_len;
static Pitcher s_pitcher;

static void save(void) {
    persist_write_int(KEY_CHANGED, (int32_t)time(NULL));
    persist_write_data(KEY_PLAY, &s_play, sizeof(s_play));
    // Length first, then only the states in use.
    uint8_t buf[1 + sizeof(s_undo)];
    buf[0] = s_undo_len;
    memcpy(buf + 1, s_undo, s_undo_len * sizeof(Play));
    persist_write_data(KEY_UNDO, buf, 1 + s_undo_len * sizeof(Play));
}

static void push_undo(void) {
    if (s_undo_len == UNDO_MAX) {
        memmove(s_undo, s_undo + 1, (UNDO_MAX - 1) * sizeof(Play));
        s_undo_len--;
    }
    s_undo[s_undo_len++] = s_play;
}

static void fresh_play(void) {
    memset(&s_play, 0, sizeof(s_play));
    s_play.inning = 1;
}

static void save_pitcher(void) {
    persist_write_data(KEY_PITCHER, &s_pitcher, sizeof(s_pitcher));
}

void game_load(void) {
    fresh_play();
    memset(&s_pitcher, 0, sizeof(s_pitcher));
    s_undo_len = 0;
    if (!persist_exists(KEY_VERSION) || persist_read_int(KEY_VERSION) != GAME_VERSION) {
        persist_delete(KEY_PLAY);
        persist_delete(KEY_UNDO);
        persist_delete(KEY_PITCHER);
        persist_delete(KEY_CHANGED);
        persist_write_int(KEY_VERSION, GAME_VERSION);
        return;
    }
    if (persist_exists(KEY_PLAY)) {
        persist_read_data(KEY_PLAY, &s_play, sizeof(s_play));
        if (s_play.inning == 0) s_play.inning = 1;
    }
    if (persist_exists(KEY_UNDO)) {
        uint8_t buf[1 + sizeof(s_undo)];
        int n = persist_read_data(KEY_UNDO, buf, sizeof(buf));
        if (n >= 1 && buf[0] <= UNDO_MAX && n >= 1 + buf[0] * (int)sizeof(Play)) {
            s_undo_len = buf[0];
            memcpy(s_undo, buf + 1, s_undo_len * sizeof(Play));
        }
    }
    if (persist_exists(KEY_PITCHER)) {
        persist_read_data(KEY_PITCHER, &s_pitcher, sizeof(s_pitcher));
        s_pitcher.name[NAME_LEN - 1] = '\0';
        if (s_pitcher.bands > MAX_BANDS) s_pitcher.bands = 0;
    }
}

const Play    *game_play(void)    { return &s_play; }
const Pitcher *game_pitcher(void) { return &s_pitcher; }

static void end_batter(void) {
    s_play.balls = 0;
    s_play.strikes = 0;
    s_play.batter_open = false;   // batter_first keeps the last batter's start
}

static int add_out(void) {
    if (s_play.outs < 3) s_play.outs++;
    return s_play.outs >= 3 ? EV_THREE_OUTS : EV_NONE;
}

int game_pitch(PitchType type) {
    if (s_play.batting) return EV_IGNORED;
    push_undo();
    s_play.fielded_yet = true;
    if (s_play.count < COUNT_MAX) s_play.count++;
    if (!s_play.batter_open) {
        s_play.batter_first = s_play.count;
        s_play.batter_open = true;
    }
    if (!s_play.pitched_this_inning) {
        s_play.pitched_this_inning = true;
        s_play.innings_pitched++;
    }

    int ev = EV_NONE;
    switch (type) {
    case PITCH_BALL:
        if (++s_play.balls >= 4) {
            end_batter();
            ev = EV_BATTER_DONE | EV_WALK;
        }
        break;
    case PITCH_STRIKE:
        if (++s_play.strikes >= 3) {
            end_batter();
            ev = EV_BATTER_DONE | EV_STRIKEOUT | add_out();
        }
        break;
    case PITCH_FOUL:
        if (s_play.strikes < 2) s_play.strikes++;
        break;
    case PITCH_IN_PLAY:
        end_batter();
        ev = EV_BATTER_DONE | EV_ASK_OUT;
        break;
    case PITCH_HIT_BY_PITCH:
        end_batter();
        ev = EV_BATTER_DONE;
        break;
    }
    save();
    return ev;
}

int game_out(void) {
    if (s_play.batting) return EV_IGNORED;
    push_undo();
    int ev = add_out();
    save();
    return ev;
}

bool game_minus_one(void) {
    if (s_play.count == 0) return false;
    push_undo();
    s_play.count--;
    if (s_play.batter_first > s_play.count) {
        // The pitch taken off was the batter's first: no batter has started.
        s_play.batter_first = s_play.count;
        if (s_play.batter_open && s_play.balls == 0 && s_play.strikes == 0) s_play.batter_open = false;
    }
    save();
    return true;
}

void game_end_fielding(void) {
    if (s_play.batting) return;
    push_undo();
    s_play.batting = true;
    s_play.fielded_yet = true;
    s_play.outs = 0;
    end_batter();
    save();
}

void game_take_field(void) {
    if (!s_play.batting) return;
    push_undo();
    s_play.batting = false;
    // A team that bats first fields inning 1 next; everyone else moves on.
    if (s_play.fielded_yet) s_play.inning++;
    s_play.outs = 0;
    end_batter();
    s_play.pitched_this_inning = false;
    save();
}

// A new pitcher can't be undone: Dugout Relief may already have taken the
// change, and the two would then disagree about who is pitching.
static void reset_pitcher_play(void) {
    s_play.count = 0;
    s_play.batter_first = 0;
    s_play.batter_open = false;
    s_play.innings_pitched = 0;
    s_play.pitched_this_inning = false;
    s_undo_len = 0;
}

void game_new_pitcher(void) {
    // The batter's balls and strikes carry over; the new pitcher's first
    // pitch starts their own first batter.
    reset_pitcher_play();
    save();
    s_pitcher.number++;
    s_pitcher.name[0] = '\0';   // Dugout Relief names them once it knows
    save_pitcher();
}

void game_new_game(void) {
    fresh_play();
    s_undo_len = 0;
    save();
    s_pitcher.number++;
    s_pitcher.name[0] = '\0';
    save_pitcher();
}

int32_t game_idle_seconds(void) {
    if (!persist_exists(KEY_CHANGED)) return -1;
    return (int32_t)time(NULL) - persist_read_int(KEY_CHANGED);
}

bool game_in_progress(void) {
    return s_play.count > 0 || s_play.inning > 1 || s_play.outs > 0 || s_play.batting;
}

bool game_can_undo(void) { return s_undo_len > 0; }

bool game_undo(void) {
    if (!s_undo_len) return false;
    s_play = s_undo[--s_undo_len];
    save();
    return true;
}

bool game_adopt_count(uint16_t count) {
    if (count > COUNT_MAX) count = COUNT_MAX;
    if (count == s_play.count) return false;
    s_play.count = count;
    if (s_play.batter_first > s_play.count) s_play.batter_first = s_play.count;
    s_undo_len = 0;
    save();
    return true;
}

// Dugout Relief changed pitchers itself (on the phone).
bool game_adopt_pitcher(uint16_t number, uint16_t count) {
    if (number <= s_pitcher.number) return false;
    reset_pitcher_play();
    s_play.count = count > COUNT_MAX ? COUNT_MAX : count;
    save();
    s_pitcher.number = number;
    s_pitcher.name[0] = '\0';
    save_pitcher();
    return true;
}

// Cut at a character boundary: a name cut inside a UTF-8 sequence draws junk.
static void copy_name(char *dst, const char *src) {
    size_t n = strlen(src);
    if (n > NAME_LEN - 1) {
        n = NAME_LEN - 1;
        while (n > 0 && ((uint8_t)src[n] & 0xC0) == 0x80) n--;
    }
    memcpy(dst, src, n);
    dst[n] = '\0';
}

// "21:1,36:2,51:3,66:4": the pitch where rest goes up, and to how many days.
void game_set_pitcher(const char *name, uint16_t limit, const char *bands, uint8_t sport) {
    if (name) copy_name(s_pitcher.name, name);
    s_pitcher.limit = limit;
    s_pitcher.sport = sport;
    if (bands) {
        s_pitcher.bands = 0;
        const char *p = bands;
        while (*p && s_pitcher.bands < MAX_BANDS) {
            int pitch = 0, days = 0;
            while (*p >= '0' && *p <= '9') pitch = pitch * 10 + (*p++ - '0');
            if (*p == ':') p++;
            while (*p >= '0' && *p <= '9') days = days * 10 + (*p++ - '0');
            if (pitch > 0) {
                s_pitcher.band_pitch[s_pitcher.bands] = pitch;
                s_pitcher.band_days[s_pitcher.bands] = days;
                s_pitcher.bands++;
            }
            while (*p && *p != ',') p++;
            if (*p == ',') p++;
        }
        // Ascending, whatever order they came in.
        for (int i = 1; i < s_pitcher.bands; i++) {
            for (int j = i; j > 0 && s_pitcher.band_pitch[j - 1] > s_pitcher.band_pitch[j]; j--) {
                uint16_t bp = s_pitcher.band_pitch[j]; s_pitcher.band_pitch[j] = s_pitcher.band_pitch[j - 1]; s_pitcher.band_pitch[j - 1] = bp;
                uint8_t bd = s_pitcher.band_days[j]; s_pitcher.band_days[j] = s_pitcher.band_days[j - 1]; s_pitcher.band_days[j - 1] = bd;
            }
        }
    }
    save_pitcher();
}

uint8_t game_rest_days(uint16_t pitches) {
    uint8_t days = 0;
    for (int i = 0; i < s_pitcher.bands; i++) {
        if (pitches >= s_pitcher.band_pitch[i]) days = s_pitcher.band_days[i];
    }
    return days;
}

uint16_t game_next_band(uint16_t count, uint8_t *days_out) {
    for (int i = 0; i < s_pitcher.bands; i++) {
        if (s_pitcher.band_pitch[i] > count) {
            if (days_out) *days_out = s_pitcher.band_days[i];
            return s_pitcher.band_pitch[i];
        }
    }
    return 0;
}

uint16_t game_band_crossed_mid_batter(void) {
    if (!s_play.batter_open) return 0;
    uint16_t crossed = 0;
    for (int i = 0; i < s_pitcher.bands; i++) {
        uint16_t b = s_pitcher.band_pitch[i];
        if (s_play.batter_first < b && b <= s_play.count) crossed = b;
    }
    return crossed;
}

uint16_t game_headline(void) {
    return s_pitcher.sport == SPORT_SOFTBALL ? s_play.innings_pitched : s_play.count;
}

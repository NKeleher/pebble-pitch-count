#include "game_state.h"

static void snapshot(GameData *data) {
    data->prev = data->current;
    data->has_undo = true;
}

// Inner helper: no snapshot, no save — just mutates the state struct.
static void do_advance_half(GameState *s) {
    s->balls = 0;
    s->strikes = 0;
    s->outs = 0;
    if (s->bottom) {
        s->bottom = false;
        s->inning++;
    } else {
        s->bottom = true;
    }
}

void gs_init(GameData *data) {
    memset(data, 0, sizeof(GameData));
    data->current.inning = 1;
}

void gs_load(GameData *data) {
    if (persist_exists(PERSIST_KEY_STATE)) {
        persist_read_data(PERSIST_KEY_STATE, data, sizeof(GameData));
        // Guard against a corrupt/zeroed persist value
        if (data->current.inning == 0) {
            data->current.inning = 1;
        }
    } else {
        gs_init(data);
    }
}

void gs_save(const GameData *data) {
    persist_write_data(PERSIST_KEY_STATE, data, sizeof(GameData));
}

int gs_ball(GameData *data) {
    snapshot(data);
    data->current.balls++;
    int evt = GSE_NONE;
    if (data->current.balls >= 4) {
        data->current.balls = 0;
        data->current.strikes = 0;
        evt = GSE_WALK;
    }
    gs_save(data);
    return evt;
}

int gs_strike(GameData *data) {
    snapshot(data);
    data->current.strikes++;
    int evt = GSE_NONE;
    if (data->current.strikes >= 3) {
        data->current.strikes = 0;
        data->current.balls = 0;
        evt |= GSE_STRIKEOUT;
        data->current.outs++;
        if (data->current.outs >= 3) {
            do_advance_half(&data->current);
            evt |= GSE_HALF_INN;
        }
    }
    gs_save(data);
    return evt;
}

int gs_out(GameData *data) {
    snapshot(data);
    data->current.balls = 0;
    data->current.strikes = 0;
    data->current.outs++;
    int evt = GSE_NONE;
    if (data->current.outs >= 3) {
        do_advance_half(&data->current);
        evt = GSE_HALF_INN;
    }
    gs_save(data);
    return evt;
}

int gs_advance_half(GameData *data) {
    snapshot(data);
    do_advance_half(&data->current);
    gs_save(data);
    return GSE_HALF_INN;
}

void gs_reset_count(GameData *data) {
    snapshot(data);
    data->current.balls = 0;
    data->current.strikes = 0;
    gs_save(data);
}

void gs_reset_outs(GameData *data) {
    snapshot(data);
    data->current.outs = 0;
    gs_save(data);
}

void gs_undo(GameData *data) {
    if (data->has_undo) {
        data->current = data->prev;
        data->has_undo = false;
        gs_save(data);
    }
}

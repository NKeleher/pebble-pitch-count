#pragma once
#include <pebble.h>

#define PERSIST_KEY_STATE 1

// Event flags returned by state mutators
#define GSE_NONE      0
#define GSE_WALK      (1 << 0)
#define GSE_STRIKEOUT (1 << 1)
#define GSE_HALF_INN  (1 << 2)

typedef struct {
    uint8_t balls;    // 0-3; 4th ball = walk, resets count
    uint8_t strikes;  // 0-2; 3rd strike = K, increments outs
    uint8_t outs;     // 0-2; 3rd out = half-inning advance
    uint8_t inning;   // 1-N, supports extra innings
    bool    bottom;   // false=top (away batting), true=bottom (home)
} GameState;

typedef struct {
    GameState current;
    GameState prev;    // single-level undo snapshot
    bool      has_undo;
} GameData;

void gs_init(GameData *data);
void gs_load(GameData *data);
void gs_save(const GameData *data);

// Mutators return a bitmask of GSE_* flags describing what happened
int  gs_ball(GameData *data);
int  gs_strike(GameData *data);
int  gs_out(GameData *data);
int  gs_advance_half(GameData *data);
void gs_reset_count(GameData *data);
void gs_reset_outs(GameData *data);
void gs_undo(GameData *data);

#include <pebble.h>
#include "main_window.h"
#include "game_state.h"

// ── Layout (144×168 Basalt) ──────────────────────────────────────
#define SCREEN_W      144
#define SCREEN_H      168
#define HEADER_H       22
#define BALLS_H        72
#define HINT_H         16
#define BALLS_Y        HEADER_H
#define STRIKES_Y      (BALLS_Y + BALLS_H)
#define STRIKES_H      (SCREEN_H - HEADER_H - BALLS_H - HINT_H)  // 58
#define HINT_Y         (SCREEN_H - HINT_H)

// Count dot geometry
#define DOT_R          8
#define DOT_SPACING   22
#define DOT_X_START   38
#define DOT_Y_BALLS   (BALLS_Y + BALLS_H / 2)      // 58
#define DOT_Y_STRIKES (STRIKES_Y + STRIKES_H / 2)  // 123

// Out dots (header, right side)
#define OUT_R          5
#define OUT_Y         (HEADER_H / 2)  // 11
#define OUT_X_START  116
#define OUT_SPACING   11

// "B" / "S" row label
#define LABEL_X        6
#define LABEL_W       20
#define LABEL_H       18

// ── Theme ────────────────────────────────────────────────────────
typedef struct {
    GColor bg;
    GColor fg;
    GColor dot_filled;
    GColor dot_empty;
} Theme;

static Theme s_theme_top;
static Theme s_theme_bot;
static const Theme *s_theme;

static void init_themes(void) {
    s_theme_top.bg         = GColorWhite;
    s_theme_top.fg         = GColorBlack;
    s_theme_top.dot_filled = GColorRed;
    s_theme_top.dot_empty  = GColorBlack;

    s_theme_bot.bg         = GColorBlack;
    s_theme_bot.fg         = GColorWhite;
    s_theme_bot.dot_filled = GColorChromeYellow;
    s_theme_bot.dot_empty  = GColorWhite;
}

// ── Module state ─────────────────────────────────────────────────
static Window    *s_window;
static Layer     *s_canvas;
static TextLayer *s_k_layer;
static AppTimer  *s_k_timer;
static GameData  *s_data;

// ── K! overlay ───────────────────────────────────────────────────
static void k_timer_cb(void *ctx) {
    s_k_timer = NULL;
    layer_set_hidden(text_layer_get_layer(s_k_layer), true);
}

static void show_k_overlay(void) {
    if (s_k_timer) {
        app_timer_cancel(s_k_timer);
    }
    layer_set_hidden(text_layer_get_layer(s_k_layer), false);
    s_k_timer = app_timer_register(600, k_timer_cb, NULL);
}

// ── Theme ────────────────────────────────────────────────────────
static void apply_theme(bool bottom) {
    s_theme = bottom ? &s_theme_bot : &s_theme_top;
    window_set_background_color(s_window, s_theme->bg);
    layer_mark_dirty(s_canvas);
}

// ── Drawing ──────────────────────────────────────────────────────
static void draw_dot_row(GContext *ctx, int filled, int total,
                         int cx_start, int cy, int spacing, int radius) {
    for (int i = 0; i < total; i++) {
        GPoint c = GPoint(cx_start + i * spacing, cy);
        if (i < filled) {
            graphics_context_set_fill_color(ctx, s_theme->dot_filled);
            graphics_fill_circle(ctx, c, radius);
        } else {
            graphics_context_set_stroke_color(ctx, s_theme->dot_empty);
            graphics_draw_circle(ctx, c, radius);
        }
    }
}

static void canvas_update_proc(Layer *layer, GContext *ctx) {
    GRect        bounds = layer_get_bounds(layer);
    GameState   *s      = &s_data->current;
    GFont        f18b   = fonts_get_system_font(FONT_KEY_GOTHIC_18_BOLD);
    GFont        f14    = fonts_get_system_font(FONT_KEY_GOTHIC_14);

    // Background
    graphics_context_set_fill_color(ctx, s_theme->bg);
    graphics_fill_rect(ctx, bounds, 0, GCornerNone);

    // ── Header ──────────────────────────────────────────────────
    char hdr[12];
    snprintf(hdr, sizeof(hdr), "%s %d", s->bottom ? "BOT" : "TOP", s->inning);
    graphics_context_set_text_color(ctx, s_theme->fg);
    graphics_draw_text(ctx, hdr, f18b,
                       GRect(4, 2, 90, LABEL_H),
                       GTextOverflowModeTrailingEllipsis, GTextAlignmentLeft, NULL);

    // Out dots (right side of header)
    draw_dot_row(ctx, s->outs, 3, OUT_X_START, OUT_Y, OUT_SPACING, OUT_R);

    // Header / balls divider
    graphics_context_set_stroke_color(ctx, s_theme->fg);
    graphics_draw_line(ctx, GPoint(0, HEADER_H), GPoint(SCREEN_W - 1, HEADER_H));

    // ── Balls row ───────────────────────────────────────────────
    graphics_context_set_text_color(ctx, s_theme->fg);
    graphics_draw_text(ctx, "B", f18b,
                       GRect(LABEL_X, DOT_Y_BALLS - LABEL_H / 2, LABEL_W, LABEL_H),
                       GTextOverflowModeTrailingEllipsis, GTextAlignmentLeft, NULL);
    draw_dot_row(ctx, s->balls, 4, DOT_X_START, DOT_Y_BALLS, DOT_SPACING, DOT_R);

    // Balls / strikes divider
    graphics_context_set_stroke_color(ctx, s_theme->fg);
    graphics_draw_line(ctx, GPoint(0, STRIKES_Y), GPoint(SCREEN_W - 1, STRIKES_Y));

    // ── Strikes row ─────────────────────────────────────────────
    graphics_context_set_text_color(ctx, s_theme->fg);
    graphics_draw_text(ctx, "S", f18b,
                       GRect(LABEL_X, DOT_Y_STRIKES - LABEL_H / 2, LABEL_W, LABEL_H),
                       GTextOverflowModeTrailingEllipsis, GTextAlignmentLeft, NULL);
    draw_dot_row(ctx, s->strikes, 3, DOT_X_START, DOT_Y_STRIKES, DOT_SPACING, DOT_R);

    // Strikes / hint divider
    graphics_context_set_stroke_color(ctx, s_theme->fg);
    graphics_draw_line(ctx, GPoint(0, HINT_Y), GPoint(SCREEN_W - 1, HINT_Y));

    // ── Hint bar ────────────────────────────────────────────────
    graphics_context_set_text_color(ctx, s_theme->fg);
    graphics_draw_text(ctx, "^Ball  vStrike  Sel=Out", f14,
                       GRect(2, HINT_Y + 1, SCREEN_W - 4, HINT_H - 1),
                       GTextOverflowModeTrailingEllipsis, GTextAlignmentCenter, NULL);
}

// ── Button handlers ──────────────────────────────────────────────
static void up_click(ClickRecognizerRef rec, void *ctx) {
    gs_ball(s_data);
    layer_mark_dirty(s_canvas);
}

static void up_long(ClickRecognizerRef rec, void *ctx) {
    gs_reset_count(s_data);
    layer_mark_dirty(s_canvas);
}

static void down_click(ClickRecognizerRef rec, void *ctx) {
    int evt = gs_strike(s_data);
    if (evt & GSE_STRIKEOUT) {
        vibes_short_pulse();
        show_k_overlay();
    }
    if (evt & GSE_HALF_INN) {
        vibes_double_pulse();
        apply_theme(s_data->current.bottom);
    } else {
        layer_mark_dirty(s_canvas);
    }
}

static void down_long(ClickRecognizerRef rec, void *ctx) {
    gs_reset_outs(s_data);
    layer_mark_dirty(s_canvas);
}

static void select_click(ClickRecognizerRef rec, void *ctx) {
    int evt = gs_out(s_data);
    if (evt & GSE_HALF_INN) {
        vibes_double_pulse();
        apply_theme(s_data->current.bottom);
    } else {
        layer_mark_dirty(s_canvas);
    }
}

static void back_click(ClickRecognizerRef rec, void *ctx) {
    gs_advance_half(s_data);
    vibes_double_pulse();
    apply_theme(s_data->current.bottom);
}

static void click_config_provider(void *ctx) {
    window_single_click_subscribe(BUTTON_ID_UP,     up_click);
    window_single_click_subscribe(BUTTON_ID_DOWN,   down_click);
    window_single_click_subscribe(BUTTON_ID_SELECT, select_click);
    window_single_click_subscribe(BUTTON_ID_BACK,   back_click);
    window_long_click_subscribe(BUTTON_ID_UP,   500, up_long,   NULL);
    window_long_click_subscribe(BUTTON_ID_DOWN, 500, down_long, NULL);
}

// ── Window lifecycle ─────────────────────────────────────────────
static void window_load(Window *window) {
    Layer *root   = window_get_root_layer(window);
    GRect  bounds = layer_get_bounds(root);

    s_canvas = layer_create(bounds);
    layer_set_update_proc(s_canvas, canvas_update_proc);
    layer_add_child(root, s_canvas);

    // "K!" overlay — shown briefly on strikeout, hidden by default
    s_k_layer = text_layer_create(GRect(0, 28, SCREEN_W, 62));
    text_layer_set_text(s_k_layer, "K!");
    text_layer_set_font(s_k_layer, fonts_get_system_font(FONT_KEY_BITHAM_42_BOLD));
    text_layer_set_text_alignment(s_k_layer, GTextAlignmentCenter);
    text_layer_set_background_color(s_k_layer, GColorRed);
    text_layer_set_text_color(s_k_layer, GColorWhite);
    layer_add_child(root, text_layer_get_layer(s_k_layer));
    layer_set_hidden(text_layer_get_layer(s_k_layer), true);

    apply_theme(s_data->current.bottom);
    window_set_click_config_provider(window, click_config_provider);
}

static void window_unload(Window *window) {
    if (s_k_timer) {
        app_timer_cancel(s_k_timer);
        s_k_timer = NULL;
    }
    text_layer_destroy(s_k_layer);
    layer_destroy(s_canvas);
}

// ── Public API ───────────────────────────────────────────────────
void main_window_push(GameData *data) {
    s_data = data;
    init_themes();

    s_window = window_create();
    window_set_background_color(s_window, GColorWhite);
    window_set_window_handlers(s_window, (WindowHandlers){
        .load   = window_load,
        .unload = window_unload,
    });
    window_stack_push(s_window, true);
}

void main_window_pop(void) {
    window_destroy(s_window);
}

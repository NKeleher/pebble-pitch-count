#include "mound.h"
#include "game.h"
#include "haptics.h"
#include "link.h"

// ── The Mound ────────────────────────────────────────────────────────────────
// One huge number: the pitcher's count (innings in softball). Under it the
// limit, drawn as a track the count fills (an arc on round watches) with a
// notch at each rest band, and one plain sentence about what comes next.
//
// Buttons, on every watch:  Up = Ball, Select = Strike, Down = Foul.
//   Long Up = Undo. Long Select = In play. Long Down = menu. Back = exit.
// Touch (Pebble Time 2, Round 2), never the only way: a tap level with a
// button's letter (B, S, F), anywhere across the screen, is that pitch.

// ── Colour: Dugout Relief's tokens, nearest Pebble colours ────────────────────
#define C_PAPER  GColorWhite
#define C_INK    GColorBlack
#define C_FILL   PBL_IF_COLOR_ELSE(GColorMidnightGreen, GColorBlack)    // Relief Green
#define C_WARN   PBL_IF_COLOR_ELSE(GColorWindsorTan, GColorBlack)       // Warning
#define C_ERROR  PBL_IF_COLOR_ELSE(GColorDarkCandyAppleRed, GColorBlack)// Error Red
#define C_MUTED  PBL_IF_COLOR_ELSE(GColorDarkGray, GColorBlack)
#define C_TRACK  PBL_IF_COLOR_ELSE(GColorLightGray, GColorWhite)

#define OUT_PROMPT_MS 2500
// A game left this long is probably over: offer a new one on opening.
#define STALE_GAME_S (6 * 60 * 60)
#define FLASH_MS       300
// A tap counts when it is deliberate: held this long, and barely moved.
#define TAP_MIN_MS 30     // a quick tap is 50-120 ms; shorter is a brush
#define TAP_MAX_MS 800
#define TAP_SLOP   16

typedef enum { TONE_NORMAL, TONE_WARN, TONE_ERROR } Tone;
typedef enum { PROMPT_NONE, PROMPT_OUT, PROMPT_INNING, PROMPT_NEW_GAME } Prompt;
typedef enum { SHAPE_RECT, SHAPE_ROUND_SMALL, SHAPE_ROUND_LARGE } Shape;

typedef struct {
    Shape  shape;
    GRect  bounds;
    int16_t content_w;   // width left of the button column (rect)
    GRect  name, status, count, of, bar, sentence, row;  // row: balls-strikes, outs, inning
    GFont  f_name, f_status, f_of, f_sentence, f_sentence_small, f_row, f_count;
    int16_t ring_inset, ring_thick;   // round: the limit arc
    int16_t glyph_r;                  // round: radius of the button letters
    GPoint center;
    bool   show_row;
} Layout;

static Window  *s_window;
static Layer   *s_canvas;
static Layout   s_l;
static GFont    s_count_font;
static int16_t  s_count_px;          // the count font's size
#if defined(PBL_COLOR)
// Colour screens blend alpha, so the count is drawn from anti-aliased digit
// images instead of the 1-bit font, recoloured through their palettes.
static GBitmap *s_digit[10];
#endif
static bool     s_tinted;            // the backlight carries a warning colour
#if !defined(PBL_ROUND)
static ActionBarLayer *s_action_bar;
static GBitmap *s_icon[3];
#endif
static Prompt   s_prompt;
static AppTimer *s_prompt_timer;
static char     s_notice[24];        // a one-off line ("Nothing to undo")
static AppTimer *s_notice_timer;

#if defined(PBL_TOUCH)
static AppTimer *s_flash_timer;
static int      s_flash_zone = -1;   // the quadrant just tapped, 0..3
static bool     s_touching;
static GPoint   s_touch_start;
static uint32_t s_touch_ms;

static const char *const ZONE_LABEL[3] = { "Ball", "Strike", "Foul" };
static const PitchType ZONE_PITCH[3] = { PITCH_BALL, PITCH_STRIKE, PITCH_FOUL };

static uint32_t now_ms(void) {
    time_t s;
    uint16_t ms;
    time_ms(&s, &ms);
    return (uint32_t)s * 1000 + ms;
}
#endif


static void redraw(void) {
    if (s_canvas) layer_mark_dirty(s_canvas);
}

// ── Layout, from the screen's own bounds ─────────────────────────────────────
// Nothing here is placed for one watch: rows stack by their fonts' heights,
// rectangular watches leave the action bar's width, round ones fit each row
// to the circle's width at its height. Quick View's smaller bounds drop the
// least needed rows first.

static int16_t line_h(GFont f) {
    return graphics_text_layout_get_content_size("Ag", f, GRect(0, 0, 400, 400),
                                                 GTextOverflowModeFill, GTextAlignmentLeft).h;
}

// Gothic draws its glyphs a little below a text box's top.
#define TEXT_TOP(lh) ((lh) / 5)

static void pick_fonts(Layout *l, bool big) {
    bool large_text = preferred_content_size() >= PreferredContentSizeLarge;
    l->f_status = fonts_get_system_font(FONT_KEY_GOTHIC_14_BOLD);
    l->f_count  = s_count_font;
    if (big) {
        l->f_row      = fonts_get_system_font(FONT_KEY_GOTHIC_18_BOLD);
        l->f_name     = fonts_get_system_font(FONT_KEY_GOTHIC_24_BOLD);
        l->f_of       = fonts_get_system_font(FONT_KEY_GOTHIC_18);
        l->f_sentence = fonts_get_system_font(large_text ? FONT_KEY_GOTHIC_28_BOLD : FONT_KEY_GOTHIC_24_BOLD);
        l->f_sentence_small = fonts_get_system_font(FONT_KEY_GOTHIC_18_BOLD);
    } else {
        l->f_row      = fonts_get_system_font(FONT_KEY_GOTHIC_14_BOLD);
        l->f_name     = fonts_get_system_font(FONT_KEY_GOTHIC_18_BOLD);
        l->f_of       = fonts_get_system_font(FONT_KEY_GOTHIC_14);
        l->f_sentence = fonts_get_system_font(large_text ? FONT_KEY_GOTHIC_24_BOLD : FONT_KEY_GOTHIC_18_BOLD);
        l->f_sentence_small = fonts_get_system_font(FONT_KEY_GOTHIC_14_BOLD);
    }
}

#if !defined(PBL_ROUND)
static void layout_rect(Layout *l) {
    int16_t w = l->bounds.size.w, h = l->bounds.size.h;
    int16_t cw = w - ACTION_BAR_WIDTH;
    bool big = w >= 190;
    int16_t pad = big ? 6 : 4;
    pick_fonts(l, big);
    l->shape = SHAPE_RECT;
    l->content_w = cw;
    l->center = GPoint(cw / 2, h / 2);

    int16_t nh = line_h(l->f_name), sh = line_h(l->f_status), oh = line_h(l->f_of);
    int16_t rh = line_h(l->f_row), lh = line_h(l->f_sentence);
    int16_t cap_top = s_count_px / 5, cap = s_count_px * 4 / 5;   // where the digits sit in their box
    int16_t bar_h = big ? 10 : 8;

    // Top: the name, and the link at its right, as wide as its longest word.
    int16_t stw = graphics_text_layout_get_content_size("Connecting", l->f_status, GRect(0, 0, 200, 40),
                                                        GTextOverflowModeFill, GTextAlignmentLeft).w + 4;
    int16_t y = -TEXT_TOP(nh);
    l->name   = GRect(pad, y, cw - pad * 2 - stw - 2, nh + 4);
    l->status = GRect(cw - pad - stw, y + nh - sh - 2, stw, sh + 4);
    y += nh;

    // The count, right under the name.
    int16_t gap = big ? 2 : 4;   // the small screens' name font sits lower in its box
    l->count = GRect(0, y + gap - cap_top, cw, s_count_px + 8);
    y += gap + cap + 2;
    l->of  = GRect(0, y - TEXT_TOP(oh), cw, oh + 4);
    y += oh - TEXT_TOP(oh) + 5;   // the band notches stand 3 px above the bar
    l->bar = GRect(pad + 2, y, cw - pad * 2 - 4, bar_h);
    y += bar_h;

    // The sentence takes the space left above the bottom row; the row goes first.
    int16_t sent_h = lh * 2;
    int16_t row_y = h - rh - 2;
    l->show_row = row_y - y >= sent_h;
    if (!l->show_row) row_y = h;
    if (row_y - y < sent_h) {   // still short: the smaller face
        l->f_sentence = l->f_sentence_small;
        lh = line_h(l->f_sentence);
        sent_h = lh * 2;
    }
    int16_t spare = row_y - y - sent_h;
    if (spare < 0) spare = 0;
    l->sentence = GRect(2, y + spare / 2 - TEXT_TOP(lh) + 2, cw - 4, sent_h + 4);
    l->row = GRect(pad, row_y - TEXT_TOP(rh) - 1, cw - pad * 2, rh + 4);
}
#else
static int16_t isqrt(int32_t v) {
    if (v <= 0) return 0;
    int32_t x = v, y = (x + 1) / 2;
    while (y < x) { x = y; y = (x + v / x) / 2; }
    return (int16_t)x;
}

// Half the circle's width across a band of rows, inside radius r.
static int16_t half_chord(int16_t r, int16_t cy, int16_t top, int16_t bottom) {
    int16_t d = abs(top - cy) > abs(bottom - cy) ? abs(top - cy) : abs(bottom - cy);
    if (top < cy && bottom > cy) d = 0;
    return d >= r ? 0 : isqrt((int32_t)r * r - (int32_t)d * d);
}

// Width a row of glyphs from gy to gy+gh may use: the circle's, and short of
// the button letters where it passes them.
static int16_t fit_width(int16_t r, int16_t cy, int16_t gy, int16_t gh,
                         int16_t glyph_top, int16_t glyph_bottom, int16_t glyph_half) {
    int16_t hw = half_chord(r, cy, gy, gy + gh);
    if (gy + gh > glyph_top && gy < glyph_bottom && hw > glyph_half) hw = glyph_half;
    return hw * 2;
}

static void layout_round(Layout *l) {
    int16_t w = l->bounds.size.w, h = l->bounds.size.h;
    bool big = w >= 240;
    pick_fonts(l, big);
    l->shape = big ? SHAPE_ROUND_LARGE : SHAPE_ROUND_SMALL;
    l->content_w = w;
    l->center = GPoint(w / 2, h / 2);
    int16_t cx = w / 2, cy = h / 2;
    l->ring_inset = big ? 6 : 3;
    l->ring_thick = big ? 14 : 8;
    int16_t inner = w / 2 - l->ring_inset - l->ring_thick;   // the arc's inside edge
    l->glyph_r = inner - (big ? 14 : 9);
    // Between the button letters (60° to 120°), text stops short of them.
    int16_t glyph_top = cy - l->glyph_r / 2 - 12, glyph_bottom = cy + l->glyph_r / 2 + 12;
    int16_t glyph_half = l->glyph_r * 87 / 100 - 5;   // the letters are about 12 px wide

    int16_t nh = line_h(l->f_name), sh = line_h(l->f_status), oh = line_h(l->f_of);
    int16_t rh = line_h(l->f_row), lh = line_h(l->f_sentence);
    int16_t cap_top = s_count_px / 5, cap = s_count_px * 4 / 5;

    // Width a row of glyphs from gy to gy+gh may use.
    #define FIT(gy, gh) fit_width(inner - 2, cy, (gy), (gh), glyph_top, glyph_bottom, glyph_half)

    // Top row (count and outs, about 72 px wide): as high as the arc allows.
    int16_t row_need = big ? 80 : 64;
    int16_t gy = l->ring_inset + l->ring_thick;
    while (FIT(gy, rh * 3 / 4) < row_need && gy < cy) gy++;
    l->row = GRect(cx - row_need / 2 - 10, gy - TEXT_TOP(rh), row_need + 20, rh + 4);
    gy += rh * 3 / 4 + 2;

    l->name = GRect(0, gy - TEXT_TOP(nh), 0, nh + 4);
    int16_t nw = FIT(gy, nh * 3 / 4);
    l->name = GRect(cx - nw / 2, l->name.origin.y, nw, nh + 4);
    gy += nh + 1;

    l->count = GRect(0, gy - cap_top, w, s_count_px + 8);
    gy += cap + 2;

    // Bottom: the link and inning in the arc's gap, as low as the screen allows.
    int16_t status_need = big ? 130 : 100;
    int16_t sy = h - sh;
    while (half_chord(w / 2 - 2, cy, sy, sy + sh * 3 / 4) * 2 < status_need && sy > cy) sy--;
    l->status = GRect(cx - status_need / 2, sy - TEXT_TOP(sh), status_need, sh + 4);

    int16_t ow = FIT(gy, oh * 3 / 4);
    l->of = GRect(cx - ow / 2, gy - TEXT_TOP(oh), ow, oh + 4);
    gy += oh * 3 / 4 + 2;

    // The sentence: what's left between "of 85" and the status.
    int16_t room = sy - 2 - gy;
    if (room < lh * 2) {
        l->f_sentence = l->f_sentence_small;
        lh = line_h(l->f_sentence);
    }
    int16_t top = gy + (room - lh * 2 > 0 ? (room - lh * 2) / 2 : 0);
    int16_t sw = FIT(top, lh * 2 - TEXT_TOP(lh));
    l->sentence = GRect(cx - sw / 2, top - TEXT_TOP(lh), sw, lh * 2 + 4);
    l->show_row = true;
    #undef FIT
}
#endif

static void build_layout(GRect bounds) {
    memset(&s_l, 0, sizeof(s_l));
    s_l.bounds = bounds;
#if defined(PBL_ROUND)
    layout_round(&s_l);
#else
    layout_rect(&s_l);
#endif
}

// ── What to say ──────────────────────────────────────────────────────────────
static void plural(char *buf, size_t n, int v, const char *one, const char *many) {
    snprintf(buf, n, "%d %s", v, v == 1 ? one : many);
}

// Dugout Relief's words: "1 rest day", "2 rest days", "no rest day".
static void rest_words(char *buf, size_t n, uint8_t days) {
    if (days == 0) snprintf(buf, n, "no rest day");
    else plural(buf, n, days, "rest day", "rest days");
}

// Two short lines and how loud to say them. `tight`: the shorter wording,
// for a line that doesn't fit.
static Tone sentence(char *a, size_t an, char *b, size_t bn, bool tight) {
    const char *finish = tight ? "Finish batter" : "Finish the batter";
    const Play *p = game_play();
    const Pitcher *pr = game_pitcher();
    a[0] = b[0] = '\0';
    if (p->batting) {
        snprintf(a, an, "We're batting");
        snprintf(b, bn, "Select: we field");
        return TONE_NORMAL;
    }
    if (!link_heard()) {
        snprintf(a, an, "Open Dugout Relief");
        snprintf(b, bn, "for limits");
        return TONE_NORMAL;
    }
    if (pr->sport == SPORT_SOFTBALL) {
        int left = (int)pr->limit - p->innings_pitched;
        if (left <= 0) {
            snprintf(a, an, "At the limit");
            snprintf(b, bn, "Finish the inning");
            return TONE_ERROR;
        }
        plural(a, an, left, "inning left", "innings left");
        return left == 1 ? TONE_WARN : TONE_NORMAL;
    }
    if (p->count >= pr->limit) {
        snprintf(a, an, "At the limit");
        snprintf(b, bn, "%s", p->batter_open ? finish : "Change pitchers");
        return TONE_ERROR;
    }
    if (game_band_crossed_mid_batter()) {
        // Little League: the batter can be finished, and rest goes by the
        // count when they came up.
        char rest[16];
        rest_words(rest, sizeof(rest), game_rest_days(p->batter_first));
        snprintf(a, an, "%s", finish);
        snprintf(b, bn, "Still %s", rest);
        return TONE_WARN;
    }
    uint8_t days = 0;
    uint16_t band = game_next_band(p->count, &days);
    int to_band = band ? band - p->count : 0;
    int to_limit = pr->limit - p->count;
    if (band && to_band < to_limit) {
        char rest[16];
        rest_words(rest, sizeof(rest), days);
        snprintf(a, an, "%d to %s", to_band, rest);
        return to_band <= 2 ? TONE_WARN : TONE_NORMAL;
    }
    snprintf(a, an, "%d to the limit", to_limit);
    return to_limit <= 2 ? TONE_WARN : TONE_NORMAL;
}

// The link to Dugout Relief, in a word or two. Not "sync": in Dugout Relief
// that's the account feature.
static void status_words(char *buf, size_t n) {
    switch (link_state()) {
    case LINK_OFFLINE:
        snprintf(buf, n, "No signal");   // how many are waiting shows under the count
        return;
    case LINK_WAITING:
        snprintf(buf, n, link_heard() ? "Connecting" : "Not linked");
        return;
    default:
        break;
    }
    if (link_waiting()) snprintf(buf, n, "Sending");
    else if (quiet_time_is_active()) snprintf(buf, n, "Quiet Time");
    else snprintf(buf, n, "Up to date");
}

static void age_words(char *buf, size_t n, int32_t s) {
    if (s < 60) snprintf(buf, n, "just now");
    else if (s < 3600) snprintf(buf, n, "%ldm ago", (long)(s / 60));
    else snprintf(buf, n, "%ldh ago", (long)(s / 3600));
}

// What hasn't reached Dugout Relief: "3 waiting, last sent 4m ago". Said when
// the link is down, or a change has been on its way for a minute. Returns
// false when there's nothing to say.
static bool waiting_words(char *full, size_t fn, char *mid, size_t mn, char *shorter, size_t sn) {
    if (!link_waiting()) return false;
    uint16_t sent;
    int32_t age;
    bool known = link_app_count(&sent, &age);
    if (link_state() != LINK_OFFLINE && (!known || age < 60)) return false;
    int behind = (int)game_play()->count - (known ? sent : 0);
    if (behind > 0) snprintf(shorter, sn, "%d waiting", behind);
    else snprintf(shorter, sn, "Changes waiting");   // an undo, an inning
    if (known && age >= 60) {
        char ago[12];
        age_words(ago, sizeof(ago), age);
        snprintf(full, fn, "%s, last sent %s", shorter, ago);
        snprintf(mid, mn, "%s, %s", shorter, ago);
    } else {
        snprintf(full, fn, "%s", shorter);
        snprintf(mid, mn, "%s", shorter);
    }
    return true;
}

static GColor __attribute__((unused)) tone_color(Tone t) {
    return t == TONE_ERROR ? C_ERROR : t == TONE_WARN ? C_WARN : C_FILL;
}

// ── Drawing ──────────────────────────────────────────────────────────────────
static void text(GContext *ctx, const char *s, GFont f, GRect r, GTextAlignment a, GColor c) {
    graphics_context_set_text_color(ctx, c);
    graphics_draw_text(ctx, s, f, r, GTextOverflowModeTrailingEllipsis, a, NULL);
}

// Balls-strikes, then three out dots: filled or outlined, so it reads on any screen.
static void draw_row(GContext *ctx, GColor ink, GColor paper, GTextAlignment align) {
    const Play *p = game_play();
    GRect r = s_l.row;
    char bs[8], inn[16];
    snprintf(bs, sizeof(bs), "%d-%d", p->balls, p->strikes);
    snprintf(inn, sizeof(inn), s_l.shape == SHAPE_RECT && s_l.bounds.size.w >= 190 ? "Inning %d" : "Inn %d", p->inning);
    int dot_r = s_l.bounds.size.w >= 190 ? 4 : 3;
    int gap = dot_r * 2 + 4;
    GSize bs_size = graphics_text_layout_get_content_size(bs, s_l.f_row, r, GTextOverflowModeFill, GTextAlignmentLeft);
    int dots_w = gap * 3 - 4;
    int x;
    if (align == GTextAlignmentCenter) {   // round: just the count and outs
        int total = bs_size.w + 8 + dots_w;
        x = r.origin.x + (r.size.w - total) / 2;
    } else {
        x = r.origin.x;
        text(ctx, inn, s_l.f_row, r, GTextAlignmentRight, ink);
    }
    text(ctx, bs, s_l.f_row, GRect(x, r.origin.y, bs_size.w + 4, r.size.h), GTextAlignmentLeft, ink);
    x += bs_size.w + 8;
    int cy = r.origin.y + r.size.h / 2 + 2;
    for (int i = 0; i < 3; i++) {
        GPoint c = GPoint(x + dot_r + i * gap, cy);
        graphics_context_set_stroke_color(ctx, ink);
        graphics_context_set_fill_color(ctx, ink);
        if (i < p->outs) graphics_fill_circle(ctx, c, dot_r);
        else graphics_draw_circle(ctx, c, dot_r);
    }
    (void)paper;
}

static void draw_bar(GContext *ctx, Tone tone, GColor ink) {
    const Play *p = game_play();
    const Pitcher *pr = game_pitcher();
    GRect r = s_l.bar;
    graphics_context_set_fill_color(ctx, C_TRACK);
    graphics_fill_rect(ctx, r, 0, GCornerNone);
#if defined(PBL_BW)
    graphics_context_set_stroke_color(ctx, ink);
    graphics_draw_rect(ctx, r);
#endif
    if (!pr->limit) return;
    uint16_t v = game_headline();
    int fill = v >= pr->limit ? r.size.w : r.size.w * v / pr->limit;
    graphics_context_set_fill_color(ctx, PBL_IF_COLOR_ELSE(tone_color(tone), ink));
    graphics_fill_rect(ctx, GRect(r.origin.x, r.origin.y, fill, r.size.h), 0, GCornerNone);
    if (pr->sport != SPORT_BASEBALL) return;
    // A notch at each rest band, standing proud of the track.
    graphics_context_set_fill_color(ctx, ink);
    for (int i = 0; i < pr->bands; i++) {
        if (pr->band_pitch[i] >= pr->limit) continue;
        int x = r.origin.x + r.size.w * pr->band_pitch[i] / pr->limit;
        graphics_fill_rect(ctx, GRect(x - 1, r.origin.y - 3, 2, r.size.h + 6), 0, GCornerNone);
    }
    (void)p;
}

#define ARC_START 210
#define ARC_SWEEP 300

static void draw_arc(GContext *ctx, Tone tone, GColor ink) {
    const Pitcher *pr = game_pitcher();
    GRect ring = grect_inset(s_l.bounds, GEdgeInsets(s_l.ring_inset));
    graphics_context_set_fill_color(ctx, C_TRACK);
    graphics_fill_radial(ctx, ring, GOvalScaleModeFitCircle, s_l.ring_thick,
                         DEG_TO_TRIGANGLE(ARC_START), DEG_TO_TRIGANGLE(ARC_START + ARC_SWEEP));
#if defined(PBL_BW)
    graphics_context_set_stroke_color(ctx, ink);
    graphics_draw_arc(ctx, ring, GOvalScaleModeFitCircle,
                      DEG_TO_TRIGANGLE(ARC_START), DEG_TO_TRIGANGLE(ARC_START + ARC_SWEEP));
#endif
    if (!pr->limit) return;
    uint16_t v = game_headline();
    int sweep = v >= pr->limit ? ARC_SWEEP : ARC_SWEEP * v / pr->limit;
    if (sweep > 0) {
        graphics_context_set_fill_color(ctx, PBL_IF_COLOR_ELSE(tone_color(tone), ink));
        graphics_fill_radial(ctx, ring, GOvalScaleModeFitCircle, s_l.ring_thick,
                             DEG_TO_TRIGANGLE(ARC_START), DEG_TO_TRIGANGLE(ARC_START + sweep));
    }
    if (pr->sport != SPORT_BASEBALL) return;
    GRect outer = grect_inset(s_l.bounds, GEdgeInsets(s_l.ring_inset - 2));
    GRect inner = grect_inset(s_l.bounds, GEdgeInsets(s_l.ring_inset + s_l.ring_thick + 1));
    graphics_context_set_stroke_color(ctx, ink);
    graphics_context_set_stroke_width(ctx, 3);
    for (int i = 0; i < pr->bands; i++) {
        if (pr->band_pitch[i] >= pr->limit) continue;
        int32_t a = DEG_TO_TRIGANGLE(ARC_START + ARC_SWEEP * pr->band_pitch[i] / pr->limit);
        graphics_draw_line(ctx, gpoint_from_polar(outer, GOvalScaleModeFitCircle, a),
                           gpoint_from_polar(inner, GOvalScaleModeFitCircle, a));
    }
    graphics_context_set_stroke_width(ctx, 1);
}

// Round watches: the button letters inside the ring beside the buttons.
// Rectangular watches have a real action bar instead.
static void draw_buttons(GContext *ctx) {
#if defined(PBL_ROUND)
    static const char *const LETTER[3] = { "B", "S", "F" };
    GFont f = fonts_get_system_font(s_l.bounds.size.w >= 240 ? FONT_KEY_GOTHIC_24_BOLD : FONT_KEY_GOTHIC_18_BOLD);
    int fh = s_l.bounds.size.w >= 240 ? 24 : 18;
    static const int DEG[3] = { 60, 90, 120 };
    GRect r = grect_inset(s_l.bounds, GEdgeInsets(s_l.bounds.size.w / 2 - s_l.glyph_r));
    for (int i = 0; i < 3; i++) {
        GPoint c = gpoint_from_polar(r, GOvalScaleModeFitCircle, DEG_TO_TRIGANGLE(DEG[i]));
        text(ctx, LETTER[i], f, GRect(c.x - 10, c.y - fh / 2 - 5, 20, fh + 6), GTextAlignmentCenter, C_MUTED);
    }
#else
    (void)ctx;
#endif
}

#if defined(PBL_TOUCH)
// Where button letter z (0 B, 1 S, 2 F) sits: thirds of the action bar on
// rectangular watches, the arc beside the buttons on round ones.
static GPoint letter_at(int z) {
    if (s_l.shape == SHAPE_RECT) {
        int16_t h = s_l.bounds.size.h;
        return GPoint(s_l.content_w + ACTION_BAR_WIDTH / 2, h / 2 + (z - 1) * h * 24 / 100);   // as ActionBarLayer places them
    }
    return GPoint(s_l.center.x + s_l.glyph_r * 87 / 100, s_l.center.y + (z - 1) * s_l.glyph_r / 2);
}

static bool touch_on(void) {
    return link_tap_to_count() && touch_service_is_enabled();
}

// No standing labels: the B, S and F letters are the targets. The tapped band
// says what it counted, beside its letter, for a moment.
static void draw_zones(GContext *ctx, GColor ink, GColor paper) {
    if (!touch_on() || s_flash_zone < 0) return;
    int z = s_flash_zone;
    GFont f = fonts_get_system_font(FONT_KEY_GOTHIC_18_BOLD);
    GPoint l = letter_at(z);
    int16_t right = s_l.shape == SHAPE_RECT ? s_l.content_w - 4 : l.x - 12;
    GRect r = GRect(right - 64, l.y - 13, 64, 26);
    graphics_context_set_fill_color(ctx, ink);
    graphics_fill_rect(ctx, r, 6, GCornersAll);
    text(ctx, ZONE_LABEL[z], f, GRect(r.origin.x, r.origin.y, r.size.w, r.size.h), GTextAlignmentCenter, paper);
}
#endif

// A passing word ("Nothing to undo"), over the sentence for two seconds.
static void draw_notice(GContext *ctx, GColor ink, GColor paper) {
    if (!s_notice[0] || s_prompt != PROMPT_NONE) return;
    GRect r = s_l.sentence;
    int h = s_l.bounds.size.w >= 190 ? 30 : 24;
    r = GRect(r.origin.x, r.origin.y + (r.size.h - h) / 2, r.size.w, h);
    graphics_context_set_fill_color(ctx, ink);
    graphics_fill_rect(ctx, r, 6, GCornersAll);
    text(ctx, s_notice, s_l.f_sentence_small, GRect(r.origin.x, r.origin.y + (h >= 30 ? 1 : -1), r.size.w, h),
         GTextAlignmentCenter, paper);
}

static void draw_prompt(GContext *ctx, GColor ink, GColor paper) {
    if (s_prompt == PROMPT_NONE) return;
    const char *a = s_prompt == PROMPT_OUT ? "Out on the play?"
                  : s_prompt == PROMPT_INNING ? "Three outs" : "New game?";
    const char *b = s_prompt == PROMPT_OUT ? "Select: out"
                  : s_prompt == PROMPT_INNING ? "Select: we bat" : "Select: new game";
    GRect r = s_l.sentence;
    if (s_l.shape != SHAPE_RECT) {
        // On round watches the box also covers "of 85", which would peek out above it.
        int16_t top = s_l.of.origin.y + 2;
        r = GRect(r.origin.x - 6, top, r.size.w + 12, r.origin.y + r.size.h - top);
    }
    graphics_context_set_fill_color(ctx, ink);
    graphics_fill_rect(ctx, r, 6, GCornersAll);
    int lh = r.size.h / 2;
    GFont af = s_l.f_sentence;
    if (graphics_text_layout_get_content_size(a, af, GRect(0, 0, 400, 40), GTextOverflowModeFill,
                                              GTextAlignmentLeft).w > r.size.w - 4) {
        af = s_l.f_sentence_small;
    }
    text(ctx, a, af, GRect(r.origin.x, r.origin.y - 3, r.size.w, lh + 6), GTextAlignmentCenter, paper);
    text(ctx, b, s_l.f_status, GRect(r.origin.x, r.origin.y + lh + 4, r.size.w, lh), GTextAlignmentCenter, paper);
}

// ── The count ────────────────────────────────────────────────────────────────
static void draw_count(GContext *ctx, const char *num, GColor color) {
#if defined(PBL_COLOR)
    if (s_digit[0]) {
        int16_t gap = s_count_px / 22, total = 0;
        for (const char *c = num; *c; c++) total += gbitmap_get_bounds(s_digit[*c - '0']).size.w + gap;
        total -= gap;
        int16_t x = s_l.count.origin.x + (s_l.count.size.w - total) / 2;
        int16_t y = s_l.count.origin.y + s_count_px / 5;
        graphics_context_set_compositing_mode(ctx, GCompOpSet);
        for (const char *c = num; *c; c++) {
            GBitmap *b = s_digit[*c - '0'];
            GColor *pal = gbitmap_get_palette(b);
            int n = gbitmap_get_format(b) == GBitmapFormat1BitPalette ? 2
                  : gbitmap_get_format(b) == GBitmapFormat2BitPalette ? 4
                  : gbitmap_get_format(b) == GBitmapFormat4BitPalette ? 16 : 0;
            for (int i = 0; i < n; i++) pal[i].argb = (pal[i].argb & 0xC0) | (color.argb & 0x3F);
            GSize sz = gbitmap_get_bounds(b).size;
            graphics_draw_bitmap_in_rect(ctx, b, GRect(x, y, sz.w, sz.h));
            x += sz.w + gap;
        }
        graphics_context_set_compositing_mode(ctx, GCompOpAssign);
        return;
    }
#endif
    text(ctx, num, s_l.f_count, s_l.count, GTextAlignmentCenter, color);
}

// Warnings light the screen, tinted where the backlight has colour (Pebble
// Time 2), so a glance in the sun reads them. Back to white once they pass.
static void light_warning(GColor tint) {
    (void)light_set_color(tint);   // a no-op macro on watches without a colour LED
    light_enable_interaction();
    s_tinted = true;
}

static void light_calm(void) {
    if (!s_tinted) return;
    (void)light_set_color(GColorWhite);
    s_tinted = false;
}

static void canvas_update(Layer *layer, GContext *ctx) {
    const Pitcher *pr = game_pitcher();
    char line_a[28], line_b[28];
    Tone tone = sentence(line_a, sizeof(line_a), line_b, sizeof(line_b), false);

    // Black and white: the whole screen turns over at the limit, and only then.
    GColor paper = C_PAPER, ink = C_INK;
#if defined(PBL_BW)
    if (tone == TONE_ERROR) { paper = GColorBlack; ink = GColorWhite; }
#endif
    graphics_context_set_fill_color(ctx, paper);
    graphics_fill_rect(ctx, s_l.bounds, 0, GCornerNone);

    if (s_l.shape == SHAPE_RECT) draw_bar(ctx, tone, ink);
    else draw_arc(ctx, tone, ink);
    draw_buttons(ctx);

    // Name, and the link in words.
    const char *name = pr->name[0] ? pr->name : (pr->number ? "New pitcher" : "Pitcher");
    GTextAlignment top_align = s_l.shape == SHAPE_RECT ? GTextAlignmentLeft : GTextAlignmentCenter;
    GRect name_r = s_l.name;
    char words[24], status[40];
    status_words(words, sizeof(words));
    if (s_l.shape != SHAPE_RECT) {   // round: the inning shares the bottom gap
        snprintf(status, sizeof(status), "Inn %d \u00b7 %s", game_play()->inning, words);
    } else {
        snprintf(status, sizeof(status), "%s", words);
    }
    GRect status_r = s_l.status;
    if (s_l.shape == SHAPE_RECT) {
        int16_t sw = graphics_text_layout_get_content_size(status, s_l.f_status, GRect(0, 0, 200, 40),
                                                           GTextOverflowModeFill, GTextAlignmentLeft).w + 2;
        int16_t right = status_r.origin.x + status_r.size.w;
        status_r = GRect(right - sw, status_r.origin.y, sw, status_r.size.h);
        name_r.size.w = status_r.origin.x - name_r.origin.x - 4;
        // All well and no room: the name wins. Trouble always shows.
        if (link_state() == LINK_OK && !link_waiting() &&
            graphics_text_layout_get_content_size(name, s_l.f_row, GRect(0, 0, 400, 40), GTextOverflowModeFill,
                                                  GTextAlignmentLeft).w > name_r.size.w) {
            status[0] = '\0';
            name_r.size.w = s_l.status.origin.x + s_l.status.size.w - name_r.origin.x;
        }
    }
    // A name that won't fit beside the status steps down a size before it's cut.
    GFont nf = s_l.f_name;
    if (graphics_text_layout_get_content_size(name, nf, GRect(0, 0, 400, 40), GTextOverflowModeFill,
                                              GTextAlignmentLeft).w > name_r.size.w) {
        nf = s_l.f_row;
        name_r.origin.y += 3;
    }
    text(ctx, name, nf, name_r, top_align, ink);
    text(ctx, status, s_l.f_status, status_r,
         s_l.shape == SHAPE_RECT ? GTextAlignmentRight : GTextAlignmentCenter, ink);

    // The count.
    char num[6];
    snprintf(num, sizeof(num), "%u", game_headline());
    GColor count_color = PBL_IF_COLOR_ELSE(tone == TONE_ERROR ? C_ERROR : game_play()->batting ? C_MUTED : ink, ink);
    draw_count(ctx, num, count_color);

    // "of 85", and what Dugout Relief has when it's behind.
    {
        char of[20] = "", full[56], mid[48], shorter[32], line[80];
        if (link_heard()) {
            if (pr->sport == SPORT_SOFTBALL) snprintf(of, sizeof(of), "of %u innings", pr->limit);
            else snprintf(of, sizeof(of), "of %u", pr->limit);
        }
        GRect r = s_l.of;
        GColor c = ink;
        if (waiting_words(full, sizeof(full), mid, sizeof(mid), shorter, sizeof(shorter))) {
            // How old it is matters more than "of 85", which the bar also shows.
            const char *tries[5][2] = { { of, full }, { "", full }, { "", mid }, { of, shorter }, { "", shorter } };
            GRect one = GRect(0, 0, 400, 40);
            for (int i = 0; i < 5; i++) {
                if (tries[i][0][0]) snprintf(line, sizeof(line), "%s \u00b7 %s", tries[i][0], tries[i][1]);
                else snprintf(line, sizeof(line), "%s", tries[i][1]);
                if (graphics_text_layout_get_content_size(line, s_l.f_of, one, GTextOverflowModeFill, GTextAlignmentLeft).w <= r.size.w) break;
            }
            if (link_state() == LINK_OFFLINE) c = PBL_IF_COLOR_ELSE(C_WARN, ink);
        } else {
            snprintf(line, sizeof(line), "%s", of);
        }
        if (line[0]) text(ctx, line, s_l.f_of, r, GTextAlignmentCenter, c);
    }

    // The sentence: what comes next, in Warning or Error when it matters.
    GColor sc = tone == TONE_NORMAL ? ink : PBL_IF_COLOR_ELSE(tone_color(tone), ink);
    GRect sr = s_l.sentence;
    int lh = sr.size.h / 2;
    GFont sf = s_l.f_sentence;
    GRect one = GRect(0, 0, 400, 40);
    if (graphics_text_layout_get_content_size(line_a, sf, one, GTextOverflowModeFill, GTextAlignmentLeft).w > sr.size.w ||
        graphics_text_layout_get_content_size(line_b, sf, one, GTextOverflowModeFill, GTextAlignmentLeft).w > sr.size.w) {
        sf = s_l.f_sentence_small;
    }
    // Still too wide: the shorter wording, then carry words down a line.
    if (graphics_text_layout_get_content_size(line_a, sf, one, GTextOverflowModeFill, GTextAlignmentLeft).w > sr.size.w ||
        graphics_text_layout_get_content_size(line_b, sf, one, GTextOverflowModeFill, GTextAlignmentLeft).w > sr.size.w) {
        sentence(line_a, sizeof(line_a), line_b, sizeof(line_b), true);
    }
    int16_t aw = graphics_text_layout_get_content_size(line_a, sf, one, GTextOverflowModeFill, GTextAlignmentLeft).w;
    for (char *sp = strrchr(line_a, ' '); aw > sr.size.w && sp; sp = strrchr(line_a, ' ')) {
        char moved[56];
        snprintf(moved, sizeof(moved), "%s%s%s", sp + 1, line_b[0] ? " " : "", line_b);
        if (graphics_text_layout_get_content_size(moved, sf, one, GTextOverflowModeFill, GTextAlignmentLeft).w > sr.size.w) break;
        snprintf(line_b, sizeof(line_b), "%.27s", moved);
        *sp = '\0';
        aw = graphics_text_layout_get_content_size(line_a, sf, one, GTextOverflowModeFill, GTextAlignmentLeft).w;
    }
    if (line_b[0]) {
        text(ctx, line_a, sf, GRect(sr.origin.x, sr.origin.y, sr.size.w, lh + 4), GTextAlignmentCenter, sc);
        text(ctx, line_b, sf, GRect(sr.origin.x, sr.origin.y + lh - 2, sr.size.w, lh + 4), GTextAlignmentCenter, sc);
    } else {
        text(ctx, line_a, sf, GRect(sr.origin.x, sr.origin.y + lh / 2 - 2, sr.size.w, lh + 4), GTextAlignmentCenter, sc);
    }

    if (s_l.show_row) {
        draw_row(ctx, ink, paper, s_l.shape == SHAPE_RECT ? GTextAlignmentLeft : GTextAlignmentCenter);
    }
#if defined(PBL_TOUCH)
    draw_zones(ctx, ink, paper);
#endif
    draw_notice(ctx, ink, paper);
    draw_prompt(ctx, ink, paper);
}

// ── Prompts and notices ──────────────────────────────────────────────────────
static void clear_prompt(void) {
    if (s_prompt_timer) {
        app_timer_cancel(s_prompt_timer);
        s_prompt_timer = NULL;
    }
    s_prompt = PROMPT_NONE;
}

static void prompt_timeout(void *ctx) {
    s_prompt_timer = NULL;
    if (s_prompt == PROMPT_OUT) s_prompt = PROMPT_NONE;   // no answer: not an out
    redraw();
}

static void show_prompt(Prompt p) {
    clear_prompt();
    s_prompt = p;
    if (p == PROMPT_OUT) s_prompt_timer = app_timer_register(OUT_PROMPT_MS, prompt_timeout, NULL);
    redraw();
}

static void notice_timeout(void *ctx) {
    s_notice_timer = NULL;
    s_notice[0] = '\0';
    redraw();
}

static void notice(const char *msg) {
    snprintf(s_notice, sizeof(s_notice), "%s", msg);
    if (s_notice_timer) app_timer_cancel(s_notice_timer);
    s_notice_timer = app_timer_register(2000, notice_timeout, NULL);
    redraw();
}

// ── Actions ──────────────────────────────────────────────────────────────────
static void after_events(int ev) {
    if (ev & EV_THREE_OUTS) show_prompt(PROMPT_INNING);
    else if (ev & EV_ASK_OUT) show_prompt(PROMPT_OUT);
}

static void batting_notice(void) {
    notice("Not counted");
}

static void pitch(PitchType type) {
    if (game_play()->batting) {
        batting_notice();
        return;
    }
    const Pitcher *pr = game_pitcher();
    uint16_t before = game_headline();
    uint16_t count_before = game_play()->count;
    int ev = game_pitch(type);
    const Play *p = game_play();

    bool warned = false;
    if (pr->limit && pr->sport == SPORT_SOFTBALL) {
        uint16_t now = game_headline();
        if (now != before && now >= pr->limit) { haptics_limit(); light_warning(GColorRed); warned = true; }
        else if (now != before && pr->limit - now == 1) { haptics_near_band(); warned = true; }
    } else if (pr->limit) {
        if (count_before < pr->limit && p->count >= pr->limit) {
            haptics_limit();
            light_warning(GColorRed);
            warned = true;
        } else {
            for (int i = 0; i < pr->bands; i++) {
                if (count_before < pr->band_pitch[i] && pr->band_pitch[i] <= p->count) warned = true;
            }
            if (warned) {
                haptics_band();
                light_warning(GColorOrange);
            } else {
                uint16_t band = game_next_band(p->count, NULL);
                uint16_t next = band && band < pr->limit ? band : pr->limit;
                if (next - p->count == 2) {
                    haptics_near_band();
                    warned = true;
                }
            }
        }
    }
    if (!warned) {
        haptics_tick(type);
        if (p->count < pr->limit || !pr->limit) light_calm();
    }
    after_events(ev);
    link_changed();
    redraw();
}

static void undo(void) {
    if (!game_undo()) {
        notice("Nothing to undo");
        return;
    }
    clear_prompt();
    haptics_undo();
    link_changed();
    redraw();
}

static void take_off_one(void) {
    if (!game_minus_one()) {
        notice("Count is 0");
        return;
    }
    clear_prompt();
    haptics_undo();
    link_changed();
    redraw();
}

static void end_fielding(void) {
    clear_prompt();
    game_end_fielding();
    link_changed();
    redraw();
}

static void take_field(void) {
    clear_prompt();
    game_take_field();
    link_changed();
    redraw();
}

static void new_game(void) {
    clear_prompt();
    game_new_game();
    link_changed();
    redraw();
}

static void out_no_pitch(void) {
    if (game_play()->batting) {
        batting_notice();
        return;
    }
    int ev = game_out();
    haptics_tick(PITCH_FOUL);
    after_events(ev);
    redraw();
}

enum { MENU_END_FIELDING, MENU_TAKE_FIELD, MENU_HIT_BY_PITCH, MENU_OUT, MENU_MINUS_ONE, MENU_NEW_PITCHER, MENU_NEW_GAME };

static void menu_action(ActionMenu *menu, const ActionMenuItem *item, void *ctx) {
    switch ((int)action_menu_item_get_action_data(item)) {
    case MENU_END_FIELDING: end_fielding(); break;
    case MENU_TAKE_FIELD:   take_field(); break;
    case MENU_HIT_BY_PITCH: clear_prompt(); pitch(PITCH_HIT_BY_PITCH); break;
    case MENU_OUT:          clear_prompt(); out_no_pitch(); break;
    case MENU_MINUS_ONE:    take_off_one(); break;
    case MENU_NEW_PITCHER:
        clear_prompt();
        game_new_pitcher();
        link_changed();
        break;
    case MENU_NEW_GAME:     show_prompt(PROMPT_NEW_GAME); break;
    }
    redraw();
}

static void menu_closed(ActionMenu *menu, const ActionMenuItem *performed, void *ctx) {
    action_menu_hierarchy_destroy(action_menu_get_root_level(menu), NULL, NULL);
}

static void open_menu(void) {
    ActionMenuLevel *root = action_menu_level_create(6);
    if (game_play()->batting) {
        action_menu_level_add_action(root, "Take the field", menu_action, (void *)MENU_TAKE_FIELD);
    } else {
        action_menu_level_add_action(root, "We're batting", menu_action, (void *)MENU_END_FIELDING);
        action_menu_level_add_action(root, "Hit by pitch", menu_action, (void *)MENU_HIT_BY_PITCH);
        action_menu_level_add_action(root, "Out, no pitch", menu_action, (void *)MENU_OUT);
    }
    action_menu_level_add_action(root, "Take off 1 pitch", menu_action, (void *)MENU_MINUS_ONE);
    action_menu_level_add_action(root, "New pitcher", menu_action, (void *)MENU_NEW_PITCHER);
    action_menu_level_add_action(root, "New game", menu_action, (void *)MENU_NEW_GAME);
    ActionMenuConfig config = {
        .root_level = root,
        .colors = { .background = C_FILL, .foreground = GColorWhite },
        .did_close = menu_closed,
        .align = ActionMenuAlignCenter,
    };
    action_menu_open(&config);
}

// ── Buttons ──────────────────────────────────────────────────────────────────
// Three outs and New game? wait for an answer: only Select and Back (not yet).
static bool blocked_by_inning_prompt(void) {
    return s_prompt == PROMPT_INNING || s_prompt == PROMPT_NEW_GAME;
}

static void up_click(ClickRecognizerRef r, void *ctx) {
    haptics_acknowledge();
    if (blocked_by_inning_prompt()) return;
    clear_prompt();
    pitch(PITCH_BALL);
}

static void select_click(ClickRecognizerRef r, void *ctx) {
    haptics_acknowledge();
    if (s_prompt == PROMPT_OUT) {
        clear_prompt();
        out_no_pitch();
        link_changed();
        return;
    }
    if (s_prompt == PROMPT_INNING) {
        end_fielding();
        return;
    }
    if (s_prompt == PROMPT_NEW_GAME) {
        new_game();
        return;
    }
    if (game_play()->batting) {
        take_field();
        return;
    }
    pitch(PITCH_STRIKE);
}

static void down_click(ClickRecognizerRef r, void *ctx) {
    haptics_acknowledge();
    if (blocked_by_inning_prompt()) return;
    clear_prompt();
    pitch(PITCH_FOUL);
}

static void up_long(ClickRecognizerRef r, void *ctx) {
    haptics_acknowledge();
    undo();
}

static void select_long(ClickRecognizerRef r, void *ctx) {
    haptics_acknowledge();
    if (blocked_by_inning_prompt()) return;
    clear_prompt();
    pitch(PITCH_IN_PLAY);
}

static void down_long(ClickRecognizerRef r, void *ctx) {
    haptics_acknowledge();
    open_menu();
}

static void back_click(ClickRecognizerRef r, void *ctx) {
    haptics_acknowledge();
    if (s_prompt != PROMPT_NONE) {   // "not yet"
        clear_prompt();
        redraw();
        return;
    }
    window_stack_pop(true);   // everything is saved as it happens
}

static void click_config(void *ctx) {
    window_single_click_subscribe(BUTTON_ID_UP, up_click);
    window_single_click_subscribe(BUTTON_ID_SELECT, select_click);
    window_single_click_subscribe(BUTTON_ID_DOWN, down_click);
    window_single_click_subscribe(BUTTON_ID_BACK, back_click);
    window_long_click_subscribe(BUTTON_ID_UP, 500, up_long, NULL);
    window_long_click_subscribe(BUTTON_ID_SELECT, 500, select_long, NULL);
    window_long_click_subscribe(BUTTON_ID_DOWN, 500, down_long, NULL);
}

// ── Touch ────────────────────────────────────────────────────────────────────
#if defined(PBL_TOUCH)
static void flash_done(void *ctx) {
    s_flash_timer = NULL;
    s_flash_zone = -1;
    redraw();
}

// The band a point is in (0 Ball, 1 Strike, 2 Foul): the full width, split
// halfway between the letters, so a tap on or beside a letter is that pitch.
static int zone_at(GPoint p) {
    int16_t ab = (letter_at(0).y + letter_at(1).y) / 2, bc = (letter_at(1).y + letter_at(2).y) / 2;
    if (s_l.shape != SHAPE_RECT) {
        int dx = p.x - s_l.center.x, dy = p.y - s_l.center.y;
        int r = s_l.bounds.size.w / 2 - 2;
        if (dx * dx + dy * dy > r * r) return -1;   // off the glass's edge
    }
    return p.y < ab ? 0 : p.y < bc ? 1 : 2;
}

static void touch_handler(const TouchEvent *e, void *ctx) {
    // Not under the menu, and not in a pocket during our at-bats.
    if (e->non_navigational || !touch_on() || window_stack_get_top_window() != s_window || game_play()->batting) {
        s_touching = false;
        return;
    }
    GPoint at = GPoint(e->x, e->y);
    switch (e->type) {
    case TouchEvent_Touchdown:
        // A tap on a dark screen (a notification took the light, say) only
        // wakes it; it never counts.
        if (!light_is_on()) {
            light_enable(true);
            s_touching = false;
            break;
        }
        s_touching = true;
        s_touch_start = at;
        s_touch_ms = now_ms();
        break;
    case TouchEvent_PositionUpdate:
        if (s_touching && (abs(at.x - s_touch_start.x) > TAP_SLOP || abs(at.y - s_touch_start.y) > TAP_SLOP)) {
            s_touching = false;   // a drag or a brush, not a tap
        }
        break;
    case TouchEvent_Liftoff: {
        if (!s_touching) break;
        s_touching = false;
        uint32_t held = now_ms() - s_touch_ms;
        if (held < TAP_MIN_MS || held > TAP_MAX_MS) break;
        if (abs(at.x - s_touch_start.x) > TAP_SLOP || abs(at.y - s_touch_start.y) > TAP_SLOP) break;
        int z = zone_at(s_touch_start);
        if (z < 0) break;
        haptics_acknowledge();
        if (blocked_by_inning_prompt() || game_play()->batting) break;
        clear_prompt();
        s_flash_zone = z;
        if (s_flash_timer) app_timer_cancel(s_flash_timer);
        s_flash_timer = app_timer_register(FLASH_MS, flash_done, NULL);
        pitch(ZONE_PITCH[z]);
        break;
    }
    }
}
#endif

// ── Window ───────────────────────────────────────────────────────────────────
static void relayout(void) {
    GRect b = layer_get_unobstructed_bounds(window_get_root_layer(s_window));
    build_layout(b);
    layer_set_frame(s_canvas, layer_get_bounds(window_get_root_layer(s_window)));
    redraw();
}

static void obstruction_changed(void *ctx) {
    relayout();
}

static void minute_tick(struct tm *t, TimeUnits changed) {
    redraw();   // "4m ago" moves on
}

// The launcher's glance: the count without opening the app.
static void glance_reload(AppGlanceReloadSession *session, size_t limit, void *ctx) {
    if (limit < 1) return;
    const Play *p = game_play();
    const Pitcher *pr = game_pitcher();
    char line[48];
    if (!game_in_progress()) snprintf(line, sizeof(line), "No game under way");
    else if (pr->sport == SPORT_SOFTBALL && pr->limit)
        snprintf(line, sizeof(line), "%s: %u of %u innings", pr->name[0] ? pr->name : "Pitcher", game_headline(), pr->limit);
    else if (pr->limit)
        snprintf(line, sizeof(line), "%s: %u of %u", pr->name[0] ? pr->name : "Pitcher", p->count, pr->limit);
    else
        snprintf(line, sizeof(line), "%u pitches", p->count);
    AppGlanceSlice slice = {
        .layout = { .icon = APP_GLANCE_SLICE_DEFAULT_ICON, .subtitle_template_string = line },
        .expiration_time = APP_GLANCE_SLICE_NO_EXPIRATION,
    };
    app_glance_add_slice(session, slice);
}

static void window_load(Window *w) {
    // The light stays on for the whole game: a coach glances between pitches,
    // and a dark screen means a press or tap just to read it. Back to the
    // watch's own timeout when the app closes.
    light_enable(true);
#if defined(PBL_COLOR)
#if PBL_DISPLAY_WIDTH >= 190
    static const uint32_t DIGIT[10] = { RESOURCE_ID_DIGIT_100_0, RESOURCE_ID_DIGIT_100_1, RESOURCE_ID_DIGIT_100_2,
        RESOURCE_ID_DIGIT_100_3, RESOURCE_ID_DIGIT_100_4, RESOURCE_ID_DIGIT_100_5, RESOURCE_ID_DIGIT_100_6,
        RESOURCE_ID_DIGIT_100_7, RESOURCE_ID_DIGIT_100_8, RESOURCE_ID_DIGIT_100_9 };
#else
    static const uint32_t DIGIT[10] = { RESOURCE_ID_DIGIT_72_0, RESOURCE_ID_DIGIT_72_1, RESOURCE_ID_DIGIT_72_2,
        RESOURCE_ID_DIGIT_72_3, RESOURCE_ID_DIGIT_72_4, RESOURCE_ID_DIGIT_72_5, RESOURCE_ID_DIGIT_72_6,
        RESOURCE_ID_DIGIT_72_7, RESOURCE_ID_DIGIT_72_8, RESOURCE_ID_DIGIT_72_9 };
#endif
    for (int i = 0; i < 10; i++) s_digit[i] = gbitmap_create_with_resource(DIGIT[i]);
#endif
    Layer *root = window_get_root_layer(w);
    s_canvas = layer_create(layer_get_bounds(root));
    layer_set_update_proc(s_canvas, canvas_update);
    layer_add_child(root, s_canvas);
    relayout();
#if defined(PBL_ROUND)
    window_set_click_config_provider(w, click_config);
#else
    // The system's action bar: its width, its press feedback, the letters in
    // the brand's face. It takes the clicks and hands them to click_config.
    static const uint32_t ICON_ID[3] = { RESOURCE_ID_ACTION_BALL, RESOURCE_ID_ACTION_STRIKE, RESOURCE_ID_ACTION_FOUL };
    for (int i = 0; i < 3; i++) s_icon[i] = gbitmap_create_with_resource(ICON_ID[i]);
    s_action_bar = action_bar_layer_create();
    action_bar_layer_set_background_color(s_action_bar, GColorBlack);
    action_bar_layer_set_icon_animated(s_action_bar, BUTTON_ID_UP, s_icon[0], true);
    action_bar_layer_set_icon_animated(s_action_bar, BUTTON_ID_SELECT, s_icon[1], true);
    action_bar_layer_set_icon_animated(s_action_bar, BUTTON_ID_DOWN, s_icon[2], true);
    action_bar_layer_set_click_config_provider(s_action_bar, click_config);
    action_bar_layer_add_to_window(s_action_bar, w);
#endif
    UnobstructedAreaHandlers handlers = { .did_change = obstruction_changed };
    unobstructed_area_service_subscribe(handlers, NULL);
    tick_timer_service_subscribe(MINUTE_UNIT, minute_tick);
    if (game_in_progress() && game_idle_seconds() > STALE_GAME_S) show_prompt(PROMPT_NEW_GAME);
#if defined(PBL_TOUCH)
    touch_service_subscribe(touch_handler, NULL);
#endif
}

static void window_unload(Window *w) {
#if defined(PBL_TOUCH)
    touch_service_unsubscribe();
    if (s_flash_timer) { app_timer_cancel(s_flash_timer); s_flash_timer = NULL; }
#endif
    unobstructed_area_service_unsubscribe();
    tick_timer_service_unsubscribe();
    clear_prompt();
    if (s_notice_timer) { app_timer_cancel(s_notice_timer); s_notice_timer = NULL; }
#if !defined(PBL_ROUND)
    action_bar_layer_destroy(s_action_bar);
    s_action_bar = NULL;
    for (int i = 0; i < 3; i++) { gbitmap_destroy(s_icon[i]); s_icon[i] = NULL; }
#endif
#if defined(PBL_COLOR)
    for (int i = 0; i < 10; i++) { gbitmap_destroy(s_digit[i]); s_digit[i] = NULL; }
#endif
    light_calm();
    light_enable(false);
    app_glance_reload(glance_reload, NULL);
    layer_destroy(s_canvas);
    s_canvas = NULL;
}

void mound_push(void) {
#if PBL_DISPLAY_WIDTH >= 190
    uint32_t font_id = RESOURCE_ID_COUNT_FONT_100;   // Pebble Time 2, Round 2
    s_count_px = 100;
#else
    uint32_t font_id = RESOURCE_ID_COUNT_FONT_72;
    s_count_px = 72;
#endif
    s_count_font = fonts_load_custom_font(resource_get_handle(font_id));
    s_window = window_create();
    window_set_background_color(s_window, C_PAPER);
    window_set_window_handlers(s_window, (WindowHandlers){
        .load = window_load,
        .unload = window_unload,
    });
    window_stack_push(s_window, true);
}

void mound_refresh(void) {
    switch (link_take_news()) {
    case LINK_NEWS_COUNT:
        haptics_acknowledge();
        haptics_tick(PITCH_IN_PLAY);
        notice("Count from Dugout");
        break;
    case LINK_NEWS_PITCHER:
        clear_prompt();
        haptics_acknowledge();
        haptics_tick(PITCH_IN_PLAY);
        notice("New pitcher");
        break;
    default:
        break;
    }
    redraw();
}

void mound_deinit(void) {
    if (s_window) window_destroy(s_window);
    s_window = NULL;
    if (s_count_font) fonts_unload_custom_font(s_count_font);
    s_count_font = NULL;
}

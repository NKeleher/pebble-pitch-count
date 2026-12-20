#include "link.h"
#include "game.h"
#include "haptics.h"

#define KEY_SEQ   2
#define KEY_ACKED 3
#define KEY_TAP   25
#define KEY_APP_COUNT 4   // the count Dugout Relief last confirmed...
#define KEY_APP_TIME  5   // ...and when

#define RETRY_FIRST_MS  1000
#define RETRY_MAX_MS   30000

static uint32_t    s_seq;
static uint32_t    s_acked;
static LinkState   s_state = LINK_WAITING;
static bool        s_in_flight;
static bool        s_js_ready;
static uint32_t    s_retry_ms = RETRY_FIRST_MS;
static AppTimer   *s_retry_timer;
static LinkChanged s_on_change;
static uint32_t    s_flight_seq;     // the message on its way, and its count
static uint16_t    s_flight_count;
static uint16_t    s_app_count;
static time_t      s_app_time;       // 0: Dugout has confirmed nothing yet
static LinkNews    s_news;

static void confirmed(uint16_t count) {
    s_app_count = count;
    s_app_time = time(NULL);
    persist_write_int(KEY_APP_COUNT, count);
    persist_write_int(KEY_APP_TIME, (int32_t)s_app_time);
}

static void changed(void) {
    if (s_on_change) s_on_change();
}

static void send_latest(void);

static void retry_cb(void *ctx) {
    s_retry_timer = NULL;
    send_latest();
}

static void schedule_retry(void) {
    if (s_retry_timer) return;
    s_retry_timer = app_timer_register(s_retry_ms, retry_cb, NULL);
    s_retry_ms = s_retry_ms * 2 > RETRY_MAX_MS ? RETRY_MAX_MS : s_retry_ms * 2;
}

// Send the latest state if the relay doesn't have it and nothing is on its way.
static void send_latest(void) {
    if (s_in_flight || !s_js_ready || s_seq <= s_acked) return;
    DictionaryIterator *out;
    if (app_message_outbox_begin(&out) != APP_MSG_OK) {
        schedule_retry();
        return;
    }
    const Play *p = game_play();
    dict_write_uint32(out, MESSAGE_KEY_Seq, s_seq);
    dict_write_uint32(out, MESSAGE_KEY_Count, p->count);
    dict_write_uint32(out, MESSAGE_KEY_BatterFirst, p->batter_first);
    dict_write_uint32(out, MESSAGE_KEY_PitcherNo, game_pitcher()->number);
    if (app_message_outbox_send() == APP_MSG_OK) {
        s_in_flight = true;
        s_flight_seq = s_seq;
        s_flight_count = p->count;
    } else {
        schedule_retry();
    }
}

static void inbox_received(DictionaryIterator *iter, void *ctx) {
    s_js_ready = true;
    Tuple *t;
    if ((t = dict_find(iter, MESSAGE_KEY_Link))) {
        s_state = (LinkState)t->value->int32;
    }
    if ((t = dict_find(iter, MESSAGE_KEY_Acked))) {
        uint32_t acked = t->value->uint32;
        if (acked > s_acked && acked <= s_seq) {
            if (acked == s_flight_seq) confirmed(s_flight_count);
            s_acked = acked;
            persist_write_int(KEY_ACKED, (int32_t)s_acked);
            s_retry_ms = RETRY_FIRST_MS;
        }
    }

    // What Dugout Relief says about the pitcher. It numbers pitchers as the
    // watch does: a higher number is a change made on the phone; a lower one
    // means it hasn't seen the watch's change yet, so what it says is about
    // the pitcher before.
    Tuple *num = dict_find(iter, MESSAGE_KEY_PitcherNo);
    Tuple *total = dict_find(iter, MESSAGE_KEY_Total);
    uint16_t mine = game_pitcher()->number;
    uint16_t theirs = num ? (uint16_t)num->value->int32 : mine;
    bool settled = s_acked == s_seq && !s_in_flight;
    if (theirs > mine) {
        uint16_t count = total ? (uint16_t)total->value->int32 : 0;
        game_adopt_pitcher(theirs, count);
        // The watch's unsent changes were about the pitcher before.
        s_acked = s_seq;
        persist_write_int(KEY_ACKED, (int32_t)s_acked);
        confirmed(count);
        s_news = LINK_NEWS_PITCHER;
        settled = true;
    }
    Tuple *limit = dict_find(iter, MESSAGE_KEY_Limit);
    if (limit && theirs >= mine) {
        Tuple *name  = dict_find(iter, MESSAGE_KEY_Name);
        Tuple *bands = dict_find(iter, MESSAGE_KEY_Bands);
        Tuple *sport = dict_find(iter, MESSAGE_KEY_Sport);
        game_set_pitcher(name ? name->value->cstring : NULL,
                         (uint16_t)limit->value->int32,
                         bands ? bands->value->cstring : NULL,
                         sport ? (uint8_t)sport->value->int32 : SPORT_BASEBALL);
    }
    // Its count wins when the watch has nothing of its own still on the way.
    if (total && theirs >= mine && settled) {
        uint16_t count = (uint16_t)total->value->int32;
        if (game_adopt_count(count) && s_news == LINK_NEWS_NONE) s_news = LINK_NEWS_COUNT;
        confirmed(count);
    }
    if ((t = dict_find(iter, MESSAGE_KEY_TapCount))) {
        persist_write_bool(KEY_TAP, t->value->int32 != 0);
    }
    if ((t = dict_find(iter, MESSAGE_KEY_Ticks))) {
        haptics_set_ticks(t->value->int32 != 0);
    }

    changed();
    // An offline report means the relay didn't take it: try again later.
    if (s_state == LINK_OFFLINE) {
        schedule_retry();
    } else {
        send_latest();
    }
}

static void outbox_sent(DictionaryIterator *iter, void *ctx) {
    // The phone has it; the relay's answer comes back as Acked.
    s_in_flight = false;
}

static void outbox_failed(DictionaryIterator *iter, AppMessageResult reason, void *ctx) {
    s_in_flight = false;
    s_state = LINK_OFFLINE;
    changed();
    schedule_retry();
}

void link_init(LinkChanged on_change) {
    s_on_change = on_change;
    s_seq   = persist_exists(KEY_SEQ)   ? (uint32_t)persist_read_int(KEY_SEQ)   : 0;
    s_acked = persist_exists(KEY_ACKED) ? (uint32_t)persist_read_int(KEY_ACKED) : 0;
    if (s_acked > s_seq) s_acked = s_seq;
    s_app_count = persist_exists(KEY_APP_COUNT) ? (uint16_t)persist_read_int(KEY_APP_COUNT) : 0;
    s_app_time  = persist_exists(KEY_APP_TIME)  ? (time_t)persist_read_int(KEY_APP_TIME)    : 0;

    app_message_register_inbox_received(inbox_received);
    app_message_register_outbox_sent(outbox_sent);
    app_message_register_outbox_failed(outbox_failed);
    app_message_open(512, 64);
    // The JS says hello with its first message (inbox_received sets s_js_ready).
}

void link_deinit(void) {
    if (s_retry_timer) {
        app_timer_cancel(s_retry_timer);
        s_retry_timer = NULL;
    }
    app_message_deregister_callbacks();
}

void link_changed(void) {
    s_seq++;
    persist_write_int(KEY_SEQ, (int32_t)s_seq);
    changed();
    send_latest();
}

uint32_t  link_waiting(void) { return s_seq - s_acked; }
LinkState link_state(void)   { return s_state; }
bool      link_heard(void)   { return game_pitcher()->limit > 0; }

bool link_tap_to_count(void) {
    return persist_exists(KEY_TAP) ? persist_read_bool(KEY_TAP) : true;
}

bool link_app_count(uint16_t *count, int32_t *age_s) {
    if (!s_app_time) return false;
    *count = s_app_count;
    *age_s = (int32_t)(time(NULL) - s_app_time);
    return true;
}

LinkNews link_take_news(void) {
    LinkNews n = s_news;
    s_news = LINK_NEWS_NONE;
    return n;
}

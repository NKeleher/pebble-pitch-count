#include <pebble.h>
#include "game_state.h"
#include "main_window.h"

static GameData s_data;

static void handle_init(void) {
    gs_load(&s_data);
    main_window_push(&s_data);
}

static void handle_deinit(void) {
    main_window_pop();
}

int main(void) {
    handle_init();
    app_event_loop();
    handle_deinit();
    return 0;
}

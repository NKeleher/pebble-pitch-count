#include <pebble.h>
#include "game.h"
#include "haptics.h"
#include "link.h"
#include "mound.h"

int main(void) {
    game_load();
    mound_push();
    link_init(mound_refresh);
    app_event_loop();
    link_deinit();
    haptics_deinit();
    mound_deinit();
    return 0;
}

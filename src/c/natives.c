#include <pebble.h>

// What Alloy has no JavaScript API for, called from JS as Natives.*.
// Only numbers cross: string and buffer arguments crash the generated FFI glue
// on SDK 4.44, so text comes over a byte at a time.

// The backlight's tint (Pebble Time 2's colour LED), as 0xRRGGBB. Reset to the
// user's own colour when the app closes.
void light_color(uint32_t rgb) {
    light_set_color_rgb888(rgb);
}

int32_t quiet_time(void) {
    return quiet_time_is_active() ? 1 : 0;
}

// The watch's own touch setting (Settings > Touch).
int32_t touch_enabled(void) {
    return touch_service_is_enabled() ? 1 : 0;
}

// The launcher glance: glance_put each byte, then glance_show(length).
static char s_glance[64];

static void glance_reload(AppGlanceReloadSession *session, size_t limit, void *ctx) {
    if (limit < 1) return;
    AppGlanceSlice slice = {
        .layout = { .icon = APP_GLANCE_SLICE_DEFAULT_ICON, .subtitle_template_string = s_glance },
        .expiration_time = APP_GLANCE_SLICE_NO_EXPIRATION,
    };
    app_glance_add_slice(session, slice);
}

void glance_put(uint32_t index, uint32_t byte) {
    if (index < sizeof(s_glance) - 1) s_glance[index] = (char)byte;
}

void glance_show(uint32_t length) {
    if (length > sizeof(s_glance) - 1) length = sizeof(s_glance) - 1;
    s_glance[length] = '\0';
    app_glance_reload(glance_reload, NULL);
}

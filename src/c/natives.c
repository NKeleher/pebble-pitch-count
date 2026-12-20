#include <pebble.h>

// C calls Alloy has no API for, reached from JS as Natives.*.

void light_color(uint32_t rgb) {
    light_set_color_rgb888(rgb);
}

int32_t quiet_time(void) {
    return quiet_time_is_active() ? 1 : 0;
}

static char s_glance[64];

static void glance_reload(AppGlanceReloadSession *session, size_t limit, void *ctx) {
    if (limit < 1) return;
    AppGlanceSlice slice = {
        .layout = { .icon = APP_GLANCE_SLICE_DEFAULT_ICON, .subtitle_template_string = s_glance },
        .expiration_time = APP_GLANCE_SLICE_NO_EXPIRATION,
    };
    app_glance_add_slice(session, slice);
}

// Text arrives a byte at a time: string and buffer arguments crash the FFI
// glue on this firmware, numbers work.
void glance_put(uint32_t index, uint32_t byte) {
    if (index < sizeof(s_glance) - 1) s_glance[index] = (char)byte;
}

void glance_show(uint32_t length) {
    if (length > sizeof(s_glance) - 1) length = sizeof(s_glance) - 1;
    s_glance[length] = '\0';
    app_glance_reload(glance_reload, NULL);
}

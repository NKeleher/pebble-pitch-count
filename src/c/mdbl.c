#include <pebble.h>

// Starts the JavaScript app (src/embeddedjs/main.js), with the C calls in
// natives.c reachable from it as Natives.*.
int main(void) {
  Window *w = window_create();
  window_stack_push(w, true);

  ModdableCreationRecord cr = {
    .recordSize = sizeof(cr),
#ifdef PBL_DEBUG
    .flags = kModdableCreationFlagDebug,
#endif
    .fxBuildFFI = (void *)fxBuildFFI,
  };
  moddable_createMachine(&cr);

  window_destroy(w);
}

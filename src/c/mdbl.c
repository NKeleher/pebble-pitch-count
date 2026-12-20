#include <pebble.h>


int main(void) {
  Window *w = window_create();
  window_stack_push(w, true);

  ModdableCreationRecord cr = {
    .recordSize = sizeof(cr),
    .flags = kModdableCreationFlagLogInstrumentation
#ifdef PBL_DEBUG
      | kModdableCreationFlagDebug
#endif
      ,
    .fxBuildFFI = (void *)fxBuildFFI,
  };
  moddable_createMachine(&cr);

  window_destroy(w);
}

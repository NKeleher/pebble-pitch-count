#pragma once
#include <pebble.h>

// The Mound: the current pitcher's count against the limit.
void mound_push(void);
void mound_refresh(void);
void mound_deinit(void);

// Observe only Fn, modifier flags and aggregate event counts. No key content,
// event interception or changes to the user's Globe key preference.
#include <stdbool.h>
#include <stdint.h>

typedef struct {
    bool down, candidate;
    uint64_t start, events;
} Tap;

static bool sample(Tap *tap, bool fn, bool modified, uint64_t events, uint64_t ms) {
    if (fn && !tap->down) {
        tap->start = ms;
        tap->candidate = true;
    }
    if (modified || events != tap->events || ms - tap->start > 600)
        tap->candidate = false;
    bool released = tap->down && !fn && tap->candidate;
    tap->down = fn;
    tap->events = events;
    return released;
}

#ifndef TEST_TAP
#include <CoreGraphics/CoreGraphics.h>
#include <stdio.h>
#include <time.h>
#include <unistd.h>

int main(void) {
    const CGEventSourceStateID state = kCGEventSourceStateCombinedSessionState;
    const CGEventFlags modifiers = kCGEventFlagMaskShift | kCGEventFlagMaskControl |
        kCGEventFlagMaskAlternate | kCGEventFlagMaskCommand | kCGEventFlagMaskNumericPad;
    Tap tap = { .down = true }; // Ignore a key already held at launch.
    setvbuf(stdout, NULL, _IOLBF, 0);
    puts("ready");
    while (getppid() != 1) {
        CGEventFlags flags = CGEventSourceFlagsState(state);
        // Arrow and function keys can also set maskSecondaryFn. Reject a
        // change in counts even on the first or last sample of a press.
        uint64_t events = (uint64_t)CGEventSourceCounterForEventType(state, kCGEventKeyDown)
            + CGEventSourceCounterForEventType(state, kCGEventKeyUp)
            + CGEventSourceCounterForEventType(state, (CGEventType)14) // system-defined media keys
            + CGEventSourceCounterForEventType(state, kCGEventLeftMouseDown);
        if (sample(&tap, flags & kCGEventFlagMaskSecondaryFn, flags & modifiers,
                   events, clock_gettime_nsec_np(CLOCK_UPTIME_RAW) / 1000000))
            puts("tap");
        usleep(tap.down ? 8000 : 20000);
    }
    return 0;
}
#endif

#include "FrameClock.h"
#include "utils/Time.h"

#ifdef __EMSCRIPTEN__
#include <emscripten.h>

EM_ASYNC_JS(double, nextAnimationFrame, (), {
    const timestamp = await new Promise(resolve => requestAnimationFrame(resolve));
    if (Module.frameClockInterrupted || document.hidden) {
        Module.frameClockInterrupted = false;
        return -1;
    }
    return timestamp;
});
#endif

GameFrame FrameClock::next(int frameRate)
{
#ifdef __EMSCRIPTEN__
    const double timestamp = nextAnimationFrame();
    if (timestamp < 0) {
        *this = FrameClock(tickMs);
        return {0, 1.0, false};
    }
    return advance(timestamp, frameRate);
#else
    (void)frameRate;
    const auto now = Time::currentTimeMillis();
    if (lastFrame >= 0 && now < lastFrame + tickMs) {
        Time::sleep(static_cast<int64_t>(lastFrame + tickMs - now));
    }
    lastFrame = Time::currentTimeMillis();
    return {1, 1.0, true};
#endif
}

#pragma once

#include <algorithm>
#include <cmath>

struct GameFrame {
    int ticks;
    double fraction;
    bool draw;
};

// Riding advances two physics steps per 30 ms tick. The menu demo uses one per 50 ms.
class FrameClock {
public:
    explicit FrameClock(double tickMs = 30.0) : tickMs(tickMs) {}

    GameFrame next(int frameRate);
    GameFrame advance(double now, int frameRate)
    {
        if (lastFrame < 0) {
            lastFrame = now;
            nextDraw = now;
        }
        // Bound the work on a single callback after a foreground stall.
        accumulated += std::clamp(now - lastFrame, 0.0, 8 * tickMs);
        lastFrame = now;
        int ticks = static_cast<int>(accumulated / tickMs);
        accumulated -= ticks * tickMs;

        // RAF timestamps can fall a fraction of a millisecond before the deadline.
        const bool draw = frameRate == 0 || now + 0.5 >= nextDraw;
        if (draw && frameRate > 0) {
            const double interval = 1000.0 / frameRate;
            nextDraw += (1 + std::floor((now + 0.5 - nextDraw) / interval)) * interval;
        }
        return {ticks, accumulated / tickMs, draw};
    }

private:
    double tickMs;
    double lastFrame = -1;
    double nextDraw = 0;
    double accumulated = 0;
};

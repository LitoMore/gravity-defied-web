#include "../FrameClock.h"

#include <cassert>

int main()
{
    for (int hz : {30, 60, 120, 144, 240}) {
        for (int cap : {30, 60, 120, 0}) {
            FrameClock clock;
            int ticks = 0;
            int draws = 0;
            for (int frame = 0; frame <= 3 * hz; ++frame) {
                auto result = clock.advance(1000.0 * frame / hz, cap);
                assert(result.fraction >= 0 && result.fraction < 1);
                ticks += result.ticks;
                if (result.draw) ++draws;
            }
            assert(ticks == 100);
            assert(draws == 1 + 3 * (cap ? std::min(hz, cap) : hz));
        }
    }

    FrameClock menu(50.0);
    menu.advance(0, 120);
    assert(menu.advance(100, 120).ticks == 2);

    FrameClock clock;
    clock.advance(0, 60);
    assert(clock.advance(32, 60).ticks == 1);
    assert(clock.advance(92, 60).ticks == 2);
    assert(clock.advance(120, 60).ticks == 1);
    assert(clock.advance(10120, 60).ticks == 8);
    clock = FrameClock();
    assert(clock.advance(20120, 60).ticks == 0);
}

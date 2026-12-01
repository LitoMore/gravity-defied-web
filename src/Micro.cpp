#include "Micro.h"

#include "FrameClock.h"
#include "GameCanvas.h"
#include "GamePhysics.h"
#include "MenuManager.h"
#include "LevelLoader.h"
#include "utils/Time.h"
#include "lcdui/CanvasImpl.h"
#include "rms/RecordStore.h"

bool Micro::field_249 = false;
int Micro::gameLoadingStateStage = 0;

Micro::Micro()
{
}

Micro::~Micro()
{
}

void Micro::setNumPhysicsLoops(int value)
{
    numPhysicsLoops = value;
}

void Micro::gameToMenu()
{
    gameCanvas->removeMenuCommand();
    isInGameMenu = true;
    menuManager->addOkAndBackCommands();
}

void Micro::menuToGame()
{
    menuManager->removeOkAndBackCommands();
    isInGameMenu = false;
    gameCanvas->addMenuCommand();
}

int64_t Micro::goLoadingStep()
{
    ++gameLoadingStateStage;
    gameCanvas->repaint();
    int64_t startTimeMillis = Time::currentTimeMillis();
    switch (gameLoadingStateStage) {
    case 1:
        levelLoader = new LevelLoader(mrgFilePath);
        break;
    case 2:
        gamePhysics = new GamePhysics(levelLoader);
        gameCanvas->init(gamePhysics);
        break;
    case 3:
        menuManager = new MenuManager(this);
        menuManager->initPart(1);
        break;
    case 4:
        menuManager->initPart(2);
        break;
    case 5:
        menuManager->initPart(3);
        break;
    case 6:
        menuManager->initPart(4);
        break;
    case 7:
        menuManager->initPart(5);
        break;
    case 8:
        menuManager->initPart(6);
        break;
    case 9:
        menuManager->initPart(7);
        break;
    case 10:
        gameCanvas->setMenuManager(menuManager);
        gameCanvas->setViewPosition(-50, 150);
        setMode(1);
        break;
    default:
        --gameLoadingStateStage;

        // try {
        //     Thread.sleep(100L);
        // } catch (InterruptedException var3) {
        // }
        Time::sleep(100LL);
    }

    return Time::currentTimeMillis() - startTimeMillis;
}

void Micro::init()
{
    int64_t timeToLoading = testRide ? 0 : 3000L;
    // Thread.yield();
    gameCanvas = new GameCanvas(this);
    gameCanvas->requestRepaint(1);

    while (!gameCanvas->isShown()) {
        goLoadingStep();
    }

    int64_t deltaTimeMs;
    while (timeToLoading > 0L) {
        deltaTimeMs = goLoadingStep();
        timeToLoading -= deltaTimeMs;
    }

    gameCanvas->requestRepaint(2);

    for (timeToLoading = testRide ? 0 : 3000L; timeToLoading > 0L; timeToLoading -= deltaTimeMs) {
        deltaTimeMs = goLoadingStep();
    }

    while (gameLoadingStateStage < 10) {
        goLoadingStep();
    }

    gameCanvas->requestRepaint(0);
    isInited = true;
}

void Micro::restart(bool var1)
{
    gamePhysics->resetSmth(true);
    field_248 = false;
    timeMs = 0;
    gameTimeMs = 0;
    field_246 = 0;
    if (var1) {
        gameCanvas->scheduleGameTimerTask(levelLoader->getName(menuManager->getCurrentLevel(), menuManager->getCurrentTrack()), 3000);
    }

    gameCanvas->method_129();
}

void Micro::destroyApp(bool var1)
{
    (void)var1;
    field_249 = false;
    field_242 = true;
    menuManager->saveSmthToRecordStoreAndCloseIt();
}

void Micro::startApp(int argc, char** argv)
{
    if (argc > 1) {
        std::string argv1(argv[1]);

        if (argv1 == "-h" || argv1 == "--help") {
            showHelp(argv[0]);
            return;
        }

        this->mrgFilePath = argv1;
#ifdef __EMSCRIPTEN__
        testRide = argc == 3 && std::string(argv[2]) == "--test-ride";
#endif
    }

    RecordStore::setRecordStoreDir(argv[0]);

    field_249 = true;
    // if (thread == null) {
    //     thread = new Thread(this);
    //     thread.start();
    // }
    run();
}

// original method
void Micro::run()
{
    if (!isInited) {
        init();
    }

    gameCanvas->setCommandListener(gameCanvas);
    restart(false);
    if (testRide) {
        menuManager->startSelectedTrack();
    } else {
        menuManager->method_201(0);
    }
    if (menuManager->method_196()) restart(true);

    FrameClock clock;
    while (field_249) {
        if (isInGameMenu) {
            menuManager->method_201(1);
            if (!field_249) break;
            if (menuManager->method_196()) restart(true);
            clock = FrameClock();
        }
        if (gamePhysics->method_21() != menuManager->method_210()) {
            int sprites = gameCanvas->loadSprites(menuManager->method_210());
            gamePhysics->method_22(sprites);
            menuManager->method_211(sprites);
        }

        const GameFrame frame = clock.next(menuManager->frameRate());
        gameCanvas->getCanvasImpl()->processEvents();
        if (isInGameMenu) continue;
        for (int tick = 0; tick < frame.ticks; ++tick) {
            if (!advanceRaceTick()) {
                // A restart or results menu can consume seconds of wall time.
                clock = FrameClock();
                break;
            }
            gamePhysics->captureRenderPose();
        }
        if (frame.draw && field_249 && !isInGameMenu) {
            gameCanvas->renderFraction = frame.fraction;
            gameCanvas->drawFrame();
        }
    }
    destroyApp(true);
}

bool Micro::advanceRaceTick()
{
    for (int i = 0; i < numPhysicsLoops; ++i) {
        if (field_248) gameTimeMs += 20;
        if (timeMs == 0) timeMs = Time::currentTimeMillis();

        const int status = gamePhysics->updatePhysics();
        if (status == 3 && field_246 == 0) {
            field_246 = Time::currentTimeMillis() + 3000;
            gameCanvas->scheduleGameTimerTask("Crashed", 3000);
        }
        if (field_246 != 0 && field_246 < Time::currentTimeMillis()) {
            restart(true);
            return false;
        }
        if (status == 5) {
            gamePhysics->captureRenderPose();
            gameCanvas->renderFraction = 1.0;
            gameCanvas->scheduleGameTimerTask("Crashed", 3000);
            gameCanvas->repaint();
            int64_t delay = 1000;
            if (field_246 > 0) delay = std::min(delay, field_246 - Time::currentTimeMillis());
            if (delay > 0) Time::sleep(delay);
            restart(true);
            return false;
        }
        if (status == 4) {
            timeMs = 0;
            gameTimeMs = 0;
        } else if (status == 1 || status == 2) {
            if (status == 2) gameTimeMs -= 10;
            gamePhysics->captureRenderPose();
            goalLoop();
            menuManager->method_215(gameTimeMs / 10);
            menuManager->method_201(2);
            if (menuManager->method_196()) restart(true);
            return false;
        }
        field_248 = status != 4;
    }
    return true;
}

void Micro::goalLoop()
{
    gameCanvas->scheduleGameTimerTask(gamePhysics->field_69 ? "Finished" : "Wheelie!", 1000);
    const int64_t end = Time::currentTimeMillis() + 1000;
    FrameClock clock;
    while (Time::currentTimeMillis() < end) {
        const GameFrame frame = clock.next(menuManager->frameRate());
        gameCanvas->getCanvasImpl()->processEvents();
        if (isInGameMenu) return;
        for (int tick = 0; tick < frame.ticks; ++tick) {
            for (int i = 0; i < numPhysicsLoops; ++i) {
                if (gamePhysics->updatePhysics() == 5) {
                    const int64_t delay = end - Time::currentTimeMillis();
                    if (delay > 0) Time::sleep(delay);
                    return;
                }
            }
            gamePhysics->captureRenderPose();
        }
        if (frame.draw) {
            gameCanvas->renderFraction = frame.fraction;
            gameCanvas->drawFrame();
        }
    }
}

void Micro::setMode(int mode)
{
    gamePhysics->setMode(mode);
}

void Micro::showHelp(const char* progName)
{
    std::cout << "Usage: " << progName << " <FILE>" << std::endl
              << "Example:" << std::endl
              << "  " << progName << " levels.mrg  # A path to a custom levels file could be specified" << std::endl
              << "  " << progName << "             # When no path is specified, the built-in levels file will be used" << std::endl
              << std::endl;
}
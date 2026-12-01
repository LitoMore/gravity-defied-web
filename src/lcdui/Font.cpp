#include "Font.h"

#include <algorithm>
#include <cmath>
#include <stdexcept>

CMRC_DECLARE(assets);

Font::Font(FontStyle style, FontSize pointSize)
{
    this->style = style;
    height = getRealFontSize(pointSize);
    ttfFont = openFont(height);
}

TTF_Font* Font::openFont(int size) const
{
    auto file = cmrc::assets::get_filesystem().open("FontSansSerif.ttf");
    SDL_RWops* stream = SDL_RWFromConstMem(file.begin(), file.size());
    if (!stream) throw std::runtime_error(SDL_GetError());
    TTF_Font* face = TTF_OpenFontRW(stream, SDL_TRUE, size);
    if (!face) throw std::runtime_error(TTF_GetError());
    TTF_SetFontStyle(face, style);
    return face;
}

Font::~Font()
{
    if (scaledFont) TTF_CloseFont(scaledFont);
    TTF_CloseFont(ttfFont);
}

int Font::getBaselinePosition() const
{
    return height;
}

int Font::getHeight() const
{
    return height;
}

TTF_Font* Font::getTtfFont(float scale)
{
    const int size = std::max(1, static_cast<int>(std::lround(height * scale)));
    if (size == height) return ttfFont;
    if (size != scaledSize) {
        TTF_Font* face = openFont(size);
        if (scaledFont) TTF_CloseFont(scaledFont);
        scaledFont = face;
        scaledSize = size;
    }
    return scaledFont;
}

int Font::charWidth(char c)
{
    return stringWidth(std::string(1, c));
}

int Font::stringWidth(const std::string& s)
{
    int width, height;
    if (TTF_SizeText(ttfFont, s.c_str(), &width, &height) == -1)
        throw std::runtime_error(TTF_GetError());
    return width;
}

int Font::substringWidth(const std::string& string, int offset, int len)
{
    return stringWidth(string.substr(offset, len));
}

int Font::getRealFontSize(FontSize size)
{
    switch (size) {
    case SIZE_LARGE:
        return 32;
    case SIZE_MEDIUM:
        return 16;
    case SIZE_SMALL:
        return 12;
    default:
        throw std::runtime_error("unknown font size: " + std::to_string(size));
    }
}

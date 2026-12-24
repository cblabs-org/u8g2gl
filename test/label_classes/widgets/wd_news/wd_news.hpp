/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: widgets/wd_news/wd_news.hpp
 * Purpose: The class of the layout + C++ widget <wd_news>, which extends the
 *          label. It adds nothing, so what it derives from is the generated
 *          base's choice alone.
 * Description: An empty class over wd_news_view.
 *
 * Exported Classes:
 * - wd_news: A headline that scrolls
 */
#ifndef WD_NEWS_HPP
#define WD_NEWS_HPP

#include "../../generated/wd_news_view.hpp"

/** @brief A headline that scrolls. */
class wd_news : public wd_news_view {};

#endif  // WD_NEWS_HPP

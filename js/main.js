/* ==========================================================================
   Variation H — "The Daily Reader"
   Home page ("Today's Catalogue") logic: search, genre + sort controls,
   Editor's Picks lead strip, multi-column catalogue grid, halftone covers,
   and the localStorage-backed "Clip to Scrapbook" feature.
   Plain global script, no modules — must run from file://.
   ========================================================================== */

(function () {
  "use strict";

  /* ------------------------------------------------------------------ */
  /* Constants                                                            */
  /* ------------------------------------------------------------------ */

  var CLIPPINGS_KEY = "daily-clippings";
  var PICKS_COUNT = 4;
  var DEK_MAX_LEN = 190;

  var SECTION_LABELS = {
    History: "History Desk",
    Biography: "Profiles",
    Travel: "Travel Desk",
    Adventure: "Adventure Desk",
    Horror: "Chills Desk",
    Romance: "Romance Desk",
    Drama: "Drama Desk",
    Poetry: "Verse & Poetry"
  };

  var SCISSORS_SVG =
    '<svg viewBox="0 0 24 24" aria-hidden="true" width="14" height="14">' +
    '<circle cx="6" cy="6" r="2.4" fill="none" stroke="currentColor" stroke-width="1.8"></circle>' +
    '<circle cx="6" cy="18" r="2.4" fill="none" stroke="currentColor" stroke-width="1.8"></circle>' +
    '<line x1="8" y1="7.5" x2="21" y2="18" stroke="currentColor" stroke-width="1.8"></line>' +
    '<line x1="8" y1="16.5" x2="21" y2="6" stroke="currentColor" stroke-width="1.8"></line>' +
    "</svg>";

  /* ------------------------------------------------------------------ */
  /* DOM references                                                       */
  /* ------------------------------------------------------------------ */

  var picksGrid = document.getElementById("picksGrid");
  var bookGrid = document.getElementById("bookGrid");
  var emptyState = document.getElementById("emptyState");
  var resultCount = document.getElementById("resultCount");
  var searchInput = document.getElementById("searchInput");
  var genreSelect = document.getElementById("genreSelect");
  var sortSelect = document.getElementById("sortSelect");
  var datelineDate = document.getElementById("datelineDate");

  var clippingsToggle = document.getElementById("clippingsToggle");
  var clipCountBadge = document.getElementById("clipCountBadge");
  var scrapbookPanel = document.getElementById("scrapbookPanel");
  var scrapbookBackdrop = document.getElementById("scrapbookBackdrop");
  var scrapbookClose = document.getElementById("scrapbookClose");
  var clippingsList = document.getElementById("clippingsList");

  /* ------------------------------------------------------------------ */
  /* State                                                                */
  /* ------------------------------------------------------------------ */

  var state = {
    search: "",
    genre: "",
    sortBy: "title-asc"
  };

  /* ------------------------------------------------------------------ */
  /* localStorage helpers (clippings)                                     */
  /* ------------------------------------------------------------------ */

  function safeGetItem(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }

  function safeSetItem(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch (e) {
      /* localStorage unavailable (private mode, quota, etc.) — ignore */
    }
  }

  function getClippings() {
    var raw = safeGetItem(CLIPPINGS_KEY);
    if (!raw) {
      return [];
    }
    try {
      var parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function setClippings(list) {
    safeSetItem(CLIPPINGS_KEY, JSON.stringify(list));
  }

  function isClipped(id) {
    return getClippings().some(function (c) {
      return c.id === id;
    });
  }

  function toggleClip(id) {
    var list = getClippings();
    var index = -1;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) {
        index = i;
        break;
      }
    }
    var nowClipped;
    if (index === -1) {
      list.push({ id: id, clippedAt: new Date().toISOString() });
      nowClipped = true;
    } else {
      list.splice(index, 1);
      nowClipped = false;
    }
    setClippings(list);
    updateClipBadge();
    if (!scrapbookPanel.hidden) {
      renderClippings();
    }
    return nowClipped;
  }

  function updateClipBadge() {
    var count = getClippings().length;
    if (clipCountBadge) {
      clipCountBadge.textContent = String(count);
    }
    if (clippingsToggle) {
      clippingsToggle.setAttribute(
        "aria-label",
        "Open my clippings scrapbook, " + count + " saved"
      );
    }
  }

  /* ------------------------------------------------------------------ */
  /* Section label + text helpers                                        */
  /* ------------------------------------------------------------------ */

  function sectionLabel(genre) {
    return (SECTION_LABELS[genre] || genre + " Desk").toUpperCase();
  }

  function truncate(text, max) {
    if (!text) {
      return "";
    }
    if (text.length <= max) {
      return text;
    }
    var cut = text.slice(0, max);
    var lastSpace = cut.lastIndexOf(" ");
    if (lastSpace > max * 0.4) {
      cut = cut.slice(0, lastSpace);
    }
    return cut + "…";
  }

  function dekTextFor(book) {
    if (book.blurb && book.blurb.length && book.blurb[0]) {
      return truncate(book.blurb[0], DEK_MAX_LEN);
    }
    if (book.subtitle) {
      return book.subtitle;
    }
    return "A " + book.genre.toLowerCase() + " title by " + book.author + ".";
  }

  function numOrNegInfinity(value) {
    return value === null || value === undefined ? -Infinity : value;
  }

  function ratingText(book) {
    return typeof book.rating === "number" ? book.rating.toFixed(1) + " / 5" : "Unrated";
  }

  function starsMarkup(book) {
    if (typeof book.rating !== "number") {
      return "<span>Unrated</span>";
    }
    return '<span class="star-fill">★</span> <span>' + book.rating.toFixed(1) + " / 5</span>";
  }

  /* ------------------------------------------------------------------ */
  /* Halftone cover builder (shared visual treatment)                     */
  /* ------------------------------------------------------------------ */

  function buildCover(book, extraClass) {
    var wrap = document.createElement("div");
    wrap.className = "halftone-cover" + (extraClass ? " " + extraClass : "");
    wrap.style.setProperty("--cover-a", book.coverFrom || "#3a3226");
    wrap.style.setProperty("--cover-b", book.coverTo || "#1c1712");

    if (book.cover) {
      var img = document.createElement("img");
      img.className = "cover-img";
      img.src = book.cover;
      img.alt = "Cover of " + book.title + " by " + book.author;
      img.loading = "lazy";
      img.addEventListener("error", function () {
        img.remove();
        wrap.appendChild(buildCoverFallback(book));
      });
      wrap.appendChild(img);
    } else {
      wrap.appendChild(buildCoverFallback(book));
    }

    var overlay = document.createElement("div");
    overlay.className = "halftone-overlay";
    overlay.setAttribute("aria-hidden", "true");
    wrap.appendChild(overlay);

    var tint = document.createElement("div");
    tint.className = "duotone-tint";
    tint.setAttribute("aria-hidden", "true");
    wrap.appendChild(tint);

    return wrap;
  }

  function buildCoverFallback(book) {
    var fb = document.createElement("div");
    fb.className = "cover-fallback";
    var t = document.createElement("p");
    t.className = "cf-title";
    t.textContent = book.title;
    var a = document.createElement("p");
    a.className = "cf-author";
    a.textContent = book.author;
    fb.appendChild(t);
    fb.appendChild(a);
    return fb;
  }

  /* ------------------------------------------------------------------ */
  /* Clip button builder (shared by grid cards, picks, related strips)    */
  /* ------------------------------------------------------------------ */

  function buildClipButton(book, extraClass) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "clip-btn" + (extraClass ? " " + extraClass : "");

    function refresh() {
      var clipped = isClipped(book.id);
      btn.setAttribute("aria-pressed", clipped ? "true" : "false");
      btn.innerHTML = SCISSORS_SVG + "<span>" + (clipped ? "Clipped" : "Clip") + "</span>";
      btn.setAttribute(
        "aria-label",
        (clipped ? "Remove " : "Clip ") + book.title + (clipped ? " from" : " to") + " scrapbook"
      );
    }

    btn.addEventListener("click", function (event) {
      event.preventDefault();
      event.stopPropagation();
      toggleClip(book.id);
      refresh();
    });

    refresh();
    return btn;
  }

  /* ------------------------------------------------------------------ */
  /* Story card (catalogue grid)                                          */
  /* ------------------------------------------------------------------ */

  function createStoryCard(book) {
    var card = document.createElement("article");
    card.className = "story-card";

    var link = document.createElement("a");
    link.className = "story-link";
    link.href = "book.html?id=" + encodeURIComponent(book.id);
    var label = book.title + " by " + book.author + ", " + book.genre;
    if (typeof book.rating === "number") {
      label += ", rated " + book.rating + " out of 5";
    }
    link.setAttribute("aria-label", label);

    link.appendChild(buildCover(book));

    var kicker = document.createElement("p");
    kicker.className = "kicker";
    kicker.textContent = sectionLabel(book.genre);
    link.appendChild(kicker);

    var headline = document.createElement("h3");
    headline.className = "headline";
    headline.textContent = book.title;
    link.appendChild(headline);

    var byline = document.createElement("p");
    byline.className = "byline";
    byline.textContent = "By " + book.author + (book.year ? " · " + book.year : "");
    link.appendChild(byline);

    var dek = document.createElement("p");
    dek.className = "dek";
    dek.textContent = dekTextFor(book);
    link.appendChild(dek);

    card.appendChild(link);

    var actions = document.createElement("div");
    actions.className = "story-actions";

    var stars = document.createElement("span");
    stars.className = "stars";
    stars.innerHTML = starsMarkup(book);
    actions.appendChild(stars);

    actions.appendChild(buildClipButton(book));
    card.appendChild(actions);

    return card;
  }

  /* ------------------------------------------------------------------ */
  /* Editor's Picks (lead strip)                                          */
  /* ------------------------------------------------------------------ */

  function renderPicks() {
    if (!picksGrid || typeof BOOKS === "undefined" || !BOOKS.length) {
      return;
    }
    var ranked = BOOKS.slice().sort(function (a, b) {
      var diff = numOrNegInfinity(b.rating) - numOrNegInfinity(a.rating);
      if (diff !== 0) {
        return diff;
      }
      return numOrNegInfinity(b.year) - numOrNegInfinity(a.year);
    });
    var picks = ranked.slice(0, PICKS_COUNT);

    var fragment = document.createDocumentFragment();
    picks.forEach(function (book, index) {
      fragment.appendChild(createPickCard(book, index === 0));
    });
    picksGrid.replaceChildren(fragment);
  }

  function createPickCard(book, isLead) {
    var card = document.createElement("article");
    card.className = "pick-card" + (isLead ? " lead-pick" : "");

    var link = document.createElement("a");
    link.className = "pick-link";
    link.href = "book.html?id=" + encodeURIComponent(book.id);
    link.setAttribute("aria-label", "Read more: " + book.title + " by " + book.author);

    link.appendChild(buildCover(book, "pick-media"));

    var kicker = document.createElement("p");
    kicker.className = "pick-kicker";
    kicker.textContent = sectionLabel(book.genre);
    link.appendChild(kicker);

    var headline = document.createElement("h3");
    headline.className = "pick-headline";
    headline.textContent = book.title;
    link.appendChild(headline);

    var byline = document.createElement("p");
    byline.className = "pick-byline";
    byline.textContent = "By " + book.author + (book.year ? " · " + book.year : "");
    link.appendChild(byline);

    var dek = document.createElement("p");
    dek.className = "pick-dek";
    var text = dekTextFor(book);
    var dropSpan = document.createElement("span");
    dropSpan.className = "drop-cap";
    dropSpan.textContent = text.charAt(0);
    dek.appendChild(dropSpan);
    dek.appendChild(document.createTextNode(text.slice(1)));
    link.appendChild(dek);

    card.appendChild(link);

    var actions = document.createElement("div");
    actions.className = "pick-actions";
    var stars = document.createElement("span");
    stars.className = "stars";
    stars.innerHTML = starsMarkup(book);
    actions.appendChild(stars);
    actions.appendChild(buildClipButton(book));
    card.appendChild(actions);

    return card;
  }

  /* ------------------------------------------------------------------ */
  /* Filtering / sorting                                                  */
  /* ------------------------------------------------------------------ */

  function matchesSearch(book, needle) {
    if (book.title.toLowerCase().indexOf(needle) !== -1) {
      return true;
    }
    if (book.author.toLowerCase().indexOf(needle) !== -1) {
      return true;
    }
    if (book.genre.toLowerCase().indexOf(needle) !== -1) {
      return true;
    }
    if (
      book.tags &&
      book.tags.some(function (tag) {
        return tag.toLowerCase().indexOf(needle) !== -1;
      })
    ) {
      return true;
    }
    return false;
  }

  function matchesFilters(book) {
    if (state.search && !matchesSearch(book, state.search)) {
      return false;
    }
    if (state.genre && book.genre !== state.genre) {
      return false;
    }
    return true;
  }

  var sortComparators = {
    "title-asc": function (a, b) {
      return a.title.localeCompare(b.title);
    },
    "year-desc": function (a, b) {
      return numOrNegInfinity(b.year) - numOrNegInfinity(a.year);
    },
    "year-asc": function (a, b) {
      return numOrNegInfinity(a.year) - numOrNegInfinity(b.year);
    },
    "rating-desc": function (a, b) {
      return numOrNegInfinity(b.rating) - numOrNegInfinity(a.rating);
    },
    "author-asc": function (a, b) {
      return a.author.localeCompare(b.author);
    }
  };

  function computeResults() {
    var filtered = BOOKS.filter(matchesFilters);
    var comparator = sortComparators[state.sortBy] || sortComparators["title-asc"];
    filtered.sort(comparator);
    return filtered;
  }

  /* ------------------------------------------------------------------ */
  /* Rendering pipeline                                                    */
  /* ------------------------------------------------------------------ */

  function updateResultCount(count) {
    if (!resultCount) {
      return;
    }
    resultCount.replaceChildren();
    var mark = document.createElement("mark");
    mark.textContent = String(count);
    resultCount.appendChild(mark);
    resultCount.appendChild(
      document.createTextNode(" stor" + (count === 1 ? "y" : "ies") + " on file")
    );
  }

  function renderResults() {
    var results = computeResults();
    updateResultCount(results.length);

    if (results.length === 0) {
      bookGrid.replaceChildren();
      emptyState.hidden = false;
      return;
    }
    emptyState.hidden = true;

    var fragment = document.createDocumentFragment();
    results.forEach(function (book) {
      fragment.appendChild(createStoryCard(book));
    });
    bookGrid.replaceChildren(fragment);
  }

  /* ------------------------------------------------------------------ */
  /* Genre select population                                              */
  /* ------------------------------------------------------------------ */

  function populateGenreSelect() {
    if (!genreSelect) {
      return;
    }
    var genres = {};
    BOOKS.forEach(function (book) {
      genres[book.genre] = true;
    });
    var sorted = Object.keys(genres).sort(function (a, b) {
      return a.localeCompare(b);
    });
    var fragment = document.createDocumentFragment();
    sorted.forEach(function (genre) {
      var option = document.createElement("option");
      option.value = genre;
      option.textContent = sectionLabel(genre);
      fragment.appendChild(option);
    });
    genreSelect.appendChild(fragment);
  }

  /* ------------------------------------------------------------------ */
  /* Dateline (today's date, all caps)                                    */
  /* ------------------------------------------------------------------ */

  function renderDateline() {
    if (!datelineDate) {
      return;
    }
    try {
      var today = new Date();
      var formatted = today.toLocaleDateString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric"
      });
      datelineDate.textContent = formatted.toUpperCase();
    } catch (e) {
      datelineDate.textContent = "";
    }
  }

  /* ------------------------------------------------------------------ */
  /* Scrapbook panel                                                       */
  /* ------------------------------------------------------------------ */

  function hashRotation(id) {
    var h = 0;
    for (var i = 0; i < id.length; i++) {
      h = (h * 31 + id.charCodeAt(i)) | 0;
    }
    return (Math.abs(h) % 7) - 3; // -3..3 degrees
  }

  function formatClippedDate(iso) {
    try {
      var d = new Date(iso);
      return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    } catch (e) {
      return "";
    }
  }

  function buildClippingCard(entry, book) {
    var el = document.createElement("div");
    el.className = "clipping";
    el.style.transform = "rotate(" + hashRotation(book.id) + "deg)";

    var kicker = document.createElement("p");
    kicker.className = "clipping-kicker";
    kicker.textContent = sectionLabel(book.genre);
    el.appendChild(kicker);

    var title = document.createElement("h3");
    title.className = "clipping-title";
    title.textContent = book.title;
    el.appendChild(title);

    var byline = document.createElement("p");
    byline.className = "clipping-byline";
    byline.textContent = "By " + book.author;
    el.appendChild(byline);

    var stamp = document.createElement("span");
    stamp.className = "clipping-stamp";
    stamp.textContent = "Clipped " + formatClippedDate(entry.clippedAt);
    el.appendChild(stamp);

    var actions = document.createElement("div");
    actions.className = "clipping-actions";

    var link = document.createElement("a");
    link.className = "clipping-link";
    link.href = "book.html?id=" + encodeURIComponent(book.id);
    link.textContent = "Read full article →";
    actions.appendChild(link);

    var removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "unclip-btn";
    removeBtn.textContent = "Un-clip";
    removeBtn.setAttribute("aria-label", "Remove clipping: " + book.title);
    removeBtn.addEventListener("click", function () {
      toggleClip(book.id);
      renderResults();
      renderPicks();
    });
    actions.appendChild(removeBtn);

    el.appendChild(actions);
    return el;
  }

  function renderClippings() {
    if (!clippingsList) {
      return;
    }
    var entries = getClippings();
    if (!entries.length) {
      clippingsList.innerHTML = '<p class="clippings-empty">No clippings yet — snip an article.</p>';
      return;
    }
    var fragment = document.createDocumentFragment();
    entries
      .slice()
      .reverse()
      .forEach(function (entry) {
        var book = BOOKS.find(function (b) {
          return b.id === entry.id;
        });
        if (book) {
          fragment.appendChild(buildClippingCard(entry, book));
        }
      });
    clippingsList.replaceChildren(fragment);
  }

  function openScrapbook() {
    scrapbookPanel.hidden = false;
    scrapbookBackdrop.hidden = false;
    clippingsToggle.setAttribute("aria-expanded", "true");
    renderClippings();
    if (scrapbookClose) {
      scrapbookClose.focus();
    }
    document.addEventListener("keydown", onScrapbookKeydown);
  }

  function closeScrapbook() {
    scrapbookPanel.hidden = true;
    scrapbookBackdrop.hidden = true;
    clippingsToggle.setAttribute("aria-expanded", "false");
    document.removeEventListener("keydown", onScrapbookKeydown);
    clippingsToggle.focus();
  }

  function onScrapbookKeydown(event) {
    if (event.key === "Escape") {
      closeScrapbook();
    }
  }

  function bindScrapbookEvents() {
    if (clippingsToggle) {
      clippingsToggle.addEventListener("click", function () {
        if (scrapbookPanel.hidden) {
          openScrapbook();
        } else {
          closeScrapbook();
        }
      });
    }
    if (scrapbookClose) {
      scrapbookClose.addEventListener("click", closeScrapbook);
    }
    if (scrapbookBackdrop) {
      scrapbookBackdrop.addEventListener("click", closeScrapbook);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Toolbar events                                                       */
  /* ------------------------------------------------------------------ */

  function bindToolbarEvents() {
    if (searchInput) {
      searchInput.addEventListener("input", function () {
        state.search = searchInput.value.trim().toLowerCase();
        renderResults();
      });
    }
    if (genreSelect) {
      genreSelect.addEventListener("change", function () {
        state.genre = genreSelect.value;
        renderResults();
      });
    }
    if (sortSelect) {
      sortSelect.addEventListener("change", function () {
        state.sortBy = sortSelect.value;
        renderResults();
      });
    }
  }

  /* ------------------------------------------------------------------ */
  /* Boot                                                                  */
  /* ------------------------------------------------------------------ */

  function init() {
    renderDateline();
    updateClipBadge();
    bindScrapbookEvents();

    if (typeof BOOKS === "undefined" || !BOOKS.length) {
      if (resultCount) {
        resultCount.textContent = "The presses are silent — catalogue unavailable.";
      }
      if (picksGrid) {
        picksGrid.replaceChildren();
      }
      if (bookGrid) {
        bookGrid.replaceChildren();
      }
      if (emptyState) {
        emptyState.hidden = false;
        emptyState.textContent = "Could not load the catalogue.";
      }
      return;
    }

    populateGenreSelect();
    bindToolbarEvents();
    renderPicks();
    renderResults();
  }

  init();
})();

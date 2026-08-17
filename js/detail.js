/* ==========================================================================
   Variation H — "The Daily Reader"
   Article (detail) page logic: reads ?id= from the URL, renders the full
   feature — halftone cover, headline, byline, drop-capped body copy, pull
   quote, publication table, tags, prev/next pager, "More from this desk",
   and the Clip-to-Scrapbook button + panel (duplicated from main.js since
   this project has no shared module file).
   Plain global script, no modules — must run from file://.
   ========================================================================== */

(function () {
  "use strict";

  /* ------------------------------------------------------------------ */
  /* Constants                                                            */
  /* ------------------------------------------------------------------ */

  var CLIPPINGS_KEY = "daily-clippings";
  var RELATED_LIMIT = 8;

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
  /* DOM references                                                        */
  /* ------------------------------------------------------------------ */

  var articleRoot = document.getElementById("bookArticle");
  var relatedSection = document.getElementById("relatedSection");
  var relatedHeading = document.getElementById("relatedHeading");
  var relatedGrid = document.getElementById("relatedGrid");

  var clippingsToggle = document.getElementById("clippingsToggle");
  var clipCountBadge = document.getElementById("clipCountBadge");
  var scrapbookPanel = document.getElementById("scrapbookPanel");
  var scrapbookBackdrop = document.getElementById("scrapbookBackdrop");
  var scrapbookClose = document.getElementById("scrapbookClose");
  var clippingsList = document.getElementById("clippingsList");

  /* ------------------------------------------------------------------ */
  /* localStorage helpers (clippings) — mirrors js/main.js                */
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
      /* ignore */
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
    if (scrapbookPanel && !scrapbookPanel.hidden) {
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
  /* Shared helpers                                                        */
  /* ------------------------------------------------------------------ */

  function sectionLabel(genre) {
    return (SECTION_LABELS[genre] || genre + " Desk").toUpperCase();
  }

  function isPresent(value) {
    return value !== null && value !== undefined && value !== "";
  }

  function starsMarkup(book) {
    if (typeof book.rating !== "number") {
      return "<span>Unrated</span>";
    }
    return '<span class="star-fill">★</span> <span>' + book.rating.toFixed(1) + " / 5</span>";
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

  function buildClipButton(book, extraClass) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "clip-btn" + (extraClass ? " " + extraClass : "");

    function refresh() {
      var clipped = isClipped(book.id);
      btn.setAttribute("aria-pressed", clipped ? "true" : "false");
      btn.innerHTML = SCISSORS_SVG + "<span>" + (clipped ? "Clipped to scrapbook" : "Clip to scrapbook") + "</span>";
      btn.setAttribute(
        "aria-label",
        (clipped ? "Remove " : "Clip ") + book.title + (clipped ? " from" : " to") + " scrapbook"
      );
    }

    btn.addEventListener("click", function () {
      toggleClip(book.id);
      refresh();
    });

    refresh();
    btn.refreshClipState = refresh;
    return btn;
  }

  /* ------------------------------------------------------------------ */
  /* Resolve the requested book                                           */
  /* ------------------------------------------------------------------ */

  var params = new URLSearchParams(window.location.search);
  var requestedId = params.get("id");

  var book = null;
  if (typeof BOOKS !== "undefined" && requestedId) {
    book =
      BOOKS.find(function (b) {
        return b.id === requestedId;
      }) || null;
  }

  /* ------------------------------------------------------------------ */
  /* Not found                                                             */
  /* ------------------------------------------------------------------ */

  function renderNotFound() {
    document.title = "Story Not Found — The Daily Reader";
    articleRoot.innerHTML =
      '<section class="not-found">' +
      "<h1>Page 1, Column Missing</h1>" +
      "<p>We couldn't find a story matching that link. It may have been pulled from the edition or the address mistyped.</p>" +
      '<a class="back-link" href="index.html">← Return to the Catalogue</a>' +
      "</section>";
  }

  /* ------------------------------------------------------------------ */
  /* Neighbours (prev/next by catalogue order)                            */
  /* ------------------------------------------------------------------ */

  function getNeighbours(theBook) {
    if (typeof BOOKS === "undefined" || BOOKS.length <= 1) {
      return null;
    }
    var index = BOOKS.findIndex(function (b) {
      return b.id === theBook.id;
    });
    if (index === -1) {
      return null;
    }
    return {
      prev: BOOKS[(index - 1 + BOOKS.length) % BOOKS.length],
      next: BOOKS[(index + 1) % BOOKS.length]
    };
  }

  /* ------------------------------------------------------------------ */
  /* Main render                                                           */
  /* ------------------------------------------------------------------ */

  function renderArticle(theBook) {
    document.title = theBook.title + " — The Daily Reader";

    var fragment = document.createDocumentFragment();

    var layout = document.createElement("div");
    layout.className = "article-layout";
    layout.appendChild(buildMediaColumn(theBook));
    layout.appendChild(buildInfoColumn(theBook));
    fragment.appendChild(layout);

    var neighbours = getNeighbours(theBook);
    if (neighbours) {
      fragment.appendChild(buildPager(neighbours));
    }

    articleRoot.appendChild(fragment);

    if (neighbours) {
      bindKeyboardNav(neighbours);
    }

    renderRelated(theBook);
  }

  function buildMediaColumn(theBook) {
    var col = document.createElement("div");
    col.className = "article-media";
    col.appendChild(buildCover(theBook));

    var rating = document.createElement("p");
    rating.className = "article-rating";
    rating.innerHTML = starsMarkup(theBook);
    col.appendChild(rating);

    col.appendChild(buildClipButton(theBook, "article-clip-btn"));

    return col;
  }

  function buildInfoColumn(theBook) {
    var info = document.createElement("div");
    info.className = "article-info";

    var kicker = document.createElement("p");
    kicker.className = "article-kicker";
    kicker.textContent = sectionLabel(theBook.genre);
    info.appendChild(kicker);

    var title = document.createElement("h1");
    title.className = "article-title";
    title.textContent = theBook.title;
    info.appendChild(title);

    if (isPresent(theBook.subtitle)) {
      var subtitle = document.createElement("p");
      subtitle.className = "article-subtitle";
      subtitle.textContent = theBook.subtitle;
      info.appendChild(subtitle);
    }

    var byline = document.createElement("p");
    byline.className = "article-byline";
    byline.textContent =
      "By " + theBook.author + (isPresent(theBook.year) ? " · First printed " + theBook.year : "");
    info.appendChild(byline);

    info.appendChild(buildAboutSection(theBook));

    if (theBook.quote && isPresent(theBook.quote.text)) {
      info.appendChild(buildQuoteSection(theBook));
    }

    info.appendChild(buildMetaSection(theBook));

    if (theBook.tags && theBook.tags.length > 0) {
      info.appendChild(buildTagsSection(theBook));
    }

    return info;
  }

  function buildAboutSection(theBook) {
    var section = document.createElement("section");
    section.className = "article-section";

    var heading = document.createElement("h2");
    heading.className = "article-section-title";
    heading.textContent = "The Full Story";
    section.appendChild(heading);

    var body = document.createElement("div");
    body.className = "body-copy" + ((theBook.blurb || []).length > 1 ? " two-col" : "");

    var paragraphs = theBook.blurb && theBook.blurb.length ? theBook.blurb : ["No further details are on file for this title."];

    paragraphs.forEach(function (paragraph, index) {
      var p = document.createElement("p");
      if (index === 0 && paragraph.length > 0) {
        var dropSpan = document.createElement("span");
        dropSpan.className = "drop-cap";
        dropSpan.textContent = paragraph.charAt(0);
        p.appendChild(dropSpan);
        p.appendChild(document.createTextNode(paragraph.slice(1)));
      } else {
        p.textContent = paragraph;
      }
      body.appendChild(p);
    });

    section.appendChild(body);
    return section;
  }

  function buildQuoteSection(theBook) {
    var section = document.createElement("section");
    section.className = "article-section";

    var heading = document.createElement("h2");
    heading.className = "article-section-title";
    heading.textContent = "Quoted";
    section.appendChild(heading);

    var quote = document.createElement("blockquote");
    quote.className = "pull-quote";
    quote.appendChild(document.createTextNode("“" + theBook.quote.text + "”"));

    if (isPresent(theBook.quote.source)) {
      var cite = document.createElement("cite");
      cite.textContent = "— " + theBook.quote.source;
      quote.appendChild(cite);
    }

    section.appendChild(quote);
    return section;
  }

  function buildMetaSection(theBook) {
    var section = document.createElement("section");
    section.className = "article-section";

    var heading = document.createElement("h2");
    heading.className = "article-section-title";
    heading.textContent = "Publication Record";
    section.appendChild(heading);

    var table = document.createElement("table");
    table.className = "meta-table";

    var fields = [
      ["Published", isPresent(theBook.year) ? String(theBook.year) : null],
      ["Pages", isPresent(theBook.pages) ? theBook.pages.toLocaleString() : null],
      ["Section", theBook.genre],
      ["Publisher", isPresent(theBook.publisher) ? theBook.publisher : null],
      ["Language", theBook.language],
      ["ISBN", isPresent(theBook.isbn) ? theBook.isbn : null],
      ["Rating", typeof theBook.rating === "number" ? theBook.rating.toFixed(1) + " / 5" : "Unrated"]
    ];

    var tbody = document.createElement("tbody");
    fields.forEach(function (field) {
      if (!isPresent(field[1])) {
        return;
      }
      var row = document.createElement("tr");
      var th = document.createElement("th");
      th.scope = "row";
      th.textContent = field[0];
      var td = document.createElement("td");
      td.textContent = field[1];
      row.appendChild(th);
      row.appendChild(td);
      tbody.appendChild(row);
    });
    table.appendChild(tbody);

    section.appendChild(table);
    return section;
  }

  function buildTagsSection(theBook) {
    var section = document.createElement("section");
    section.className = "article-section";

    var heading = document.createElement("h2");
    heading.className = "article-section-title";
    heading.textContent = "Filed Under";
    section.appendChild(heading);

    var list = document.createElement("ul");
    list.className = "tag-list";

    theBook.tags.forEach(function (tag) {
      var li = document.createElement("li");
      li.textContent = tag;
      list.appendChild(li);
    });

    section.appendChild(list);
    return section;
  }

  /* ------------------------------------------------------------------ */
  /* Related ("More from this desk")                                       */
  /* ------------------------------------------------------------------ */

  function renderRelated(theBook) {
    if (!relatedSection || !relatedGrid || typeof BOOKS === "undefined") {
      return;
    }

    var related = BOOKS.filter(function (b) {
      return b.genre === theBook.genre && b.id !== theBook.id;
    }).slice(0, RELATED_LIMIT);

    if (!related.length) {
      relatedSection.hidden = true;
      return;
    }

    relatedHeading.textContent = "More From " + sectionLabel(theBook.genre);

    var fragment = document.createDocumentFragment();
    related.forEach(function (relatedBook) {
      fragment.appendChild(buildRelatedCard(relatedBook));
    });
    relatedGrid.replaceChildren(fragment);
    relatedSection.hidden = false;
  }

  function buildRelatedCard(relatedBook) {
    var card = document.createElement("article");
    card.className = "story-card";

    var link = document.createElement("a");
    link.className = "story-link";
    link.href = "book.html?id=" + encodeURIComponent(relatedBook.id);
    link.setAttribute("aria-label", relatedBook.title + " by " + relatedBook.author);

    link.appendChild(buildCover(relatedBook));

    var kicker = document.createElement("p");
    kicker.className = "kicker";
    kicker.textContent = sectionLabel(relatedBook.genre);
    link.appendChild(kicker);

    var headline = document.createElement("h3");
    headline.className = "headline";
    headline.textContent = relatedBook.title;
    link.appendChild(headline);

    var byline = document.createElement("p");
    byline.className = "byline";
    byline.textContent = "By " + relatedBook.author;
    link.appendChild(byline);

    card.appendChild(link);

    var actions = document.createElement("div");
    actions.className = "story-actions";
    var stars = document.createElement("span");
    stars.className = "stars";
    stars.innerHTML = starsMarkup(relatedBook);
    actions.appendChild(stars);
    actions.appendChild(buildClipButton(relatedBook));
    card.appendChild(actions);

    return card;
  }

  /* ------------------------------------------------------------------ */
  /* Prev / next pager                                                     */
  /* ------------------------------------------------------------------ */

  function buildPager(neighbours) {
    var nav = document.createElement("nav");
    nav.className = "article-pager";
    nav.setAttribute("aria-label", "Story navigation");

    nav.appendChild(buildPagerLink("prev", neighbours.prev));
    nav.appendChild(buildPagerLink("next", neighbours.next));

    return nav;
  }

  function buildPagerLink(direction, neighbour) {
    var isPrev = direction === "prev";
    var link = document.createElement("a");
    link.className = "pager-link " + (isPrev ? "pager-prev" : "pager-next");
    link.href = "book.html?id=" + encodeURIComponent(neighbour.id);
    link.setAttribute("aria-label", (isPrev ? "Previous story: " : "Next story: ") + neighbour.title);

    var label = document.createElement("span");
    label.textContent = isPrev ? "← Previous" : "Next →";
    link.appendChild(label);

    var pagerTitle = document.createElement("span");
    pagerTitle.className = "pager-title";
    pagerTitle.textContent = neighbour.title;
    link.appendChild(pagerTitle);

    return link;
  }

  function bindKeyboardNav(neighbours) {
    document.addEventListener("keydown", function (event) {
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) {
        return;
      }
      var target = event.target;
      var tag = target && target.tagName;
      if ((target && target.isContentEditable) || tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
        return;
      }
      if (event.key === "ArrowLeft") {
        window.location.href = "book.html?id=" + encodeURIComponent(neighbours.prev.id);
      } else if (event.key === "ArrowRight") {
        window.location.href = "book.html?id=" + encodeURIComponent(neighbours.next.id);
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* Scrapbook panel (mirrors js/main.js)                                  */
  /* ------------------------------------------------------------------ */

  function hashRotation(id) {
    var h = 0;
    for (var i = 0; i < id.length; i++) {
      h = (h * 31 + id.charCodeAt(i)) | 0;
    }
    return (Math.abs(h) % 7) - 3;
  }

  function formatClippedDate(iso) {
    try {
      var d = new Date(iso);
      return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    } catch (e) {
      return "";
    }
  }

  function buildClippingCard(entry, theBook) {
    var el = document.createElement("div");
    el.className = "clipping";
    el.style.transform = "rotate(" + hashRotation(theBook.id) + "deg)";

    var kicker = document.createElement("p");
    kicker.className = "clipping-kicker";
    kicker.textContent = sectionLabel(theBook.genre);
    el.appendChild(kicker);

    var title = document.createElement("h3");
    title.className = "clipping-title";
    title.textContent = theBook.title;
    el.appendChild(title);

    var byline = document.createElement("p");
    byline.className = "clipping-byline";
    byline.textContent = "By " + theBook.author;
    el.appendChild(byline);

    var stamp = document.createElement("span");
    stamp.className = "clipping-stamp";
    stamp.textContent = "Clipped " + formatClippedDate(entry.clippedAt);
    el.appendChild(stamp);

    var actions = document.createElement("div");
    actions.className = "clipping-actions";

    var link = document.createElement("a");
    link.className = "clipping-link";
    link.href = "book.html?id=" + encodeURIComponent(theBook.id);
    link.textContent = "Read full article →";
    actions.appendChild(link);

    var removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "unclip-btn";
    removeBtn.textContent = "Un-clip";
    removeBtn.setAttribute("aria-label", "Remove clipping: " + theBook.title);
    removeBtn.addEventListener("click", function () {
      toggleClip(theBook.id);
      renderClippings();
      // If this clipping belongs to the book currently on screen, sync its
      // own Clip button state (toggleClip already flipped the localStorage
      // record; this just repaints that one button to match).
      if (book && theBook.id === book.id) {
        var btn = articleRoot.querySelector(".article-clip-btn");
        if (btn && typeof btn.refreshClipState === "function") {
          btn.refreshClipState();
        }
      }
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
        var relatedBook =
          typeof BOOKS !== "undefined"
            ? BOOKS.find(function (b) {
                return b.id === entry.id;
              })
            : null;
        if (relatedBook) {
          fragment.appendChild(buildClippingCard(entry, relatedBook));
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
  /* Boot                                                                  */
  /* ------------------------------------------------------------------ */

  updateClipBadge();
  bindScrapbookEvents();

  if (!book) {
    renderNotFound();
  } else {
    renderArticle(book);
  }
})();

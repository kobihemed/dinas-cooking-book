/**
 * ספר המתכונים הדיגיטלי של סבתא דינה
 * דפדוף אינטראקטיבי, תוכן עניינים אוטומטי וחיפוש טקסט מלא
 */
(function () {
  "use strict";

  const data = window.BOOK_DATA;
  if (!data || !Array.isArray(data.pages) || data.pages.length === 0) {
    console.error("BOOK_DATA לא נמצא או ריק.");
    return;
  }

  // ---------- Application State ----------
  const state = {
    currentPageIndex: 0,
    activeRecipeId: null,
    viewMode: "split", // 'split' | 'image'
    textMode: "structured", // 'structured' | 'raw'
    activeQuery: "",
    tocFilter: "",
    tocOpen: window.innerWidth > 1060,
    searchFocusIndex: -1,
    currentSearchResults: [],
    lightboxZoom: 1,
    isFlipping: false
  };

  // ---------- DOM References ----------
  const el = {
    bookTitle: document.getElementById("bookTitle"),
    bookSubtitle: document.getElementById("bookSubtitle"),
    occasionBadge: document.getElementById("occasionBadge"),

    tocToggleBtn: document.getElementById("tocToggleBtn"),
    tocCloseMobile: document.getElementById("tocCloseMobile"),
    tocSidebar: document.getElementById("tocSidebar"),
    drawerBackdrop: document.getElementById("drawerBackdrop"),
    tocStats: document.getElementById("tocStats"),
    tocFilterInput: document.getElementById("tocFilterInput"),
    tocList: document.getElementById("tocList"),

    searchWrapper: document.getElementById("searchWrapper"),
    searchInput: document.getElementById("searchInput"),
    searchClearBtn: document.getElementById("searchClearBtn"),
    searchResultsPanel: document.getElementById("searchResultsPanel"),
    searchResultsCount: document.getElementById("searchResultsCount"),
    searchResultsList: document.getElementById("searchResultsList"),

    activeSearchBanner: document.getElementById("activeSearchBanner"),
    activeSearchTerm: document.getElementById("activeSearchTerm"),
    clearHighlightBtn: document.getElementById("clearHighlightBtn"),

    modeSplitBtn: document.getElementById("modeSplitBtn"),
    modeImageBtn: document.getElementById("modeImageBtn"),
    openBook: document.getElementById("openBook"),
    pageFlipOverlay: document.getElementById("pageFlipOverlay"),

    prevPageBtn: document.getElementById("prevPageBtn"),
    nextPageBtn: document.getElementById("nextPageBtn"),
    mobilePrevBtn: document.getElementById("mobilePrevBtn"),
    mobileNextBtn: document.getElementById("mobileNextBtn"),
    mobilePageIndicator: document.getElementById("mobilePageIndicator"),

    imagePageBadge: document.getElementById("imagePageBadge"),
    imageSectionName: document.getElementById("imageSectionName"),
    pageImageFrame: document.getElementById("pageImageFrame"),
    pageImage: document.getElementById("pageImage"),
    pageFileName: document.getElementById("pageFileName"),
    pageCounter: document.getElementById("pageCounter"),
    zoomImageBtn: document.getElementById("zoomImageBtn"),

    tabStructured: document.getElementById("tabStructured"),
    tabRaw: document.getElementById("tabRaw"),
    printPageBtn: document.getElementById("printPageBtn"),
    extractedContent: document.getElementById("extractedContent"),
    thumbnailStrip: document.getElementById("thumbnailStrip"),
    brandHomeLink: document.getElementById("brandHomeLink"),

    lightboxModal: document.getElementById("lightboxModal"),
    lightboxTitle: document.getElementById("lightboxTitle"),
    lightboxImg: document.getElementById("lightboxImg"),
    lbZoomIn: document.getElementById("lbZoomIn"),
    lbZoomOut: document.getElementById("lbZoomOut"),
    lbZoomReset: document.getElementById("lbZoomReset"),
    lbZoomLabel: document.getElementById("lbZoomLabel"),
    lbPrevBtn: document.getElementById("lbPrevBtn"),
    lbNextBtn: document.getElementById("lbNextBtn"),
    lbCloseBtn: document.getElementById("lbCloseBtn"),

    toast: document.getElementById("toast")
  };

  // ---------- Text Normalization & Search Index ----------
  function normalizeHebrew(str) {
    if (!str) return "";
    return str
      .toLowerCase()
      .replace(/[\u0591-\u05C7]/g, "") // remove niqqud
      .replace(/[״"׳'`.,:;!?()[\]{}\-–—\/\\]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function highlightText(text, query) {
    const raw = String(text || "");
    const terms = getQueryTokens(query);
    if (!terms.length) return escapeHtml(raw);

    const uniqueTerms = Array.from(new Set(terms)).sort((a, b) => b.length - a.length);
    const pattern = uniqueTerms.map(escapeRegExp).join("|");
    if (!pattern) return escapeHtml(raw);

    const regex = new RegExp(`(${pattern})`, "gi");
    const parts = raw.split(regex);
    return parts
      .map((part, i) =>
        i % 2 === 1 ? `<mark class="search-hit">${escapeHtml(part)}</mark>` : escapeHtml(part)
      )
      .join("");
  }

  function getQueryTokens(query) {
    const clean = normalizeHebrew(query);
    if (!clean) return [];
    return clean.split(" ").filter((t) => t.length >= 1);
  }

  // Build searchable index from all pages, recipes, and family notes
  const searchIndex = [];
  const tocEntries = [];

  function buildIndexes() {
    searchIndex.length = 0;
    tocEntries.length = 0;

    data.pages.forEach((page, pageIndex) => {
      const notesText = (page.notes || [])
        .map((n) => `${n.text} ${n.author || ""}`)
        .join("\n");

      (page.recipes || []).forEach((recipe) => {
        const ingredientsText = (recipe.ingredients || []).join(" ");
        const instructionsText = (recipe.instructions || []).join(" ");
        const paragraphsText = (recipe.paragraphs || []).join(" ");
        const keywordsText = (recipe.keywords || []).join(" ");

        const bodyText = [
          recipe.subtitle || "",
          ingredientsText,
          instructionsText,
          paragraphsText,
          recipe.servingTip || "",
          recipe.verbatim || ""
        ]
          .filter(Boolean)
          .join("\n");

        const fullSearchable = normalizeHebrew(
          [
            recipe.title,
            recipe.subtitle,
            recipe.category,
            page.section,
            page.label,
            bodyText,
            keywordsText,
            notesText
          ].join(" ")
        );

        const entry = {
          type: "recipe",
          id: recipe.id,
          title: recipe.title,
          subtitle: recipe.subtitle || "",
          section: recipe.category || page.section || "כללי",
          pageIndex,
          pageNumber: page.pageNumber,
          pageLabel: page.label,
          image: page.image,
          isDedication: Boolean(recipe.isDedication),
          isTip: Boolean(recipe.isTip),
          normTitle: normalizeHebrew(recipe.title),
          normKeywords: normalizeHebrew(keywordsText),
          normFull: fullSearchable,
          snippetSource: [
            recipe.subtitle || "",
            ...(recipe.ingredients || []),
            ...(recipe.instructions || []),
            ...(recipe.paragraphs || []),
            recipe.servingTip || "",
            notesText
          ]
            .filter(Boolean)
            .join(" • ")
        };

        searchIndex.push(entry);
        tocEntries.push(entry);
      });
    });
  }

  function runSearch(query) {
    const tokens = getQueryTokens(query);
    if (!tokens.length) return [];

    const fullNormQuery = tokens.join(" ");
    const matches = [];

    for (const item of searchIndex) {
      // Every token must match somewhere in the indexed entry
      const allMatch = tokens.every((tok) => item.normFull.includes(tok));
      if (!allMatch) continue;

      let score = 10;
      if (item.normTitle === fullNormQuery) score += 100;
      else if (item.normTitle.includes(fullNormQuery)) score += 60;
      else if (tokens.every((t) => item.normTitle.includes(t))) score += 45;

      if (tokens.some((t) => item.normKeywords.includes(t))) score += 15;
      if (!item.isDedication) score += 5;

      matches.push({
        ...item,
        score,
        snippet: buildSnippet(item.snippetSource, tokens)
      });
    }

    matches.sort((a, b) => b.score - a.score || a.pageIndex - b.pageIndex);
    return matches;
  }

  function buildSnippet(source, tokens) {
    if (!source) return "";
    const lower = source.toLowerCase();
    let firstIdx = -1;

    for (const t of tokens) {
      const idx = lower.indexOf(t);
      if (idx !== -1 && (firstIdx === -1 || idx < firstIdx)) {
        firstIdx = idx;
      }
    }

    if (firstIdx === -1) {
      return source.length > 130 ? source.slice(0, 130) + "..." : source;
    }

    const start = Math.max(0, firstIdx - 38);
    const end = Math.min(source.length, firstIdx + 95);
    const prefix = start > 0 ? "..." : "";
    const suffix = end < source.length ? "..." : "";
    return prefix + source.slice(start, end).trim() + suffix;
  }

  // ---------- Render Table of Contents ----------
  function renderTOC() {
    const filterNorm = normalizeHebrew(state.tocFilter);
    const recipeCount = tocEntries.filter((e) => !e.isDedication && !e.isTip).length;
    el.tocStats.textContent = `${data.pages.length} עמודים • ${recipeCount} מתכונים`;

    // Group entries by section preserving book order
    const sections = [];
    const sectionMap = new Map();

    tocEntries.forEach((entry) => {
      if (
        filterNorm &&
        !entry.normTitle.includes(filterNorm) &&
        !normalizeHebrew(entry.section).includes(filterNorm) &&
        !entry.normFull.includes(filterNorm)
      ) {
        return;
      }

      if (!sectionMap.has(entry.section)) {
        const group = { name: entry.section, items: [] };
        sectionMap.set(entry.section, group);
        sections.push(group);
      }
      sectionMap.get(entry.section).items.push(entry);
    });

    if (!sections.length) {
      el.tocList.innerHTML = `<div class="search-empty">לא נמצאו מתכונים התואמים לסינון</div>`;
      return;
    }

    const currentPage = data.pages[state.currentPageIndex];
    const html = sections
      .map((sec) => {
        const itemsHtml = sec.items
          .map((item) => {
            const isActive =
              state.activeRecipeId
                ? item.id === state.activeRecipeId
                : item.pageIndex === state.currentPageIndex &&
                  currentPage.recipes[0] &&
                  currentPage.recipes[0].id === item.id;

            return `
              <button
                type="button"
                class="toc-item ${isActive ? "active" : ""}"
                data-page-index="${item.pageIndex}"
                data-recipe-id="${escapeHtml(item.id)}"
              >
                <span class="toc-item-main">
                  <span class="toc-item-title">${escapeHtml(item.title)}</span>
                  ${item.subtitle ? `<span class="toc-item-sub">${escapeHtml(item.subtitle)}</span>` : ""}
                </span>
                <span class="toc-item-page">${escapeHtml(item.pageLabel)}</span>
              </button>
            `;
          })
          .join("");

        return `
          <div class="toc-section">
            <div class="toc-section-title">${escapeHtml(sec.name)}</div>
            ${itemsHtml}
          </div>
        `;
      })
      .join("");

    el.tocList.innerHTML = html;
  }

  // ---------- Render Thumbnail Strip ----------
  function renderThumbnails() {
    el.thumbnailStrip.innerHTML = data.pages
      .map((page, idx) => {
        const titles = (page.recipes || []).map((r) => r.title).join(", ");
        return `
          <button
            type="button"
            class="thumb-btn ${idx === state.currentPageIndex ? "active" : ""}"
            data-page-index="${idx}"
            role="listitem"
            title="${escapeHtml(page.pageTitle || page.label)}"
          >
            <img class="thumb-img" src="${escapeHtml(page.image)}" alt="${escapeHtml(page.label)}" loading="lazy" />
            <span class="thumb-meta">
              <span class="thumb-label">${escapeHtml(page.label)}</span>
              <span class="thumb-sub">${escapeHtml(titles || page.section)}</span>
            </span>
          </button>
        `;
      })
      .join("");
  }

  // ---------- Render Active Page ----------
  function renderCurrentPage(options = {}) {
    const page = data.pages[state.currentPageIndex];
    if (!page) return;

    // Update Image Leaf
    el.imagePageBadge.textContent = page.label;
    el.imageSectionName.textContent = page.section || "";
    el.pageImage.src = page.image;
    el.pageImage.alt = `${page.label} — ${page.pageTitle || ""}`;
    el.pageFileName.textContent = page.image;
    el.pageCounter.textContent = `עמוד ${state.currentPageIndex + 1} מתוך ${data.pages.length}`;
    el.mobilePageIndicator.textContent = `${state.currentPageIndex + 1} / ${data.pages.length}`;

    // Update navigation disabled states
    const atStart = state.currentPageIndex <= 0;
    const atEnd = state.currentPageIndex >= data.pages.length - 1;
    el.prevPageBtn.disabled = atStart;
    el.nextPageBtn.disabled = atEnd;
    el.mobilePrevBtn.disabled = atStart;
    el.mobileNextBtn.disabled = atEnd;

    // Update search highlight banner
    if (state.activeQuery.trim()) {
      el.activeSearchBanner.hidden = false;
      el.activeSearchTerm.textContent = `"${state.activeQuery.trim()}"`;
    } else {
      el.activeSearchBanner.hidden = true;
    }

    // Update Extracted Text Leaf
    renderExtractedText(page);

    // Update TOC & Thumbnails active states
    renderTOC();
    document.querySelectorAll(".thumb-btn").forEach((btn) => {
      const idx = Number(btn.dataset.pageIndex);
      const isAct = idx === state.currentPageIndex;
      btn.classList.toggle("active", isAct);
      if (isAct) {
        btn.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
      }
    });

    // Update Lightbox if open
    if (!el.lightboxModal.hidden) {
      updateLightboxImage();
    }

    // Scroll to requested recipe card if specified
    if (options.focusRecipeId) {
      requestAnimationFrame(() => {
        const target = el.extractedContent.querySelector(
          `[data-recipe-card="${CSS.escape(options.focusRecipeId)}"]`
        );
        if (target) {
          target.scrollIntoView({ behavior: "smooth", block: "start" });
          target.classList.remove("is-highlighted");
          void target.offsetWidth;
          target.classList.add("is-highlighted");
        }
      });
    } else {
      el.extractedContent.scrollTop = 0;
    }

    // Sync URL hash cleanly
    updateUrlHash();
  }

  function renderExtractedText(page) {
    const query = state.activeQuery;

    if (state.textMode === "raw") {
      el.extractedContent.innerHTML = `
        <p class="raw-text-caption">הטקסט המלא כפי שחולץ מתוך ${escapeHtml(page.label)} (${escapeHtml(page.image)}):</p>
        <div class="raw-text-box">${highlightText(page.rawText || "", query)}</div>
      `;
      return;
    }

    const parts = [];

    if (page.section) {
      parts.push(`<div class="page-section-heading">${highlightText(page.section, query)}</div>`);
    }

    (page.recipes || []).forEach((recipe) => {
      if (recipe.isDedication || recipe.isTip) {
        const paragraphsHtml = (recipe.paragraphs || [])
          .map((p) => `<p>${highlightText(p, query)}</p>`)
          .join("");

        const cardClass = recipe.isTip ? "recipe-card tip-card" : "recipe-card dedication-card";
        const bodyClass = recipe.isTip ? "tip-card-body" : "dedication-body";

        parts.push(`
          <article class="${cardClass}" data-recipe-card="${escapeHtml(recipe.id)}">
            <div class="recipe-card-header">
              <div>
                ${recipe.isTip ? `<span class="tip-pill">טיפ!</span>` : ""}
                <h2 class="recipe-title">${highlightText(recipe.title, query)}</h2>
                ${recipe.subtitle ? `<p class="recipe-subtitle">${highlightText(recipe.subtitle, query)}</p>` : ""}
              </div>
              <button type="button" class="recipe-copy-btn" data-copy-recipe="${escapeHtml(recipe.id)}" title="העתק טקסט">
                העתק
              </button>
            </div>
            <div class="${bodyClass}">${paragraphsHtml}</div>
          </article>
        `);
        return;
      }

      const ingredientsHtml = (recipe.ingredients || []).length
        ? `
          <h3 class="recipe-subhead">מרכיבים</h3>
          <ul class="recipe-ingredients">
            ${recipe.ingredients.map((ing) => `<li>${highlightText(ing, query)}</li>`).join("")}
          </ul>
        `
        : "";

      const stepsHtml = (recipe.instructions || []).length
        ? `
          <h3 class="recipe-subhead">אופן ההכנה</h3>
          <ol class="recipe-steps">
            ${recipe.instructions.map((step) => `<li>${highlightText(step, query)}</li>`).join("")}
          </ol>
        `
        : "";

      const tipHtml = recipe.servingTip
        ? `<div class="recipe-tip"><strong>הגשה:</strong> ${highlightText(recipe.servingTip, query)}</div>`
        : "";

      parts.push(`
        <article class="recipe-card" data-recipe-card="${escapeHtml(recipe.id)}">
          <div class="recipe-card-header">
            <div>
              <h2 class="recipe-title">${highlightText(recipe.title, query)}</h2>
              ${recipe.subtitle ? `<p class="recipe-subtitle">${highlightText(recipe.subtitle, query)}</p>` : ""}
            </div>
            <button type="button" class="recipe-copy-btn" data-copy-recipe="${escapeHtml(recipe.id)}" title="העתק מתכון לווטסאפ או רשימת קניות">
              העתק מתכון
            </button>
          </div>
          ${ingredientsHtml}
          ${stepsHtml}
          ${tipHtml}
        </article>
      `);
    });

    (page.notes || []).forEach((note) => {
      parts.push(`
        <aside class="family-note-card">
          <div class="family-note-label">זיכרון משפחתי מהספר</div>
          <p class="family-note-text">${highlightText(note.text, query)}</p>
          ${note.author ? `<div class="family-note-author">— ${highlightText(note.author, query)}</div>` : ""}
        </aside>
      `);
    });

    el.extractedContent.innerHTML = parts.join("");
  }

  // ---------- Page Turning with 3D Flip Animation ----------
  function goToPage(targetIndex, options = {}) {
    const clamped = Math.max(0, Math.min(data.pages.length - 1, targetIndex));
    const recipeId = options.recipeId || null;

    if (clamped === state.currentPageIndex) {
      state.activeRecipeId = recipeId;
      if (recipeId && state.viewMode === "image") {
        setViewMode("split");
      }
      renderCurrentPage({ focusRecipeId: recipeId });
      return;
    }

    const direction = clamped > state.currentPageIndex ? "next" : "prev";
    state.currentPageIndex = clamped;
    state.activeRecipeId = recipeId;

    if (recipeId && state.viewMode === "image") {
      setViewMode("split");
    }

    if (options.animate !== false) {
      triggerFlipAnimation(direction);
    }

    renderCurrentPage({ focusRecipeId: recipeId });
  }

  function triggerFlipAnimation(direction) {
    const overlay = el.pageFlipOverlay;
    overlay.classList.remove("flipping-next", "flipping-prev");
    void overlay.offsetWidth; // restart CSS animation cleanly
    overlay.classList.add(direction === "next" ? "flipping-next" : "flipping-prev");

    clearTimeout(triggerFlipAnimation._timer);
    triggerFlipAnimation._timer = setTimeout(() => {
      overlay.classList.remove("flipping-next", "flipping-prev");
    }, 540);
  }

  // ---------- Search Dropdown UI ----------
  function renderSearchDropdown(query) {
    const trimmed = query.trim();
    el.searchClearBtn.hidden = !trimmed;

    if (!trimmed) {
      closeSearchDropdown();
      return;
    }

    const results = runSearch(trimmed);
    state.currentSearchResults = results;
    state.searchFocusIndex = results.length ? 0 : -1;

    el.searchResultsPanel.hidden = false;
    el.searchInput.setAttribute("aria-expanded", "true");
    el.searchResultsCount.textContent =
      results.length === 1 ? "נמצאה תוצאה אחת" : `נמצאו ${results.length} תוצאות`;

    if (!results.length) {
      el.searchResultsList.innerHTML = `
        <div class="search-empty">
          לא נמצאו תוצאות עבור "<strong>${escapeHtml(trimmed)}</strong>".<br />
          נסו מילה אחרת כמו: קציצות, תרד, לוביה, סמבוסק, בשר או בהרט.
        </div>
      `;
      return;
    }

    el.searchResultsList.innerHTML = results
      .map(
        (res, idx) => `
          <button
            type="button"
            class="search-result-item ${idx === state.searchFocusIndex ? "is-focused" : ""}"
            role="option"
            data-result-index="${idx}"
          >
            <div class="search-result-top">
              <span class="search-result-title">${highlightText(res.title, trimmed)}</span>
              <span class="search-result-page">${escapeHtml(res.pageLabel)}</span>
            </div>
            <div class="search-result-snippet">${highlightText(res.snippet, trimmed)}</div>
          </button>
        `
      )
      .join("");
  }

  function closeSearchDropdown() {
    el.searchResultsPanel.hidden = true;
    el.searchInput.setAttribute("aria-expanded", "false");
    state.searchFocusIndex = -1;
  }

  function selectSearchResult(result) {
    if (!result) return;
    state.activeQuery = el.searchInput.value.trim();
    closeSearchDropdown();
    goToPage(result.pageIndex, { recipeId: result.id, animate: true });
    if (window.innerWidth <= 1060) {
      setTocOpen(false);
    }
  }

  // ---------- View Modes & Sidebar ----------
  function setViewMode(mode) {
    state.viewMode = mode === "image" ? "image" : "split";
    el.openBook.dataset.mode = state.viewMode;
    el.modeSplitBtn.classList.toggle("active", state.viewMode === "split");
    el.modeImageBtn.classList.toggle("active", state.viewMode === "image");
  }

  function setTextMode(mode) {
    state.textMode = mode === "raw" ? "raw" : "structured";
    el.tabStructured.classList.toggle("active", state.textMode === "structured");
    el.tabStructured.setAttribute("aria-selected", String(state.textMode === "structured"));
    el.tabRaw.classList.toggle("active", state.textMode === "raw");
    el.tabRaw.setAttribute("aria-selected", String(state.textMode === "raw"));
    renderExtractedText(data.pages[state.currentPageIndex]);
  }

  function setTocOpen(open) {
    state.tocOpen = Boolean(open);
    el.tocSidebar.classList.toggle("collapsed", !state.tocOpen);
    el.tocToggleBtn.setAttribute("aria-expanded", String(state.tocOpen));
    const isMobileOverlay = window.innerWidth <= 1060;
    el.drawerBackdrop.hidden = !(state.tocOpen && isMobileOverlay);
  }

  // ---------- Copy Recipe to Clipboard ----------
  function copyRecipeById(recipeId) {
    const page = data.pages[state.currentPageIndex];
    const recipe = (page.recipes || []).find((r) => r.id === recipeId);
    if (!recipe) return;

    const lines = [`📖 ${recipe.title} — ${data.meta.subtitle}`];
    if (recipe.subtitle) lines.push(recipe.subtitle);
    lines.push("");

    if ((recipe.isDedication || recipe.isTip) && recipe.paragraphs) {
      lines.push(recipe.paragraphs.join("\n\n"));
    } else {
      if (recipe.ingredients && recipe.ingredients.length) {
        lines.push("מרכיבים:");
        recipe.ingredients.forEach((ing) => lines.push(`• ${ing}`));
        lines.push("");
      }
      if (recipe.instructions && recipe.instructions.length) {
        lines.push("אופן ההכנה:");
        recipe.instructions.forEach((step, i) => lines.push(`${i + 1}. ${step}`));
      }
      if (recipe.servingTip) {
        lines.push("", `הגשה: ${recipe.servingTip}`);
      }
    }

    const text = lines.join("\n");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => showToast(`"${recipe.title}" הועתק בהצלחה!`),
        () => fallbackCopy(text, recipe.title)
      );
    } else {
      fallbackCopy(text, recipe.title);
    }
  }

  function fallbackCopy(text, title) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      showToast(`"${title}" הועתק בהצלחה!`);
    } catch (_) {
      showToast("לא ניתן להעתיק אוטומטית בדפדפן זה");
    }
    document.body.removeChild(ta);
  }

  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.hidden = false;
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      el.toast.hidden = true;
    }, 2600);
  }

  // ---------- Lightbox Zoom Viewer ----------
  function openLightbox() {
    state.lightboxZoom = 1;
    el.lightboxModal.hidden = false;
    updateLightboxImage();
    el.lbCloseBtn.focus();
  }

  function closeLightbox() {
    el.lightboxModal.hidden = true;
  }

  function updateLightboxImage() {
    const page = data.pages[state.currentPageIndex];
    el.lightboxImg.src = page.image;
    el.lightboxImg.alt = page.pageTitle || page.label;
    el.lightboxTitle.textContent = `${page.label} — ${page.pageTitle || page.section}`;
    el.lbPrevBtn.disabled = state.currentPageIndex <= 0;
    el.lbNextBtn.disabled = state.currentPageIndex >= data.pages.length - 1;
    applyLightboxZoom();
  }

  function applyLightboxZoom() {
    el.lightboxImg.style.transform = `scale(${state.lightboxZoom})`;
    el.lbZoomLabel.textContent = `${Math.round(state.lightboxZoom * 100)}%`;
  }

  // ---------- URL Hash Sync ----------
  function updateUrlHash() {
    const page = data.pages[state.currentPageIndex];
    const params = new URLSearchParams();
    params.set("page", String(page.pageNumber));
    if (state.activeRecipeId) {
      params.set("recipe", state.activeRecipeId);
    }
    const newHash = "#" + params.toString();
    if (window.location.hash !== newHash) {
      history.replaceState(null, "", newHash);
    }
  }

  function applyInitialHash() {
    const raw = window.location.hash.replace(/^#/, "");
    if (!raw) return;
    const params = new URLSearchParams(raw);
    const recipeParam = params.get("recipe");
    const pageParam = params.get("page");

    if (recipeParam) {
      const found = tocEntries.find((e) => e.id === recipeParam);
      if (found) {
        state.currentPageIndex = found.pageIndex;
        state.activeRecipeId = found.id;
        return;
      }
    }

    if (pageParam !== null) {
      const idx = data.pages.findIndex((p) => String(p.pageNumber) === pageParam);
      if (idx !== -1) {
        state.currentPageIndex = idx;
      }
    }
  }

  // ---------- Event Listeners ----------
  function bindEvents() {
    // TOC toggle
    el.tocToggleBtn.addEventListener("click", () => setTocOpen(!state.tocOpen));
    el.tocCloseMobile.addEventListener("click", () => setTocOpen(false));
    el.drawerBackdrop.addEventListener("click", () => setTocOpen(false));

    // TOC filter & click
    el.tocFilterInput.addEventListener("input", (e) => {
      state.tocFilter = e.target.value;
      renderTOC();
    });

    el.tocList.addEventListener("click", (e) => {
      const item = e.target.closest(".toc-item");
      if (!item) return;
      const pageIndex = Number(item.dataset.pageIndex);
      const recipeId = item.dataset.recipeId;
      goToPage(pageIndex, { recipeId, animate: true });
      if (window.innerWidth <= 1060) {
        setTocOpen(false);
      }
    });

    // Brand home link
    el.brandHomeLink.addEventListener("click", (e) => {
      e.preventDefault();
      goToPage(0, { animate: true });
    });

    // Page turn buttons
    el.prevPageBtn.addEventListener("click", () => goToPage(state.currentPageIndex - 1));
    el.nextPageBtn.addEventListener("click", () => goToPage(state.currentPageIndex + 1));
    el.mobilePrevBtn.addEventListener("click", () => goToPage(state.currentPageIndex - 1));
    el.mobileNextBtn.addEventListener("click", () => goToPage(state.currentPageIndex + 1));

    // Thumbnails
    el.thumbnailStrip.addEventListener("click", (e) => {
      const btn = e.target.closest(".thumb-btn");
      if (!btn) return;
      goToPage(Number(btn.dataset.pageIndex), { animate: true });
    });

    // View mode toggle
    el.modeSplitBtn.addEventListener("click", () => setViewMode("split"));
    el.modeImageBtn.addEventListener("click", () => setViewMode("image"));

    // Text mode tabs
    el.tabStructured.addEventListener("click", () => setTextMode("structured"));
    el.tabRaw.addEventListener("click", () => setTextMode("raw"));

    // Print
    el.printPageBtn.addEventListener("click", () => window.print());

    // Copy recipe buttons (delegated)
    el.extractedContent.addEventListener("click", (e) => {
      const copyBtn = e.target.closest("[data-copy-recipe]");
      if (!copyBtn) return;
      copyRecipeById(copyBtn.dataset.copyRecipe);
    });

    // Search input & keyboard navigation
    el.searchInput.addEventListener("input", (e) => {
      const val = e.target.value;
      state.activeQuery = val.trim();
      renderSearchDropdown(val);
      renderExtractedText(data.pages[state.currentPageIndex]);
      el.activeSearchBanner.hidden = !state.activeQuery;
      if (state.activeQuery) {
        el.activeSearchTerm.textContent = `"${state.activeQuery}"`;
      }
    });

    el.searchInput.addEventListener("focus", () => {
      if (el.searchInput.value.trim()) {
        renderSearchDropdown(el.searchInput.value);
      }
    });

    el.searchInput.addEventListener("keydown", (e) => {
      const results = state.currentSearchResults;
      if (e.key === "Escape") {
        closeSearchDropdown();
        el.searchInput.blur();
        return;
      }
      if (!results.length || el.searchResultsPanel.hidden) return;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        state.searchFocusIndex = (state.searchFocusIndex + 1) % results.length;
        updateFocusedSearchResult();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        state.searchFocusIndex = (state.searchFocusIndex - 1 + results.length) % results.length;
        updateFocusedSearchResult();
      } else if (e.key === "Enter") {
        e.preventDefault();
        selectSearchResult(results[state.searchFocusIndex] || results[0]);
      }
    });

    el.searchResultsList.addEventListener("click", (e) => {
      const btn = e.target.closest(".search-result-item");
      if (!btn) return;
      const idx = Number(btn.dataset.resultIndex);
      selectSearchResult(state.currentSearchResults[idx]);
    });

    el.searchClearBtn.addEventListener("click", clearSearch);
    el.clearHighlightBtn.addEventListener("click", clearSearch);

    // Close search dropdown when clicking outside
    document.addEventListener("click", (e) => {
      if (!el.searchWrapper.contains(e.target)) {
        closeSearchDropdown();
      }
    });

    // Lightbox events
    el.pageImageFrame.addEventListener("click", openLightbox);
    el.zoomImageBtn.addEventListener("click", openLightbox);
    el.lbCloseBtn.addEventListener("click", closeLightbox);
    el.lightboxModal.addEventListener("click", (e) => {
      if (e.target === el.lightboxModal || e.target === document.getElementById("lightboxViewport")) {
        closeLightbox();
      }
    });

    el.lbZoomIn.addEventListener("click", () => {
      state.lightboxZoom = Math.min(2.6, +(state.lightboxZoom + 0.25).toFixed(2));
      applyLightboxZoom();
    });
    el.lbZoomOut.addEventListener("click", () => {
      state.lightboxZoom = Math.max(0.6, +(state.lightboxZoom - 0.25).toFixed(2));
      applyLightboxZoom();
    });
    el.lbZoomReset.addEventListener("click", () => {
      state.lightboxZoom = 1;
      applyLightboxZoom();
    });
    el.lbPrevBtn.addEventListener("click", () => goToPage(state.currentPageIndex - 1));
    el.lbNextBtn.addEventListener("click", () => goToPage(state.currentPageIndex + 1));

    // Global keyboard navigation (RTL: ArrowLeft = next page, ArrowRight = prev page)
    document.addEventListener("keydown", (e) => {
      const tag = document.activeElement && document.activeElement.tagName;
      const isTyping = tag === "INPUT" || tag === "TEXTAREA";

      if (e.key === "/" && !isTyping && el.lightboxModal.hidden) {
        e.preventDefault();
        el.searchInput.focus();
        el.searchInput.select();
        return;
      }

      if (e.key === "Escape" && !el.lightboxModal.hidden) {
        closeLightbox();
        return;
      }

      if (isTyping) return;

      if (e.key === "ArrowLeft") {
        e.preventDefault();
        goToPage(state.currentPageIndex + 1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        goToPage(state.currentPageIndex - 1);
      }
    });

    // Touch swipe support on image frame for mobile/tablet page turning
    let touchStartX = 0;
    let touchStartY = 0;
    el.pageImageFrame.addEventListener(
      "touchstart",
      (e) => {
        if (e.changedTouches.length !== 1) return;
        touchStartX = e.changedTouches[0].clientX;
        touchStartY = e.changedTouches[0].clientY;
      },
      { passive: true }
    );
    el.pageImageFrame.addEventListener(
      "touchend",
      (e) => {
        if (e.changedTouches.length !== 1) return;
        const dx = e.changedTouches[0].clientX - touchStartX;
        const dy = e.changedTouches[0].clientY - touchStartY;
        if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          // RTL book: swipe right -> next page (turning page from left to right), swipe left -> prev page
          if (dx > 0) goToPage(state.currentPageIndex + 1);
          else goToPage(state.currentPageIndex - 1);
        }
      },
      { passive: true }
    );

    // Responsive sidebar adjustment on resize
    window.addEventListener("resize", () => {
      if (window.innerWidth > 1060) {
        el.drawerBackdrop.hidden = true;
      }
    });
  }

  function updateFocusedSearchResult() {
    el.searchResultsList.querySelectorAll(".search-result-item").forEach((item, i) => {
      item.classList.toggle("is-focused", i === state.searchFocusIndex);
      if (i === state.searchFocusIndex) {
        item.scrollIntoView({ block: "nearest" });
      }
    });
  }

  function clearSearch() {
    el.searchInput.value = "";
    state.activeQuery = "";
    el.searchClearBtn.hidden = true;
    el.activeSearchBanner.hidden = true;
    closeSearchDropdown();
    renderExtractedText(data.pages[state.currentPageIndex]);
  }

  // ---------- Initialize App ----------
  function init() {
    if (data.meta) {
      el.bookTitle.textContent = data.meta.title || el.bookTitle.textContent;
      el.bookSubtitle.textContent = data.meta.subtitle || el.bookSubtitle.textContent;
      el.occasionBadge.textContent = data.meta.occasion || el.occasionBadge.textContent;
    }

    buildIndexes();
    applyInitialHash();
    setTocOpen(state.tocOpen);
    renderThumbnails();
    renderCurrentPage({ focusRecipeId: state.activeRecipeId });
    bindEvents();
  }

  init();
})();

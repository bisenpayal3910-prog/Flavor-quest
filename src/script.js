/**
 * FlavorQuest — script.js
 * Food Recipe Finder using TheMealDB API
 * Features: Search, Favorites (localStorage), Dark/Light Mode,
 *           Search Suggestions, Recipe Details Modal, Scroll-to-Top,
 *           Pure Vegetarian Mode
 */

/* ============================================================
   API HELPERS
   ============================================================ */
const API_BASE = "https://www.themealdb.com/api/json/v1/1";

/**
 * Search meals by name query
 * @param {string} query
 * @returns {Promise<Array>}
 */
async function searchMeals(query) {
  const res = await fetch(`${API_BASE}/search.php?s=${encodeURIComponent(query)}`);
  if (!res.ok) throw new Error("Network error");
  const data = await res.json();
  return data.meals || [];
}

/**
 * Fetch full meal details by ID
 * @param {string} id
 * @returns {Promise<Object|null>}
 */
async function getMealById(id) {
  const res = await fetch(`${API_BASE}/lookup.php?i=${id}`);
  if (!res.ok) throw new Error("Network error");
  const data = await res.json();
  return data.meals ? data.meals[0] : null;
}

/**
 * Search meals for suggestions (first letter or partial — uses search endpoint)
 * @param {string} query
 * @returns {Promise<Array>}
 */
async function getSuggestions(query) {
  const res = await fetch(`${API_BASE}/search.php?s=${encodeURIComponent(query)}`);
  if (!res.ok) return [];
  const data = await res.json();
  let meals = data.meals || [];
  // If veg mode is on, only suggest vegetarian meals
  if (vegModeActive) {
    meals = meals.filter(isVegetarianMeal);
  }
  return meals.slice(0, 6);
}

/**
 * Fetch all meals in the Vegetarian category (stub objects: id, name, thumb)
 * @returns {Promise<Array>}
 */
async function getVegetarianMeals() {
  const res = await fetch(`${API_BASE}/filter.php?c=Vegetarian`);
  if (!res.ok) throw new Error("Network error");
  const data = await res.json();
  // Add strCategory so cards render properly
  return (data.meals || []).map((m) => ({ ...m, strCategory: "Vegetarian" }));
}

/**
 * Confirmed non-vegetarian categories in TheMealDB.
 * Any meal whose strCategory is in this set will be excluded in veg mode.
 */
const NON_VEG_CATEGORIES = new Set([
  "beef", "chicken", "seafood", "pork", "lamb", "goat",
  "mutton", "fish", "shellfish", "turkey", "duck",
]);

/**
 * Cache: Set of meal IDs that belong to the Vegetarian TheMealDB category.
 * Populated when veg mode is activated via loadVegMealIds().
 * null means not yet loaded.
 * @type {Set<string>|null}
 */
let vegMealIdSet = null;

/**
 * Pre-fetch and cache all vegetarian meal IDs from TheMealDB.
 * Called once when veg mode is turned on.
 */
async function loadVegMealIds() {
  if (vegMealIdSet !== null) return; // already cached
  try {
    const meals = await getVegetarianMeals();
    vegMealIdSet = new Set(meals.map((m) => m.idMeal));
  } catch {
    vegMealIdSet = null; // leave null so we fall back to category check
  }
}

/**
 * Strict vegetarian check:
 *  1. If the ID-cache is loaded → the meal must be in it.
 *  2. Additionally, reject any meal whose category is in the non-veg blocklist.
 *  3. Fallback (cache not ready): accept only "Vegetarian" category or tag.
 * @param {Object} meal
 * @returns {boolean}
 */
function isVegetarianMeal(meal) {
  if (!meal) return false;
  const cat = (meal.strCategory || "").toLowerCase().trim();
  const tags = (meal.strTags || "").toLowerCase();

  // Always block confirmed non-veg categories regardless of cache state
  if (NON_VEG_CATEGORIES.has(cat)) return false;

  // If the ID cache is ready, use it as the ground truth
  if (vegMealIdSet !== null) {
    return vegMealIdSet.has(meal.idMeal);
  }

  // Fallback: accept if categorised or tagged as vegetarian
  return cat === "vegetarian" || tags.includes("vegetarian");
}

/**
 * Parse ingredients from a meal object into an array
 * @param {Object} meal
 * @returns {Array<{name: string, measure: string}>}
 */
function parseIngredients(meal) {
  const ingredients = [];
  for (let i = 1; i <= 20; i++) {
    const name = meal[`strIngredient${i}`];
    const measure = meal[`strMeasure${i}`];
    if (name && name.trim()) {
      ingredients.push({
        name: name.trim(),
        measure: (measure || "").trim(),
      });
    }
  }
  return ingredients;
}

/**
 * Build ingredient thumbnail URL from TheMealDB
 * @param {string} name
 * @returns {string}
 */
function ingredientThumbUrl(name) {
  return `https://www.themealdb.com/images/ingredients/${encodeURIComponent(name)}-Small.png`;
}

/* ============================================================
   LOCAL STORAGE — FAVORITES
   ============================================================ */
const FAV_KEY = "flavorquest_favorites";

/** @returns {Object.<string, Object>} map of meal id → meal */
function getFavorites() {
  try {
    return JSON.parse(localStorage.getItem(FAV_KEY) || "{}");
  } catch {
    return {};
  }
}

/** @param {Object} meal */
function saveFavorite(meal) {
  const favs = getFavorites();
  favs[meal.idMeal] = meal;
  localStorage.setItem(FAV_KEY, JSON.stringify(favs));
  updateFavCount();
}

/** @param {string} id */
function removeFavorite(id) {
  const favs = getFavorites();
  delete favs[id];
  localStorage.setItem(FAV_KEY, JSON.stringify(favs));
  updateFavCount();
}

/** @param {string} id @returns {boolean} */
function isFavorite(id) {
  return Boolean(getFavorites()[id]);
}

function updateFavCount() {
  const count = Object.keys(getFavorites()).length;
  const badge = document.getElementById("favCount");
  if (count > 0) {
    badge.textContent = count;
    badge.style.display = "flex";
  } else {
    badge.style.display = "none";
  }
}

/* ============================================================
   DARK / LIGHT MODE
   ============================================================ */
const THEME_KEY = "flavorquest_theme";

function getStoredTheme() {
  return localStorage.getItem(THEME_KEY) ||
    (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem(THEME_KEY, theme);
  const icon = document.getElementById("themeIcon");
  if (theme === "dark") {
    icon.classList.remove("fa-moon");
    icon.classList.add("fa-sun");
  } else {
    icon.classList.remove("fa-sun");
    icon.classList.add("fa-moon");
  }
}

/* ============================================================
   UI STATE HELPERS
   ============================================================ */
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

/** Show / hide elements using the .hidden class */
const show = (el) => el && el.classList.remove("hidden");
const hide = (el) => el && el.classList.add("hidden");

/* ============================================================
   RECIPE CARD RENDERING
   ============================================================ */

/**
 * Build a recipe card element
 * @param {Object} meal
 * @returns {HTMLElement}
 */
function createRecipeCard(meal, animationDelay = 0) {
  const card = document.createElement("div");
  card.className = "recipe-card";
  card.style.animationDelay = `${animationDelay}ms`;
  card.dataset.id = meal.idMeal;

  const saved = isFavorite(meal.idMeal);

  const isVeg = isVegetarianMeal(meal);

  card.innerHTML = `
    <div class="card-img-wrap">
      <img
        class="card-img"
        src="${meal.strMealThumb}"
        alt="${escHtml(meal.strMeal)}"
        loading="lazy"
        onerror="this.src='data:image/svg+xml,<svg xmlns=\\'http://www.w3.org/2000/svg\\' width=\\'400\\' height=\\'300\\'><rect fill=\\'%23f2efe8\\' width=\\'400\\' height=\\'300\\'/><text x=\\'50%\\' y=\\'50%\\' font-size=\\'48\\' text-anchor=\\'middle\\' dominant-baseline=\\'middle\\'>🍽️</text></svg>'"
      />
      <button class="card-fav-btn ${saved ? "saved" : ""}" data-id="${meal.idMeal}" aria-label="${saved ? "Remove from favorites" : "Add to favorites"}">
        <i class="fas fa-heart"></i>
      </button>
      ${isVeg ? `<span class="veg-card-badge" title="Pure Vegetarian">🟢</span>` : ""}
      ${meal.strCategory ? `<span class="card-category-badge">${escHtml(meal.strCategory)}</span>` : ""}
    </div>
    <div class="card-body">
      <h3 class="card-name">${escHtml(meal.strMeal)}</h3>
      <div class="card-meta">
        ${meal.strCategory ? `<i class="fas fa-tag"></i>${escHtml(meal.strCategory)}` : ""}
        ${meal.strCategory && meal.strArea ? `<span class="card-meta-sep">·</span>` : ""}
        ${meal.strArea ? `<i class="fas fa-globe"></i>${escHtml(meal.strArea)}` : ""}
      </div>
      <button class="btn card-view-btn" data-id="${meal.idMeal}">
        <i class="fas fa-eye"></i> View Recipe
      </button>
    </div>
  `;

  // View details
  card.querySelector(".card-view-btn").addEventListener("click", (e) => {
    e.stopPropagation();
    openModal(meal.idMeal);
  });
  card.querySelector(".card-img-wrap").addEventListener("click", () => openModal(meal.idMeal));

  // Favorite button
  card.querySelector(".card-fav-btn").addEventListener("click", (e) => {
    e.stopPropagation();
    toggleFavoriteCard(meal, e.currentTarget);
  });

  return card;
}

/**
 * Toggle favorite on a card's fav button
 * @param {Object} meal
 * @param {HTMLElement} btn
 */
function toggleFavoriteCard(meal, btn) {
  if (isFavorite(meal.idMeal)) {
    removeFavorite(meal.idMeal);
    btn.classList.remove("saved");
    btn.setAttribute("aria-label", "Add to favorites");
    // Refresh fav panel if open
    if (!$("#favPanel").classList.contains("hidden")) renderFavPanel();
  } else {
    saveFavorite(meal);
    btn.classList.add("saved");
    btn.setAttribute("aria-label", "Remove from favorites");
    // Pulse animation
    btn.animate(
      [{ transform: "scale(1)" }, { transform: "scale(1.4)" }, { transform: "scale(1)" }],
      { duration: 280, easing: "ease-out" }
    );
  }
  // Sync modal fav button if same meal is open
  syncModalFavBtn(meal.idMeal);
}

/* Escape HTML to prevent XSS */
function escHtml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/* ============================================================
   VEGETARIAN MODE STATE
   ============================================================ */
let vegModeActive = false;

/**
 * Toggle or set the Pure Vegetarian mode
 * @param {boolean|undefined} force — if provided, set to that value; otherwise toggle
 */
async function setVegMode(force) {
  vegModeActive = (force !== undefined) ? force : !vegModeActive;

  // Update UI: navbar button, hero tag, body class, banner
  document.getElementById("vegToggleBtn").classList.toggle("active", vegModeActive);
  const heroTag = document.getElementById("vegHeroTag");
  if (heroTag) heroTag.classList.toggle("active", vegModeActive);
  document.body.classList.toggle("veg-mode", vegModeActive);
  const banner = document.getElementById("vegModeBanner");
  if (vegModeActive) {
    banner.classList.remove("hidden");
  } else {
    banner.classList.add("hidden");
  }

  if (vegModeActive) {
    // Pre-load the vegetarian ID cache before showing anything,
    // so isVegetarianMeal() has ground-truth data immediately.
    await loadVegMealIds();
    browseVegetarian();
  } else if (!currentQuery) {
    // Veg mode turned off, no search query → go back home
    showSearchState("home");
  } else {
    // Re-run existing search without the veg filter
    runSearch(currentQuery);
  }
}

/**
 * Load and display all Vegetarian category recipes
 */
async function browseVegetarian() {
  showSearchState("loading");
  try {
    const meals = await getVegetarianMeals();
    currentResults = meals;
    if (meals.length === 0) {
      showSearchState("error");
      $("#errorTitle").textContent = "No vegetarian recipes found";
      $("#errorMsg").textContent = "Couldn't load vegetarian recipes. Please try again.";
    } else {
      showSearchState("results");
      $("#sectionTitle").textContent = "🌿 Pure Vegetarian Recipes";
      $("#resultCount").textContent = `${meals.length} recipe${meals.length !== 1 ? "s" : ""} found`;
      renderRecipeGrid(meals, $("#recipeGrid"));
    }
  } catch (err) {
    showSearchState("error");
    $("#errorTitle").textContent = "Connection Error";
    $("#errorMsg").textContent = "Couldn't reach TheMealDB. Please check your connection.";
    console.error("Veg browse error:", err);
  }
}

/* ============================================================
   SEARCH
   ============================================================ */
let currentQuery = "";
let currentResults = [];

/**
 * Run a search and display results
 * @param {string} query
 */
async function runSearch(query) {
  query = query.trim();
  if (!query) return;

  currentQuery = query;

  // Update both search inputs
  $("#navSearchInput").value = query;
  $("#heroSearchInput").value = query;

  // Scroll to main content
  document.getElementById("mainContent").scrollIntoView({ behavior: "smooth" });

  // Show skeleton, hide everything else
  showSearchState("loading");

  try {
    let meals = await searchMeals(query);

    // If Pure Vegetarian mode is active, filter to veg-only results
    if (vegModeActive) {
      meals = meals.filter(isVegetarianMeal);
    }

    currentResults = meals;

    if (meals.length === 0) {
      showSearchState("error");
      if (vegModeActive) {
        $("#errorTitle").textContent = "No vegetarian recipes found";
        $("#errorMsg").textContent = `No vegetarian recipes matched "${query}". Try "paneer", "dal", "salad", or "pasta".`;
      } else {
        $("#errorTitle").textContent = "No recipes found";
        $("#errorMsg").textContent = `We couldn't find any recipes for "${query}". Try something like "pasta", "chicken", or "curry".`;
      }
    } else {
      showSearchState("results");
      const vegLabel = vegModeActive ? "🌿 " : "";
      $("#sectionTitle").textContent = `${vegLabel}Results for "${query}"`;
      $("#resultCount").textContent = `${meals.length} recipe${meals.length !== 1 ? "s" : ""} found`;
      renderRecipeGrid(meals, $("#recipeGrid"));
    }
  } catch (err) {
    showSearchState("error");
    $("#errorTitle").textContent = "Connection Error";
    $("#errorMsg").textContent = "Couldn't reach TheMealDB. Please check your connection and try again.";
    console.error("Search error:", err);
  }
}

/** Switch the visible state in the main content area */
function showSearchState(state) {
  // Elements
  const featured = $("#featuredSection");
  const skeleton = $("#skeletonGrid");
  const errorEl = $("#errorState");
  const grid = $("#recipeGrid");
  const header = $("#sectionHeader");
  const favPanel = $("#favPanel");

  // Always hide fav panel when searching
  hide(favPanel);

  switch (state) {
    case "loading":
      hide(featured);
      show(skeleton);
      hide(errorEl);
      hide(grid);
      hide(header);
      break;
    case "results":
      hide(featured);
      hide(skeleton);
      hide(errorEl);
      show(grid);
      show(header);
      break;
    case "error":
      hide(featured);
      hide(skeleton);
      show(errorEl);
      hide(grid);
      hide(header);
      break;
    case "home":
      show(featured);
      hide(skeleton);
      hide(errorEl);
      hide(grid);
      hide(header);
      currentQuery = "";
      currentResults = [];
      break;
  }
}

/**
 * Render meals into a grid element
 * @param {Array} meals
 * @param {HTMLElement} container
 */
function renderRecipeGrid(meals, container) {
  container.innerHTML = "";
  meals.forEach((meal, i) => {
    const card = createRecipeCard(meal, i * 40);
    container.appendChild(card);
  });
}

/* ============================================================
   SUGGESTIONS (AUTOCOMPLETE)
   ============================================================ */
let suggestionDebounceTimer = null;
let activeSuggestionIndex = -1;

/**
 * Attach suggestion behavior to an input + dropdown pair
 * @param {HTMLInputElement} input
 * @param {HTMLElement} dropdown
 * @param {HTMLElement} clearBtn
 */
function attachSuggestions(input, dropdown, clearBtn) {
  let lastQuery = "";

  // Show/hide clear button as user types
  input.addEventListener("input", () => {
    const val = input.value;
    clearBtn.classList.toggle("visible", val.length > 0);

    if (val.length < 2) {
      closeSuggestions(dropdown);
      return;
    }

    clearTimeout(suggestionDebounceTimer);
    suggestionDebounceTimer = setTimeout(async () => {
      if (val === lastQuery) return;
      lastQuery = val;
      try {
        const meals = await getSuggestions(val);
        renderSuggestions(dropdown, meals, input);
      } catch {
        closeSuggestions(dropdown);
      }
    }, 280);
  });

  // Keyboard navigation in suggestions
  input.addEventListener("keydown", (e) => {
    const items = dropdown.querySelectorAll(".suggestion-item");
    if (!items.length) {
      if (e.key === "Enter") runSearch(input.value);
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      activeSuggestionIndex = Math.min(activeSuggestionIndex + 1, items.length - 1);
      updateActiveSuggestion(items);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      activeSuggestionIndex = Math.max(activeSuggestionIndex - 1, -1);
      updateActiveSuggestion(items);
    } else if (e.key === "Enter") {
      if (activeSuggestionIndex >= 0 && items[activeSuggestionIndex]) {
        items[activeSuggestionIndex].click();
      } else {
        runSearch(input.value);
      }
      closeSuggestions(dropdown);
    } else if (e.key === "Escape") {
      closeSuggestions(dropdown);
    }
  });

  // Close on outside click
  document.addEventListener("click", (e) => {
    if (!input.closest(".search-box").contains(e.target)) {
      closeSuggestions(dropdown);
    }
  });

  // Clear button
  clearBtn.addEventListener("click", () => {
    input.value = "";
    clearBtn.classList.remove("visible");
    closeSuggestions(dropdown);
    input.focus();
  });
}

/**
 * Render suggestion items into dropdown
 * @param {HTMLElement} dropdown
 * @param {Array} meals
 * @param {HTMLInputElement} input
 */
function renderSuggestions(dropdown, meals, input) {
  activeSuggestionIndex = -1;
  if (!meals.length) {
    closeSuggestions(dropdown);
    return;
  }
  dropdown.innerHTML = "";
  meals.forEach((meal) => {
    const item = document.createElement("div");
    item.className = "suggestion-item";
    item.innerHTML = `
      <img class="suggestion-thumb" src="${meal.strMealThumb}/preview" alt="${escHtml(meal.strMeal)}" loading="lazy" />
      <div class="suggestion-info">
        <div class="suggestion-name">${escHtml(meal.strMeal)}</div>
        <div class="suggestion-meta">${[meal.strCategory, meal.strArea].filter(Boolean).join(" · ")}</div>
      </div>
    `;
    item.addEventListener("click", () => {
      input.value = meal.strMeal;
      closeSuggestions(dropdown);
      openModal(meal.idMeal);
    });
    dropdown.appendChild(item);
  });
  dropdown.classList.add("open");
}

function closeSuggestions(dropdown) {
  dropdown.classList.remove("open");
  dropdown.innerHTML = "";
  activeSuggestionIndex = -1;
}

function updateActiveSuggestion(items) {
  items.forEach((item, i) => {
    item.classList.toggle("active", i === activeSuggestionIndex);
  });
}

/* ============================================================
   MODAL
   ============================================================ */
let openMealId = null;

/**
 * Open the recipe detail modal for a given meal ID
 * @param {string} id
 */
async function openModal(id) {
  openMealId = id;
  const overlay = $("#modalOverlay");
  show(overlay);
  document.body.style.overflow = "hidden";

  // Prefill from cached results if available
  const cached = currentResults.find((m) => m.idMeal === id) ||
    Object.values(getFavorites()).find((m) => m.idMeal === id);

  if (cached) {
    fillModalBasic(cached);
  }

  // Always fetch full details (for instructions/ingredients)
  try {
    const meal = await getMealById(id);
    if (meal) fillModal(meal);
  } catch (err) {
    console.error("Modal fetch error:", err);
  }
}

function closeModal() {
  hide($("#modalOverlay"));
  document.body.style.overflow = "";
  openMealId = null;
}

/** Fill minimal modal info immediately from card data */
function fillModalBasic(meal) {
  $("#modalImg").src = meal.strMealThumb;
  $("#modalImg").alt = meal.strMeal;
  $("#modalTitle").textContent = meal.strMeal;

  const badges = $("#modalBadges");
  badges.innerHTML = "";
  if (isVegetarianMeal(meal)) {
    badges.innerHTML += `<span class="modal-badge badge-veg">🟢 Pure Veg</span>`;
  }
  if (meal.strCategory) {
    badges.innerHTML += `<span class="modal-badge badge-category">${escHtml(meal.strCategory)}</span>`;
  }
  if (meal.strArea) {
    badges.innerHTML += `<span class="modal-badge badge-area">🌍 ${escHtml(meal.strArea)}</span>`;
  }
}

/** Fill full modal with all data */
function fillModal(meal) {
  fillModalBasic(meal);

  // Meta row
  const meta = $("#modalMeta");
  const tags = (meal.strTags || "").split(",").filter(Boolean);
  meta.innerHTML = tags.slice(0, 3).map((t) => `<span>${escHtml(t.trim())}</span>`).join("");

  // YouTube link
  const ytBtn = $("#modalYouTubeBtn");
  if (meal.strYoutube) {
    ytBtn.href = meal.strYoutube;
    show(ytBtn);
  } else {
    hide(ytBtn);
  }

  // Favorite button
  syncModalFavBtn(meal.idMeal);
  const favBtn = $("#modalFavBtn");
  favBtn.onclick = () => {
    if (isFavorite(meal.idMeal)) {
      removeFavorite(meal.idMeal);
    } else {
      saveFavorite(meal);
    }
    syncModalFavBtn(meal.idMeal);
    // Sync all card fav buttons for this meal
    document.querySelectorAll(`.card-fav-btn[data-id="${meal.idMeal}"]`).forEach((btn) => {
      btn.classList.toggle("saved", isFavorite(meal.idMeal));
    });
    if (!$("#favPanel").classList.contains("hidden")) renderFavPanel();
  };

  // Ingredients
  const ingredients = parseIngredients(meal);
  const list = $("#ingredientsList");
  list.innerHTML = ingredients.map((ing) => `
    <li class="ingredient-item">
      <img
        class="ingredient-thumb"
        src="${ingredientThumbUrl(ing.name)}"
        alt="${escHtml(ing.name)}"
        loading="lazy"
        onerror="this.style.display='none'"
      />
      <div class="ingredient-text">
        ${ing.measure ? `<div class="ingredient-measure">${escHtml(ing.measure)}</div>` : ""}
        <div class="ingredient-name">${escHtml(ing.name)}</div>
      </div>
    </li>
  `).join("");

  // Instructions — split into numbered steps
  const instructions = $("#instructionsBody");
  const raw = (meal.strInstructions || "").trim();
  if (raw) {
    // Try splitting on sentence endings or newlines
    const steps = raw
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter((s) => s.length > 10)
      .flatMap((s) => s.split(/(?<=\.)\s+(?=[A-Z])/))
      .filter((s) => s.trim().length > 5);

    if (steps.length > 1) {
      instructions.innerHTML = steps.map((step, i) => `
        <div class="instruction-step">
          <span class="step-num">${i + 1}</span>
          <p class="step-text">${escHtml(step.trim())}</p>
        </div>
      `).join("");
    } else {
      // Fallback: render as paragraphs
      instructions.innerHTML = `<div class="instruction-step"><span class="step-num"><i class="fas fa-info"></i></span><p class="step-text">${escHtml(raw)}</p></div>`;
    }
  } else {
    instructions.innerHTML = `<p style="color:var(--clr-text3)">No instructions available for this recipe.</p>`;
  }
}

/** Sync the modal favorite button state */
function syncModalFavBtn(mealId) {
  if (openMealId !== mealId) return;
  const btn = $("#modalFavBtn");
  const label = $("#modalFavLabel");
  if (isFavorite(mealId)) {
    btn.classList.add("saved");
    label.textContent = "Saved ✓";
  } else {
    btn.classList.remove("saved");
    label.textContent = "Save to Favorites";
  }
}

/* ============================================================
   FAVORITES PANEL
   ============================================================ */
function renderFavPanel() {
  const favs = Object.values(getFavorites());
  const grid = $("#favGrid");
  const empty = $("#favEmpty");

  grid.innerHTML = "";
  if (favs.length === 0) {
    hide(grid);
    show(empty);
  } else {
    show(grid);
    hide(empty);
    favs.forEach((meal, i) => {
      const card = createRecipeCard(meal, i * 40);
      grid.appendChild(card);
    });
  }
}

function toggleFavPanel() {
  const panel = $("#favPanel");
  const featured = $("#featuredSection");
  const header = $("#sectionHeader");
  const grid = $("#recipeGrid");
  const error = $("#errorState");
  const skeleton = $("#skeletonGrid");

  if (!panel.classList.contains("hidden")) {
    // Close
    hide(panel);
    if (currentResults.length > 0) {
      show(grid);
      show(header);
    } else {
      show(featured);
    }
  } else {
    // Open
    hide(featured);
    hide(grid);
    hide(header);
    hide(error);
    hide(skeleton);
    show(panel);
    renderFavPanel();
  }
}

/* ============================================================
   SCROLL TO TOP
   ============================================================ */
const scrollTopBtn = document.getElementById("scrollTopBtn");

window.addEventListener("scroll", () => {
  // Navbar scroll class
  const navbar = document.getElementById("navbar");
  if (window.scrollY > 20) {
    navbar.classList.add("scrolled");
  } else {
    navbar.classList.remove("scrolled");
  }

  // Scroll to top button
  if (window.scrollY > 400) {
    scrollTopBtn.classList.remove("hidden");
  } else {
    scrollTopBtn.classList.add("hidden");
  }
}, { passive: true });

scrollTopBtn.addEventListener("click", () => {
  window.scrollTo({ top: 0, behavior: "smooth" });
});

/* ============================================================
   EVENT LISTENERS
   ============================================================ */
document.addEventListener("DOMContentLoaded", () => {

  /* ---- Theme ---- */
  applyTheme(getStoredTheme());
  document.getElementById("themeToggle").addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme");
    applyTheme(current === "dark" ? "light" : "dark");
  });

  /* ---- Fav count ---- */
  updateFavCount();

  /* ---- Fav panel toggle ---- */
  document.getElementById("favToggleBtn").addEventListener("click", toggleFavPanel);
  document.getElementById("closeFavPanel").addEventListener("click", () => {
    hide($("#favPanel"));
    if (currentResults.length > 0) {
      show($("#recipeGrid"));
      show($("#sectionHeader"));
    } else {
      show($("#featuredSection"));
    }
  });

  /* ---- Nav search ---- */
  const navInput = document.getElementById("navSearchInput");
  const navSuggestions = document.getElementById("navSuggestions");
  const navClear = document.getElementById("navClearBtn");
  attachSuggestions(navInput, navSuggestions, navClear);
  navInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !navSuggestions.classList.contains("open")) {
      runSearch(navInput.value);
    }
  });

  /* ---- Hero search ---- */
  const heroInput = document.getElementById("heroSearchInput");
  const heroSuggestions = document.getElementById("heroSuggestions");
  const heroClear = document.getElementById("heroClearBtn");
  attachSuggestions(heroInput, heroSuggestions, heroClear);
  heroInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !heroSuggestions.classList.contains("open")) {
      runSearch(heroInput.value);
    }
  });

  document.getElementById("heroSearchBtn").addEventListener("click", () => {
    runSearch(heroInput.value);
  });

  /* ---- Quick tags (hero) ---- */
  document.querySelectorAll(".quick-tag").forEach((tag) => {
    tag.addEventListener("click", () => runSearch(tag.dataset.query));
  });

  /* ---- Cuisine cards ---- */
  document.querySelectorAll(".cuisine-card").forEach((card) => {
    card.addEventListener("click", () => runSearch(card.dataset.query));
  });

  /* ---- Clear / back button ---- */
  document.getElementById("clearResultsBtn").addEventListener("click", () => {
    showSearchState("home");
    document.getElementById("navSearchInput").value = "";
    document.getElementById("heroSearchInput").value = "";
    document.getElementById("navClearBtn").classList.remove("visible");
    document.getElementById("heroClearBtn").classList.remove("visible");
  });

  /* ---- Error retry ---- */
  document.getElementById("errorRetryBtn").addEventListener("click", () => {
    showSearchState("home");
    document.getElementById("heroSearchInput").focus();
    document.getElementById("hero").scrollIntoView({ behavior: "smooth" });
  });

  /* ---- Modal close ---- */
  document.getElementById("modalClose").addEventListener("click", closeModal);
  document.getElementById("modalOverlay").addEventListener("click", (e) => {
    if (e.target === document.getElementById("modalOverlay")) closeModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeModal();
  });

  /* ---- Pure Vegetarian mode ---- */
  document.getElementById("vegToggleBtn").addEventListener("click", () => setVegMode());
  document.getElementById("vegHeroTag").addEventListener("click", () => setVegMode());
  document.getElementById("vegBannerDismiss").addEventListener("click", () => setVegMode(false));

  /* ---- Footer quick links ---- */
  document.querySelectorAll(".footer-quick-link").forEach((link) => {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      runSearch(link.dataset.query);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });

  /* ---- Intersection observer for card animations ---- */
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.style.opacity = "1";
            entry.target.style.transform = "translateY(0)";
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1, rootMargin: "0px 0px -40px 0px" }
    );

    // Observe cuisine cards
    document.querySelectorAll(".cuisine-card").forEach((card, i) => {
      card.style.opacity = "0";
      card.style.transform = "translateY(20px)";
      card.style.transition = `opacity 0.4s ease ${i * 60}ms, transform 0.4s ease ${i * 60}ms`;
      observer.observe(card);
    });
  }

  /* ---- Initial featured recipes (optional: preload some on load) ---- */
  // Uncomment to auto-load a set of popular meals on page load:
  // runSearch("chicken");
});

// =====================================
// ASCEND SUPABASE CONFIGURATION
// =====================================

const SUPABASE_URL = "https://mybankvqfmsvcibqfnev.supabase.co";

const SUPABASE_ANON_KEY = "sb_publishable_OtQ-HdGj04AFLYzx8ZJHNw_Tx9WPcUM";

const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_ANON_KEY
);
"use strict";
// =====================================
// MULTI-YEAR PLANNER FOUNDATION
// =====================================

const START_YEAR = 2027;

let selectedYear = START_YEAR;

const STORAGE_KEY = "ascendMultiYear";
const LOCAL_DATA_OWNER_KEY = "ascendDataOwner";

let allYearsData = {};

function getYearData(year) {
  if (!allYearsData[year]) {
    allYearsData[year] = {
      goals: [],
      monthly: [],
      daily: []
    };
  }

  return allYearsData[year];
}

const MONTHS = [
  "January", "February", "March", "April",
  "May", "June", "July", "August",
  "September", "October", "November", "December"
];

const $ = id => document.getElementById(id);

let data = getYearData(selectedYear);

let selectedMonth = 0;
let calendarMonth = 0;
let calendarYear = selectedYear;
let selectedDate = `${selectedYear}-01-01`;
// =====================================
// LOAD PLANNER DATA
// =====================================
async function loadData() {

  function normalizeYears(parsed) {

    if (
      parsed &&
      Array.isArray(parsed.goals) &&
      Array.isArray(parsed.monthly) &&
      Array.isArray(parsed.daily)
    ) {
      return {
        [START_YEAR]: parsed
      };
    }

    if (
      !parsed ||
      typeof parsed !== "object" ||
      Array.isArray(parsed)
    ) {
      return {};
    }

    return parsed;
  }

  // Load locally stored planner data
  try {

    const saved = localStorage.getItem(STORAGE_KEY);

    allYearsData = saved
      ? normalizeYears(JSON.parse(saved))
      : {};

  } catch (error) {

    console.error("Local storage error:", error);
    allYearsData = {};

  }

  // No authenticated user: use local data
  if (!currentUser || !currentUser.id) {

    data = getYearData(selectedYear);
    return;

  }

  // Identify the account that owns the local data
  const localOwner = localStorage.getItem(
    LOCAL_DATA_OWNER_KEY
  );

  // Never expose another account's local data
  if (localOwner && localOwner !== currentUser.id) {

    allYearsData = {};

  }

  try {

    // Retrieve this user's cloud data
    const { data: cloudRow, error } = await supabaseClient
      .from("planner_data")
      .select("data")
      .eq("user_id", currentUser.id)
      .maybeSingle();

    if (error) {
      throw error;
    }

    // Cloud data exists: restore it
    if (cloudRow && cloudRow.data) {

      allYearsData = normalizeYears(cloudRow.data);

      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(allYearsData)
      );

      localStorage.setItem(
        LOCAL_DATA_OWNER_KEY,
        currentUser.id
      );

    } else {

      // No cloud data: upload only data owned by this account
      const { error: uploadError } = await supabaseClient
        .from("planner_data")
        .upsert({
          user_id: currentUser.id,
          data: allYearsData,
          updated_at: new Date().toISOString()
        });

      if (uploadError) {
        throw uploadError;
      }

      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(allYearsData)
      );

      localStorage.setItem(
        LOCAL_DATA_OWNER_KEY,
        currentUser.id
      );

    }

  } catch (error) {

    console.error("Cloud loading error:", error);

    toast(
      "Unable to sync cloud data. Your local data is preserved."
    );

  }

  data = getYearData(selectedYear);

}
// =====================================
// SAVE PLANNER DATA
// =====================================
async function save() {
  try {

    allYearsData[selectedYear] = data;

    // Save locally first
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(allYearsData)
    );

    // Record the local data owner
    if (currentUser && currentUser.id) {

      localStorage.setItem(
        LOCAL_DATA_OWNER_KEY,
        currentUser.id
      );

      // Sync to Supabase
      const { error } = await supabaseClient
        .from("planner_data")
        .upsert({
          user_id: currentUser.id,
          data: allYearsData,
          updated_at: new Date().toISOString()
        });

      if (error) {
        throw error;
      }
    }

    renderAll();

  } catch (error) {

    console.error("Save error:", error);

    toast(
      "Unable to sync your changes. Your local data is preserved."
    );

  }
}
// =====================================
// UTILITIES
// =====================================

function uid() {
  return Date.now().toString(36) +
    Math.random().toString(36).slice(2, 7);
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function localDate(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");

  return `${y}-${m}-${d}`;
}

function toast(message) {
  const el = $("toast");

  if (!el) return;

  el.textContent = message;
  el.classList.add("show");

  setTimeout(() => {
    el.classList.remove("show");
  }, 2500);
}

function formatNumber(value) {
  return Number(value || 0).toLocaleString();
}

function getMonthFromDate(date) {
  return Number(date.slice(5, 7)) - 1;
}

// =====================================
// PROGRESS CALCULATIONS
// =====================================

function taskProgress(task) {
  if (!task.target || task.target <= 0) return 0;

  return Math.min(
    100,
    Math.round(
      Number(task.achieved || 0) /
      task.target * 100
    )
  );
}

function dailyCompletion(tasks) {
  if (!tasks.length) return 0;

  return Math.round(
    tasks.reduce(
      (sum, task) => sum + taskProgress(task),
      0
    ) / tasks.length
  );
}

function getMonthlyProgress(objective) {
  if (!objective.target || objective.target <= 0) return 0;

  let achieved = 0;

  if (objective.trackingMode === "direct") {
    achieved = Number(objective.achieved || 0);
  } else {
    achieved = data.daily
      .filter(task => task.monthlyId === objective.id)
      .reduce(
        (sum, task) => sum + Number(task.achieved || 0),
        0
      );
  }

  return Math.min(
    100,
    Math.round(achieved / objective.target * 100)
  );
}
function getGoalProgress(goalId) {

  const objectives = data.monthly.filter(
    item => item.goalId === goalId
  );

  // Monthly objectives determine progress
  // for monthly-only and monthly + daily goals.
  if (objectives.length) {

    return Math.round(
      objectives.reduce(
        (sum, item) => sum + getMonthlyProgress(item),
        0
      ) / objectives.length
    );

  }

  // Daily-only goals calculate progress
  // directly from their linked daily tasks.
  const tasks = data.daily.filter(
    task => task.goalId === goalId
  );

  if (!tasks.length) return 0;

  const totalTarget = tasks.reduce(
    (sum, task) => sum + Number(task.target || 0),
    0
  );

  const totalAchieved = tasks.reduce(
    (sum, task) => sum + Number(task.achieved || 0),
    0
  );

  if (totalTarget <= 0) return 0;

  return Math.min(
    100,
    Math.round(totalAchieved / totalTarget * 100)
  );
}
function getOverallProgress() {
  if (!data.goals.length) return 0;

  return Math.round(
    data.goals.reduce(
      (sum, goal) => sum + getGoalProgress(goal.id),
      0
    ) / data.goals.length
  );
}

// =====================================
// INITIALIZE YEAR SELECTOR
// =====================================

function initializeYearSelector() {

 const selector = $("yearSelector");

  if (!selector) return;

  const currentYear = new Date().getFullYear();

  const firstYear = START_YEAR;

  const lastYear = Math.max(currentYear + 10, 2040);

  selector.innerHTML = "";

  for (let year = firstYear; year <= lastYear; year++) {

    const option = document.createElement("option");

    option.value = year;
    option.textContent = year;

    selector.appendChild(option);

  }

  selector.value = selectedYear;
  selector.addEventListener("change", function () {
  switchYear(this.value);
});
}
// =====================================
// YEAR SWITCHING
// =====================================
async function switchYear(year) {

  year = Number(year);

  if (!Number.isInteger(year) || year < 1900 || year > 2200) {
    toast("Please select a valid year.");
    return;
  }

  // Preserve current year's information
  allYearsData[selectedYear] = data;

  // Change selected year
  selectedYear = year;

  // Load that year's information
  data = getYearData(selectedYear);

  // Reset calendar and month
  selectedMonth = 0;
  calendarMonth = 0;
  calendarYear = selectedYear;

  selectedDate = `${selectedYear}-01-01`;

  $("dailyDate").value = selectedDate;
  $("yearSelector").value = selectedYear;

  updateYearDisplay();

  // Save before refreshing
  await save();

  renderAll();

  toast(`Welcome to your ${selectedYear} planner!`);
}
// =====================================
// NAVIGATION
// =====================================

function showTab(tab) {
  document.querySelectorAll(".tab-panel")
    .forEach(panel => panel.classList.remove("active"));

  document.querySelectorAll(".nav-item[data-tab]")
    .forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.tab === tab
      );
    });

  const panel = $(tab);

  if (!panel) return;

  panel.classList.add("active");

  const titles = {
    dashboard: "Dashboard",
    goals: "Yearly Goals",
    monthly: "Monthly Objectives",
    daily: "Daily Objectives",
    analytics: "Analytics",
    recommendations: "Recommendations"
  };

  $("pageTitle").textContent = titles[tab] || "ASCEND";

  renderAll();

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
}

function initializeNavigation() {
  document.querySelectorAll(".nav-item[data-tab]")
    .forEach(button => {
      button.addEventListener("click", () => {
        showTab(button.dataset.tab);
      });
    });
}
// YEARLY GOAL IMAGE PREVIEW
function initializeGoalImagePreview() {
  const imageInput = $("goalImage");
  const previewImg = $("goalPreviewImg");
  const placeholder = $("goalImagePlaceholder");

  if (!imageInput || !previewImg || !placeholder) {
    console.error("Goal image elements were not found.");
    return;
  }

  imageInput.addEventListener("change", event => {
    const file = event.target.files[0];

    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      toast("Only JPG, PNG and WEBP images are allowed.");
      event.target.value = "";
      return;
    }

    if (file.size > 3 * 1024 * 1024) {
      toast("Image must not exceed 3 MB.");
      event.target.value = "";
      return;
    }

    previewImg.src = URL.createObjectURL(file);
    previewImg.hidden = false;
    placeholder.hidden = true;
  });
}
// =====================================
// PART 2: YEARLY GOALS
// =====================================
// =====================================
// BIBLE READING PLAN GENERATOR
// =====================================

const BIBLE_BOOKS = [
  ["Genesis", 50],
  ["Exodus", 40],
  ["Leviticus", 27],
  ["Numbers", 36],
  ["Deuteronomy", 34],
  ["Joshua", 24],
  ["Judges", 21],
  ["Ruth", 4],
  ["1 Samuel", 31],
  ["2 Samuel", 24],
  ["1 Kings", 22],
  ["2 Kings", 25],
  ["1 Chronicles", 29],
  ["2 Chronicles", 36],
  ["Ezra", 10],
  ["Nehemiah", 13],
  ["Esther", 10],
  ["Job", 42],
  ["Psalms", 150],
  ["Proverbs", 31],
  ["Ecclesiastes", 12],
  ["Song of Solomon", 8],
  ["Isaiah", 66],
  ["Jeremiah", 52],
  ["Lamentations", 5],
  ["Ezekiel", 48],
  ["Daniel", 12],
  ["Hosea", 14],
  ["Joel", 3],
  ["Amos", 9],
  ["Obadiah", 1],
  ["Jonah", 4],
  ["Micah", 7],
  ["Nahum", 3],
  ["Habakkuk", 3],
  ["Zephaniah", 3],
  ["Haggai", 2],
  ["Zechariah", 14],
  ["Malachi", 4],
  ["Matthew", 28],
  ["Mark", 16],
  ["Luke", 24],
  ["John", 21],
  ["Acts", 28],
  ["Romans", 16],
  ["1 Corinthians", 16],
  ["2 Corinthians", 13],
  ["Galatians", 6],
  ["Ephesians", 6],
  ["Philippians", 4],
  ["Colossians", 4],
  ["1 Thessalonians", 5],
  ["2 Thessalonians", 3],
  ["1 Timothy", 6],
  ["2 Timothy", 4],
  ["Titus", 3],
  ["Philemon", 1],
  ["Hebrews", 13],
  ["James", 5],
  ["1 Peter", 5],
  ["2 Peter", 3],
  ["1 John", 5],
  ["2 John", 1],
  ["3 John", 1],
  ["Jude", 1],
  ["Revelation", 22]
];

const BIBLE_CHAPTERS = BIBLE_BOOKS.reduce(
  (total, book) => total + book[1],
  0
);

function bibleChapterLabel(chapterNumber) {
  let remaining = chapterNumber;

  for (const [book, chapters] of BIBLE_BOOKS) {
    if (remaining <= chapters) {
      return `${book} ${remaining}`;
    }

    remaining -= chapters;
  }

  return "";
}

function bibleRangeTitle(start, end) {
  const first = bibleChapterLabel(start);
  const last = bibleChapterLabel(end);

  return first === last
    ? `Read ${first}`
    : `Read ${first} – ${last}`;
}

function getPlanDates(startDate, endDate, daysPerWeek) {
  const weekdayPatterns = {
    1: [3],
    2: [2, 5],
    3: [1, 3, 5],
    4: [1, 2, 4, 5],
    5: [1, 2, 3, 4, 5],
    6: [1, 2, 3, 4, 5, 6],
    7: [0, 1, 2, 3, 4, 5, 6]
  };

  const allowedDays = weekdayPatterns[daysPerWeek] || weekdayPatterns[7];

  const dates = [];
  const current = new Date(`${startDate}T12:00:00`);
  const end = new Date(`${endDate}T12:00:00`);

  while (current <= end) {
    if (allowedDays.includes(current.getDay())) {
      dates.push(
        `${current.getFullYear()}-${String(current.getMonth() + 1).padStart(2, "0")}-${String(current.getDate()).padStart(2, "0")}`
      );
    }

    current.setDate(current.getDate() + 1);
  }

  return dates;
}

async function loadBibleChapterWeights() {
  if (window.bibleChapterWeights) {
    return window.bibleChapterWeights;
  }

  const response = await fetch("./Chapters.csv");

  if (!response.ok) {
    throw new Error("Could not load Chapters.csv. Check that it is in the project folder.");
  }

  const csvText = await response.text();

  const lines = csvText.trim().split(/\r?\n/);

  const headers = lines[0]
    .split(/[\t,]/)
    .map(value => value.trim());

  const bookIndex = headers.indexOf("BookID");
  const chapterIndex = headers.indexOf("Chapter");
  const readingTimeIndex = headers.indexOf("ReadingTimeInSecondsKjvScourby");

  if (bookIndex === -1 || chapterIndex === -1 || readingTimeIndex === -1) {
    throw new Error("Chapters.csv is missing the required columns.");
  }

  const weights = [];

  for (let i = 1; i < lines.length; i++) {
    const columns = lines[i].split(/[\t,]/).map(value => value.trim());

    const bookId = Number(columns[bookIndex]);
    const chapter = Number(columns[chapterIndex]);
    const readingTime = Number(columns[readingTimeIndex]);

    if (
      !Number.isInteger(bookId) ||
      !Number.isInteger(chapter) ||
      !Number.isFinite(readingTime) ||
      readingTime <= 0
    ) {
      throw new Error(`Invalid Bible chapter data on CSV row ${i + 1}.`);
    }

    weights.push({
      bookId,
      chapter,
      weight: readingTime
    });
  }

  if (weights.length !== 1189) {
    throw new Error(
      `Expected 1189 Bible chapters but found ${weights.length}.`
    );
  }

  window.bibleChapterWeights = weights;

  return weights;
}

function splitBibleChaptersByWorkload(
  chapterWeights,
  partWeights
) {
  const totalChapters = chapterWeights.length;
  const numberOfParts = partWeights.length;

  if (!totalChapters || !numberOfParts) {
    throw new Error("Chapter data or reading periods are empty.");
  }

  if (numberOfParts > totalChapters) {
    throw new Error(
      "There are more reading periods than Bible chapters."
    );
  }

  const weights = chapterWeights.map(item =>
    typeof item === "number" ? item : item.weight
  );

  if (weights.some(weight => !Number.isFinite(weight) || weight <= 0)) {
    throw new Error("Invalid chapter reading-time weights.");
  }

  if (partWeights.some(weight => !Number.isFinite(weight) || weight <= 0)) {
    throw new Error("Invalid reading-period weights.");
  }

  const allocations = [];
  let chapterCursor = 0;
  let remainingWorkload = weights.reduce(
    (sum, weight) => sum + weight,
    0
  );

  let remainingPartWeight = partWeights.reduce(
    (sum, weight) => sum + weight,
    0
  );

  for (let i = 0; i < numberOfParts; i++) {
    const remainingParts = numberOfParts - i;

    if (remainingParts === 1) {
      allocations.push(totalChapters - chapterCursor);
      break;
    }

    const targetWorkload =
      remainingWorkload *
      partWeights[i] /
      remainingPartWeight;

    const minimumRemainingChapters = remainingParts - 1;
    const maximumEnd = totalChapters - minimumRemainingChapters;

    let bestEnd = chapterCursor + 1;
    let currentWorkload = 0;
    let bestDifference = Infinity;

    for (
      let end = chapterCursor + 1;
      end <= maximumEnd;
      end++
    ) {
      currentWorkload += weights[end - 1];

      const difference = Math.abs(
        currentWorkload - targetWorkload
      );

      if (difference < bestDifference) {
        bestDifference = difference;
        bestEnd = end;
      } else if (currentWorkload > targetWorkload) {
        break;
      }
    }

    const allocatedWorkload = weights
      .slice(chapterCursor, bestEnd)
      .reduce((sum, weight) => sum + weight, 0);

    allocations.push(bestEnd - chapterCursor);

    chapterCursor = bestEnd;
    remainingWorkload -= allocatedWorkload;
    remainingPartWeight -= partWeights[i];
  }

  return allocations;
}

function createBibleMonthlyObjective(goal, month, start, end, trackingMode) {
  const objective = {
    id: uid(),
    month: month,
    goalId: goal.id,
    title: `Read Bible: ${bibleRangeTitle(start, end).replace("Read ", "")}`,
    target: end - start + 1,
    unit: "chapters",
    achieved: 0,
    trackingMode: trackingMode,
    generated: true,
    createdAt: new Date().toISOString()
  };

  data.monthly.push(objective);

  return objective;
}

async function generateBiblePlan(goal) {
  const startDate = goal.startDate;
  const endDate = goal.endDate;

  if (!startDate || !endDate || endDate < startDate) {
    throw new Error("Please check the goal dates.");
  }

  if (
    Number(startDate.slice(0, 4)) !== selectedYear ||
    Number(endDate.slice(0, 4)) !== selectedYear
  ) {
    throw new Error(
      `For now, both dates must be within ${selectedYear}.`
    );
  }

  if (BIBLE_CHAPTERS !== 1189) {
    throw new Error("Bible chapter data validation failed.");
  }

  // LOAD CHAPTER READING-TIME DATA
  const chapterWeights = await loadBibleChapterWeights();

  if (chapterWeights.length !== BIBLE_CHAPTERS) {
    throw new Error("Incorrect number of Bible chapter weights.");
  }

  let chapterCursor = 1;

  // =====================================
  // MONTHLY-ONLY PLAN
  // =====================================

  if (goal.commitment === "monthly") {
    const months = [];

    const start = new Date(`${startDate}T12:00:00`);
    const end = new Date(`${endDate}T12:00:00`);

    for (
      let month = new Date(
        start.getFullYear(),
        start.getMonth(),
        1,
        12
      );
      month <= end;
      month.setMonth(month.getMonth() + 1)
    ) {
      const monthStart = new Date(
        Math.max(
          start.getTime(),
          new Date(
            month.getFullYear(),
            month.getMonth(),
            1,
            12
          ).getTime()
        )
      );

      const monthEnd = new Date(
        Math.min(
          end.getTime(),
          new Date(
            month.getFullYear(),
            month.getMonth() + 1,
            0,
            12
          ).getTime()
        )
      );

      const days = Math.round(
        (monthEnd - monthStart) / 86400000
      ) + 1;

      months.push({
        month: month.getMonth(),
        weight: days
      });
    }

    const allocations = splitBibleChaptersByWorkload(
      chapterWeights,
      months.map(item => item.weight)
    );

    months.forEach((item, index) => {
      const count = allocations[index];
      const endChapter = chapterCursor + count - 1;

      createBibleMonthlyObjective(
        goal,
        item.month,
        chapterCursor,
        endChapter,
        "direct"
      );

      chapterCursor = endChapter + 1;
    });

    return;
  }

  // =====================================
  // DAILY OR MONTHLY + DAILY PLAN
  // =====================================

  const dates = getPlanDates(
    startDate,
    endDate,
    goal.daysPerWeek
  );

  if (!dates.length) {
    throw new Error(
      "No working days were found in the selected date range."
    );
  }

  const allocations = splitBibleChaptersByWorkload(
    chapterWeights,
    dates.map(() => 1)
  );

  const monthlyObjectives = {};

  dates.forEach((date, index) => {
    const count = allocations[index];

    if (count === 0) return;

    const endChapter = chapterCursor + count - 1;
    const month = getMonthFromDate(date);

    let monthlyId = null;

    // CREATE OR UPDATE MONTHLY OBJECTIVES
    if (goal.commitment === "both") {

      if (!monthlyObjectives[month]) {

        monthlyObjectives[month] =
          createBibleMonthlyObjective(
            goal,
            month,
            chapterCursor,
            endChapter,
            "daily"
          );

        monthlyObjectives[month].firstChapter =
          chapterCursor;

      } else {

        const objective = monthlyObjectives[month];

        objective.target += count;

        objective.title =
          `Read Bible: ${bibleRangeTitle(
            objective.firstChapter,
            endChapter
          ).replace("Read ", "")}`;
      }

      monthlyId = monthlyObjectives[month].id;
    }

    // CREATE DAILY OBJECTIVE
    data.daily.push({
      id: uid(),
      goalId: goal.id,
      monthlyId: monthlyId,
      date: date,
      title: bibleRangeTitle(
        chapterCursor,
        endChapter
      ),
      target: count,
      achieved: 0,
      unit: "chapters",
      generated: true,
      createdAt: new Date().toISOString()
    });

    chapterCursor = endChapter + 1;
  });

  // FINAL VALIDATION
  if (chapterCursor !== BIBLE_CHAPTERS + 1) {
    throw new Error(
      "Bible schedule validation failed. Not all chapters were allocated."
    );
  }
}
// =====================================
// GENERATE MONTHLY BOOK READING PLAN
// =====================================

async function generateBookReadingPlan(goal, specificData) {

  const books = specificData.books || [];

  if (books.length === 0) {
    throw new Error("Please add at least one book.");
  }

  const start = new Date(`${goal.startDate}T00:00:00`);
  const end = new Date(`${goal.endDate}T00:00:00`);

  const availableMonths =
    (end.getFullYear() - start.getFullYear()) * 12 +
    (end.getMonth() - start.getMonth()) + 1;

  if (books.length > availableMonths) {
    throw new Error(
      `You have ${availableMonths} months available, but entered ${books.length} books.`
    );
  }

  const validBooks = books.map(book => ({
    title: book.title.trim(),
    author: book.author.trim(),
    pages: Math.round(Number(book.pages))
  }));

  if (validBooks.some(book =>
    !book.title || !Number.isFinite(book.pages) || book.pages <= 0
  )) {
    throw new Error("Please enter a valid title and page count for every book.");
  }

  goal.bookPlan = true;
  goal.books = validBooks;

  validBooks.forEach((book, index) => {

    // Assign one book to each consecutive month.
    const monthStart = new Date(
      start.getFullYear(),
      start.getMonth() + index,
      1
    );

    const monthEnd = new Date(
      monthStart.getFullYear(),
      monthStart.getMonth() + 1,
      0
    );

    // Respect the actual goal start and end dates.
    const readingStart = new Date(
      Math.max(monthStart.getTime(), start.getTime())
    );

    const readingEnd = new Date(
      Math.min(monthEnd.getTime(), end.getTime())
    );

    const readingDays = [];

    for (
      let date = new Date(readingStart);
      date <= readingEnd;
      date.setDate(date.getDate() + 1)
    ) {
      readingDays.push(new Date(date));
    }

    if (readingDays.length === 0) {
      throw new Error(`No reading days available for ${book.title}.`);
    }

    // Create the monthly objective.
    const monthlyObjective = {
      id: uid(),
      month: monthStart.getMonth(),
      year: monthStart.getFullYear(),
      goalId: goal.id,
      title: `Finish reading: ${book.title}`,
      target: book.pages,
      unit: "pages",
      achieved: 0,
      trackingMode: "daily",
      generated: true
    };

    data.monthly.push(monthlyObjective);

    // Divide the book's pages evenly across available reading days.
    const pagesPerDay = Math.floor(book.pages / readingDays.length);
    const extraPages = book.pages % readingDays.length;

    readingDays.forEach((date, dayIndex) => {

      const dailyTarget =
        pagesPerDay + (dayIndex < extraPages ? 1 : 0);

      const dateKey = [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, "0"),
        String(date.getDate()).padStart(2, "0")
      ].join("-");

      data.daily.push({
        id: uid(),
        goalId: goal.id,
        monthlyId: monthlyObjective.id,
        date: dateKey,
        title: `Read ${book.title}`,
        target: dailyTarget,
        achieved: 0,
        unit: "pages",
        generated: true
      });

    });

  });
}
// =====================================
// ASCEND ACTIVITY-BASED PLAN GENERATOR
// =====================================

function getActivityDates(activity, goal) {
  const start = new Date(`${goal.startDate}T12:00:00`);
  const end = new Date(`${goal.endDate}T12:00:00`);
  const dates = [];

  if (activity.frequency === "event") return dates;

  if (activity.frequency === "once") {
    const date = activity.scheduledDate;
    return date && date >= goal.startDate && date <= goal.endDate
      ? [date]
      : [];
  }

  for (
    let current = new Date(start);
    current <= end;
    current.setDate(current.getDate() + 1)
  ) {
    const date = [
      current.getFullYear(),
      String(current.getMonth() + 1).padStart(2, "0"),
      String(current.getDate()).padStart(2, "0")
    ].join("-");

    const day = current.getDay();
    const elapsed = Math.round(
      (current.getTime() - start.getTime()) / 86400000
    );

    let scheduled = false;

    switch (activity.frequency) {
      case "daily":
        scheduled = true;
        break;

      case "weekdays":
        scheduled = (activity.weekdays || []).includes(day);
        break;

      case "weekly":
        scheduled = elapsed % 7 === 0;
        break;

      case "monthly":
        scheduled = current.getDate() === start.getDate();
        break;

      case "interval":
        scheduled = elapsed % Number(activity.intervalDays) === 0;
        break;
    }

    if (scheduled) dates.push(date);
  }

  return dates;
}

function getActivityMonthKey(date) {
  return Number(date.slice(5, 7)) - 1;
}

function createActivityMonthlyObjective(goal, activity, month, target, trackingMode) {
  const objective = {
    id: uid(),
    goalId: goal.id,
    activityId: activity.id,
    activityTitle: activity.title,
    month,
    title: activity.title,
    target,
    achieved: 0,
    unit: activity.unit,
    trackingMode,
    generated: true,
    createdAt: new Date().toISOString()
  };

  data.monthly.push(objective);

  return objective;
}

function generateActivityPlan(goal, activity) {
  const dates = getActivityDates(activity, goal);

  if (!dates.length) return;

  const monthlyObjectives = {};
  const totalTarget = Number(activity.target);

  // TOTAL TARGET: e.g. save KSh 90,000
  if (activity.targetMode === "total") {
    const monthlyDates = {};

    dates.forEach(date => {
      const month = getActivityMonthKey(date);
      if (!monthlyDates[month]) monthlyDates[month] = [];
      monthlyDates[month].push(date);
    });

    const totalOccurrences = dates.length;
    let allocated = 0;

    const monthlyTargets = {};

    Object.entries(monthlyDates).forEach(([month, monthDates], index, entries) => {
      const target = index === entries.length - 1
        ? totalTarget - allocated
        : Math.round(totalTarget * monthDates.length / totalOccurrences * 100) / 100;

      monthlyTargets[month] = target;
      allocated += target;
    });

    if (goal.commitment === "monthly") {
      Object.entries(monthlyTargets).forEach(([month, target]) => {
        createActivityMonthlyObjective(
          goal, activity, Number(month), target, "direct"
        );
      });

      return;
    }

    let dailyAllocated = 0;

    dates.forEach((date, index) => {
      const month = getActivityMonthKey(date);
      const monthDates = monthlyDates[month];

      const monthlyTarget = monthlyTargets[month];
      const dailyTarget = index === dates.length - 1
        ? totalTarget - dailyAllocated
        : Math.round((totalTarget / totalOccurrences) * 100) / 100;

      dailyAllocated += dailyTarget;

      let monthlyId = null;

      if (goal.commitment === "both") {
        if (!monthlyObjectives[month]) {
          monthlyObjectives[month] = createActivityMonthlyObjective(
            goal,
            activity,
            month,
            monthlyTarget,
            "daily"
          );
        }

        monthlyId = monthlyObjectives[month].id;
      }

      data.daily.push({
        id: uid(),
        goalId: goal.id,
        activityId: activity.id,
        activityTitle: activity.title,
        monthlyId,
        date,
        title: activity.title,
        target: dailyTarget,
        achieved: 0,
        unit: activity.unit,
        generated: true,
        createdAt: new Date().toISOString()
      });
    });

    return;
  }

  // RECURRING ACTIVITY TARGETS
  if (goal.commitment === "monthly") {
    const monthlyTotals = {};

    dates.forEach(date => {
      const month = getActivityMonthKey(date);
      monthlyTotals[month] =
        (monthlyTotals[month] || 0) + Number(activity.target);
    });

    Object.entries(monthlyTotals).forEach(([month, target]) => {
      createActivityMonthlyObjective(
        goal, activity, Number(month), target, "direct"
      );
    });

    return;
  }

  dates.forEach(date => {
    const month = getActivityMonthKey(date);
    const target = Number(activity.target);
    let monthlyId = null;

    if (goal.commitment === "both") {
      if (!monthlyObjectives[month]) {
        monthlyObjectives[month] = createActivityMonthlyObjective(
          goal, activity, month, target, "daily"
        );
      } else {
        monthlyObjectives[month].target += target;
      }

      monthlyId = monthlyObjectives[month].id;
    }

    data.daily.push({
      id: uid(),
      goalId: goal.id,
      activityId: activity.id,
      activityTitle: activity.title,
      monthlyId,
      date,
      title: activity.title,
      target,
      achieved: 0,
      unit: activity.unit,
      generated: true,
      createdAt: new Date().toISOString()
    });
  });
}

function createSingleGoalActivity(goal, specificData = {}) {

  const target = Number($("goalTarget").value);
  const unit = $("goalTargetUnit").value.trim();
  const frequency = $("goalTargetFrequency").value;

  const weekdays = Array.from(
    document.querySelectorAll(
      'input[name="goalTargetWeekdays"]:checked'
    )
  ).map(input => Number(input.value));

  if (!target || target <= 0) {
    throw new Error("Please enter a valid goal target.");
  }

  if (!unit) {
    throw new Error("Please enter a measurement unit.");
  }

  if (frequency === "weekdays" && weekdays.length === 0) {
    throw new Error("Please select your working days.");
  }

  return {
    id: uid(),
    title: goal.title,
    frequency,
    weekdays,
    measurement: "quantity",
    target,
    unit,
    targetMode: "per_occurrence"
  };
}
function initializeGoals() {
  
// =====================================
// ACTIVITIES ADDED BEFORE GOAL SAVING
// =====================================

let draftActivities = [];
let editingActivityId = null;
// SHOW GOAL TARGET ONLY WHEN THERE ARE NO MULTIPLE ACTIVITIES
$("goalHasMultipleActivities").addEventListener("change", () => {

  const hasMultipleActivities =
    $("goalHasMultipleActivities").value === "yes";

  $("singleGoalTargetFields").hidden = hasMultipleActivities;

});
// SHOW SELECTED WEEKDAYS FOR SINGLE GOALS
$("goalTargetFrequency").addEventListener("change", () => {

  $("goalTargetWeekdaysField").hidden =
    $("goalTargetFrequency").value !== "weekdays";

});
function renderActivityDrafts() {
  const list = $("activityDraftList");

  list.innerHTML = "";

  if (draftActivities.length === 0) {
    list.innerHTML = `
      <div class="empty-state">
        <p>No activities added yet.</p>
        <small>Add at least one activity to make your goal actionable.</small>
      </div>
    `;
    return;
  }

  draftActivities.forEach(activity => {
    const card = document.createElement("div");
    card.className = "activity-draft-card";

    const title = document.createElement("strong");
    title.textContent = activity.title;

    const details = document.createElement("p");

    let schedule = activity.frequency;

    if (activity.frequency === "weekdays") {
      const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
      schedule = activity.weekdays.map(day => names[day]).join(", ");
    }

    if (activity.frequency === "interval") {
      schedule = `Every ${activity.intervalDays} days`;
    }

    if (activity.frequency === "once") {
      schedule = `Once: ${activity.scheduledDate}`;
    }

    details.textContent =
      `${schedule} · Target: ${activity.target} ${activity.unit}`;

    const actions = document.createElement("div");

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.textContent = "Edit";
    editButton.dataset.editActivity = activity.id;

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.textContent = "Remove";
    removeButton.dataset.removeActivity = activity.id;

    actions.append(editButton, removeButton);
    card.append(title, details, actions);
    list.appendChild(card);
  });
}
 
$("goalForm").addEventListener("submit", async event => {
  event.preventDefault();

  const title = $("goalTitle").value.trim();

  if (!title) {
    toast("Please enter a goal.");
    return;
  }

  const startDate = $("goalStartDate").value;
  const endDate = $("goalEndDate").value;
  const commitment = $("goalCommitment").value;
  const daysPerWeek = Number($("goalDaysPerWeek").value);
  const multipleAnswer = $("goalHasMultipleActivities").value;

  if (!startDate || !endDate || endDate < startDate) {
    toast("Please check your goal dates.");
    return;
  }

  if (!multipleAnswer) {
    toast("Please indicate whether this goal needs multiple activities.");
    return;
  }

  if (multipleAnswer === "yes" && draftActivities.length < 2) {
    toast("Please add at least two activities.");
    return;
  }

  const goal = {
    id: uid(),
    title,
    category: $("goalCategory").value,
    priority: $("goalPriority").value,
    why: $("goalWhy").value.trim(),
    startDate,
    endDate,
    commitment,
    daysPerWeek: commitment === "monthly" ? 0 : daysPerWeek,
    activities: [],
    generated: false,
    createdAt: new Date().toISOString()
  };


try {
  const isBiblePlan = /bible/i.test(goal.title);

  let specificData = {};

  try {
    specificData = JSON.parse(
      $("goalSpecificData")?.value || "{}"
    );
  } catch (error) {
    console.warn("Could not read goal-specific answers.", error);
  }

  const isBookPlan = specificData.planType === "books";

  if (isBiblePlan) {

    await generateBiblePlan(goal);
    goal.generated = true;

  } else if (isBookPlan) {

    await generateBookReadingPlan(goal, specificData);
    goal.generated = true;

  } else {

    let activities;

    if (multipleAnswer === "yes") {

      activities = draftActivities.map(activity => ({
  ...activity,
  weekdays: [...(activity.weekdays || [])],

  targetMode: activity.measurement === "amount"
    ? "total"
    : "per_occurrence"
}));

    } else {

      activities = [
        createSingleGoalActivity(goal, specificData)
      ];

    }

    goal.activities = activities;

    activities.forEach(activity => {
      generateActivityPlan(goal, activity);
    });

    goal.generated = true;
  }

  data.goals.push(goal);

  await save();

  draftActivities = [];
  editingActivityId = null;

  renderActivityDrafts();

  event.target.reset();

  $("goalCommitment").value = "both";
  $("goalDaysPerWeek").value = "7";
  $("goalDaysPerWeekField").hidden = false;

  $("activityBuilderSection").hidden = true;

  toast(
    isBiblePlan
      ? "Bible goal and reading schedule created!"
      : isBookPlan
        ? "Books and monthly reading schedules created!"
        : "Goal and activity schedules generated successfully!"
  );

} catch (error) {

  data.goals = data.goals.filter(item => item.id !== goal.id);
  data.monthly = data.monthly.filter(item => item.goalId !== goal.id);
  data.daily = data.daily.filter(item => item.goalId !== goal.id);

  console.error("Goal creation error:", error);

  toast(error.message || "Unable to create goal.");
}

});

// SHOW OR HIDE DAILY COMMITMENT SETTINGS

function updateCommitmentFields() {
  const commitment = $("goalCommitment").value;

  $("goalDaysPerWeekField").hidden =
    commitment === "monthly";
}

$("goalCommitment").addEventListener(
  "change",
  updateCommitmentFields
);

updateCommitmentFields();

  // UPLOAD OR CHANGE YEARLY GOAL IMAGE

  $("goalsList").addEventListener("change", async event => {

    const input = event.target.closest("[data-goal-image-input]");

    if (!input) return;

    const file = input.files[0];

    if (!file) return;

    const goalId = input.dataset.goalImageInput;

    const goal = data.goals.find(item => item.id === goalId);

    if (!goal) {
      toast("Goal not found.");
      return;
    }

    if (!currentUser || !currentUser.id) {
      toast("Please sign in before uploading an image.");
      input.value = "";
      return;
    }

    const allowedTypes = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp"
    };

    if (!allowedTypes[file.type]) {
      toast("Only JPG, PNG and WEBP images are allowed.");
      input.value = "";
      return;
    }

    if (file.size > 3 * 1024 * 1024) {
      toast("Image must not exceed 3 MB.");
      input.value = "";
      return;
    }

    try {

      const extension = allowedTypes[file.type];

      const imagePath =
        `${currentUser.id}/${goalId}-${uid()}.${extension}`;

      const { data: uploaded, error: uploadError } =
        await supabaseClient.storage
          .from("goal-images")
          .upload(imagePath, file, {
            cacheControl: "3600",
            upsert: false,
            contentType: file.type
          });

      if (uploadError) throw uploadError;

      const { data: publicData } = supabaseClient.storage
        .from("goal-images")
        .getPublicUrl(uploaded.path);

      goal.imageUrl = publicData.publicUrl;
      goal.imagePath = uploaded.path;

      await save();

      toast("Goal image uploaded successfully!");

    } catch (error) {

      console.error("Goal image upload error:", error);

      toast("Unable to upload image. Please try again.");

    } finally {
      input.value = "";
    }

  });


  
  // INDEPENDENT GOAL EXPANSION

  $("goalsList").addEventListener("click", event => {

    const button = event.target.closest("[data-toggle-goal]");

    if (!button) return;

    // Find only the card containing the clicked button
    const goalCard = button.closest(".goal-card");

    if (!goalCard) return;

    // Find details belonging to this specific goal
    const details = goalCard.querySelector(".goal-hidden-details");

    if (!details) return;

    // Toggle only this goal
    details.hidden = !details.hidden;

    button.classList.toggle("expanded", !details.hidden);

  });

  // DELETE YEARLY GOAL

  $("goalsList").addEventListener("click", event => {

    const button = event.target.closest("[data-delete-goal]");

    if (!button) return;

    const id = button.dataset.deleteGoal;

    if (!confirm("Delete this goal and its linked objectives?")) return;

    const monthlyIds = data.monthly
      .filter(item => item.goalId === id)
      .map(item => item.id);

    data.goals = data.goals.filter(goal => goal.id !== id);
    data.monthly = data.monthly.filter(item => item.goalId !== id);
    data.daily = data.daily.filter(task => !monthlyIds.includes(task.monthlyId));

    save();

    toast("Goal deleted successfully!");

  });
// =====================================
// ADD / EDIT / REMOVE GOAL ACTIVITIES
// =====================================

$("addActivityBtn").addEventListener("click", () => {

  const title = $("activityTitle").value.trim();
  const frequency = $("activityFrequency").value;
  const measurement = $("activityMeasurement").value;

  const weekdays = Array.from(
    document.querySelectorAll(
      'input[name="activityWeekdays"]:checked'
    )
  ).map(input => Number(input.value));

  const intervalDays = Number($("activityInterval").value);
  const scheduledDate = $("activityScheduledDate").value;

  const target = measurement === "completion"
    ? 1
    : Number($("activityTarget").value);

  const unit = measurement === "completion"
    ? "completion"
    : $("activityUnit").value.trim();

  if (!title) {
    toast("Enter an activity name.");
    return;
  }

  if (measurement !== "completion" && (!target || target <= 0)) {
    toast("Enter a valid activity target.");
    return;
  }

  if (measurement !== "completion" && !unit) {
    toast("Enter the activity measurement unit.");
    return;
  }

  if (frequency === "weekdays" && weekdays.length === 0) {
    toast("Select at least one day.");
    return;
  }

  if (frequency === "interval" && intervalDays < 1) {
    toast("Enter a valid interval.");
    return;
  }

  if (frequency === "once" && !scheduledDate) {
    toast("Select the scheduled date.");
    return;
  }

  const activity = {
    id: editingActivityId || uid(),
    title,
    frequency,
    weekdays,
    intervalDays: frequency === "interval" ? intervalDays : null,
    scheduledDate: frequency === "once" ? scheduledDate : null,
    measurement,
    target,
    unit
  };

  if (editingActivityId) {
    const index = draftActivities.findIndex(
      item => item.id === editingActivityId
    );

    if (index !== -1) {
      draftActivities[index] = activity;
    }
  } else {
    draftActivities.push(activity);
  }

  editingActivityId = null;

  $("activityTitle").value = "";
  $("activityTarget").value = "";
  $("activityUnit").value = "";
  $("activityInterval").value = "2";
  $("activityScheduledDate").value = "";

  document.querySelectorAll(
    'input[name="activityWeekdays"]'
  ).forEach(input => input.checked = false);

  $("addActivityBtn").textContent = "+ Add Activity";

  renderActivityDrafts();

  toast("Activity added.");
});

// Edit or remove activities
$("activityDraftList").addEventListener("click", event => {

  const editButton = event.target.closest("[data-edit-activity]");
  const removeButton = event.target.closest("[data-remove-activity]");

  if (editButton) {

    const activity = draftActivities.find(
      item => item.id === editButton.dataset.editActivity
    );

    if (!activity) return;

    editingActivityId = activity.id;

    $("activityTitle").value = activity.title;
    $("activityFrequency").value = activity.frequency;
    $("activityMeasurement").value = activity.measurement;
    $("activityTarget").value = activity.target;
    $("activityUnit").value = activity.unit;
    $("activityInterval").value = activity.intervalDays || 2;
    $("activityScheduledDate").value = activity.scheduledDate || "";

    document.querySelectorAll(
      'input[name="activityWeekdays"]'
    ).forEach(input => {
      input.checked = activity.weekdays.includes(Number(input.value));
    });

    $("activityWeekdaysField").hidden = activity.frequency !== "weekdays";
    $("activityIntervalField").hidden = activity.frequency !== "interval";
    $("activityDateField").hidden = activity.frequency !== "once";

    $("addActivityBtn").textContent = "Update Activity";

    $("activityTitle").focus();
  }

  if (removeButton) {

    const id = removeButton.dataset.removeActivity;

    draftActivities = draftActivities.filter(
      item => item.id !== id
    );

    if (editingActivityId === id) {
      editingActivityId = null;
      $("addActivityBtn").textContent = "+ Add Activity";
    }

    renderActivityDrafts();
  }
});
// =====================================
// SHOW ACTIVITIES ONLY WHEN USER SELECTS YES
// =====================================

const multipleActivitiesAnswer = $("goalHasMultipleActivities");
const activityBuilder = $("activityBuilderSection");

if (multipleActivitiesAnswer && activityBuilder) {

    // Always hidden when the form is first opened
    activityBuilder.hidden = true;

    multipleActivitiesAnswer.addEventListener("change", () => {

        const requiresMultiple = multipleActivitiesAnswer.value === "yes";

        activityBuilder.hidden = !requiresMultiple;

        if (!requiresMultiple) {
            draftActivities = [];
            editingActivityId = null;

            $("activityTitle").value = "";
            $("activityTarget").value = "";
            $("activityUnit").value = "";

            renderActivityDrafts();
        }

    });
}
// =====================================
// ACTIVITY EDITOR FIELD CONTROLS
// =====================================

const activityFrequency = $("activityFrequency");

if (activityFrequency) {
    activityFrequency.addEventListener("change", () => {
        const frequency = activityFrequency.value;

        $("activityWeekdaysField").hidden = frequency !== "weekdays";
        $("activityIntervalField").hidden = frequency !== "interval";
        $("activityDateField").hidden = frequency !== "once";
    });
}

}

// =====================================
// DISPLAY YEARLY GOALS
// =====================================

function renderGoals() {

  $("goalCount").textContent =
    `${data.goals.length} goals`;

  $("goalsList").innerHTML = data.goals.length

    ? data.goals.map(goal => {

        const progress = getGoalProgress(goal.id);

        return `
          <div class="goal-card">

            <div class="yearly-goal-layout">

              <label
                class="yearly-goal-avatar goal-image-clickable"
                for="goalImage-${goal.id}"
                title="Upload or change image">

                ${goal.imageUrl ? `
                  <img
                    src="${escapeHTML(goal.imageUrl)}"
                    alt="${escapeHTML(goal.title)}"
                    loading="lazy">
                ` : `
                  <div class="yearly-goal-placeholder">
                    <i data-lucide="image"></i>
                    <small>Upload image</small>
                  </div>
                `}

                <input
                  type="file"
                  id="goalImage-${goal.id}"
                  accept="image/jpeg,image/png,image/webp"
                  data-goal-image-input="${goal.id}"
                  hidden>

              </label>

              <div class="yearly-goal-content">

                <button
                  type="button"
                  class="goal-expand-btn"
                  data-toggle-goal="${goal.id}">

                  <h3>${escapeHTML(goal.title)}</h3>

                  <i data-lucide="chevron-down"></i>

                </button>

                <div class="card-footer">
                  <small>Yearly progress</small>
                  <strong>${progress}%</strong>
                </div>

                <div class="progress-track">
                  <div class="progress-fill"
                    style="width:${progress}%">
                  </div>
                </div>

              </div>

            </div>

            <div
              class="goal-hidden-details"
              id="goalDetails-${goal.id}"
              hidden>

              <span class="category-tag">
                ${escapeHTML(goal.category)}
              </span>

              <p>
                ${escapeHTML(
                  goal.why || "A commitment to your future."
                )}
              </p>

              <div class="card-footer">
                <small>
                  Priority: ${escapeHTML(goal.priority)}
                </small>

                <button
                  class="delete-btn"
                  data-delete-goal="${goal.id}">
                  Delete
                </button>
              </div>

            </div>

          </div>
        `;

      }).join("")

    : `
      <div class="empty-state">
        Your ${selectedYear} journey starts here.
        Add your first yearly goal.
      </div>
    `;

  $("monthlyGoal").innerHTML = `
    <option value="">Choose a yearly goal</option>

    ${data.goals.map(goal => `
      <option value="${goal.id}">
        ${escapeHTML(goal.title)}
      </option>
    `).join("")}
  `;
}

// =====================================
// PART 2: MONTHLY OBJECTIVES
// =====================================

function initializeMonths() {

  // Create month dropdown

  $("monthlyMonth").innerHTML = MONTHS.map(
    (month, index) => `
      <option value="${index}">
        ${month}
      </option>
    `
  ).join("");

  // Create all 12 month cards

  $("monthGrid").innerHTML = MONTHS.map(
    (month, index) => `
      <button
        class="month-card ${index === 0 ? "selected" : ""}"
        data-month="${index}">

        <strong>${month}</strong>

        <span id="monthCount${index}">
          0 objectives
        </span>

      </button>
    `
  ).join("");

  // Select a month

  $("monthGrid").addEventListener("click", event => {

    const card = event.target.closest("[data-month]");

    if (!card) return;

    selectedMonth = Number(card.dataset.month);

    $("monthlyMonth").value = selectedMonth;

    renderMonths();
  });

  // Change month through dropdown

  $("monthlyMonth").addEventListener("change", () => {

    selectedMonth = Number($("monthlyMonth").value);

    renderMonths();
  });

  // Add monthly objective

  $("monthlyForm").addEventListener("submit", event => {

    event.preventDefault();

    const goalId = $("monthlyGoal").value;

    const title = $("monthlyTitle").value.trim();

    const target = Number(
      $("monthlyTarget").value
    ) || 0;

    const month = Number(
      $("monthlyMonth").value
    );

    if (!goalId) {
      toast("Select a yearly goal first.");
      return;
    }

    if (!title) {
      toast("Enter your monthly objective.");
      return;
    }

    const objective = {

      id: uid(),

      month: month,

      goalId: goalId,

      title: title,

      target: Math.max(0, target),

      unit: $("monthlyUnit").value.trim(),

      createdAt: new Date().toISOString()

    };

    data.monthly.push(objective);

    selectedMonth = month;

    event.target.reset();

    $("monthlyMonth").value = selectedMonth;

    save();

    toast("Monthly objective added!");
  });

  // Delete monthly objective

  $("monthlyList").addEventListener("click", event => {

    const button = event.target.closest(
      "[data-delete-monthly]"
    );

    if (!button) return;

    const id = button.dataset.deleteMonthly;

    if (!confirm(
      "Delete this monthly objective and its daily tasks?"
    )) {
      return;
    }

    data.monthly = data.monthly.filter(
      item => item.id !== id
    );

    data.daily = data.daily.filter(
      task => task.monthlyId !== id
    );

    save();

    toast("Monthly objective deleted!");
  });

  // UPDATE DIRECT MONTHLY ACHIEVEMENT

  $("monthlyList").addEventListener("change", event => {

    const input = event.target.closest(
      "[data-monthly-achievement]"
    );

    if (!input) return;

    const objective = data.monthly.find(
      item => item.id === input.dataset.monthlyAchievement
    );

    if (!objective) return;

    objective.achieved = Math.min(
      Number(objective.target),
      Math.max(0, Number(input.value) || 0)
    );

    save();

    toast("Monthly achievement updated!");

  });

}

// =====================================
// DISPLAY MONTHLY OBJECTIVES
// =====================================

function renderMonths() {

  // Highlight selected month

  document.querySelectorAll(".month-card")
    .forEach(card => {

      card.classList.toggle(
        "selected",
        Number(card.dataset.month) === selectedMonth
      );

    });

  // Display number of objectives in each month

  MONTHS.forEach((month, index) => {

    const count = data.monthly.filter(
      item => item.month === index
    ).length;

    $(`monthCount${index}`).textContent =
      `${count} objectives`;

  });

  // Display selected month title

  $("monthlyHeading").textContent =
    `${MONTHS[selectedMonth]} Objectives`;

  // Get objectives for selected month

  const objectives = data.monthly.filter(
    item => item.month === selectedMonth
  );

  // Display monthly objectives

  $("monthlyList").innerHTML = objectives.length

    ? objectives.map(item => {

        const goal = data.goals.find(
          g => g.id === item.goalId
        );

        const progress = getMonthlyProgress(item);

        return `

          <div class="goal-card">

            <span class="category-tag">
              ${escapeHTML(goal?.category || "Goal")}
            </span>

            <h3>${escapeHTML(item.title)}</h3>

            <p>
              Linked yearly goal:
              ${escapeHTML(goal?.title || "Unassigned")}
            </p>

            <div class="card-footer">

              <small>
                Target:
                ${formatNumber(item.target)}
                ${escapeHTML(item.unit)}
              </small>

              <strong>${progress}%</strong>

            </div>

            <div class="progress-track">

              <div class="progress-fill"
                style="width:${progress}%">
              </div>

            </div>
             ${item.trackingMode === "direct" ? `
  <div class="field">
    <label>
      Amount achieved (${escapeHTML(item.unit)})
    </label>

    <input
      type="number"
      min="0"
      max="${item.target}"
      value="${Number(item.achieved || 0)}"
      data-monthly-achievement="${item.id}">
  </div>
` : ""}

            <div class="card-footer">

              <small>
                Progress from daily achievements
              </small>

              <button
                class="delete-btn"
                data-delete-monthly="${item.id}">
                Delete
              </button>

            </div>

          </div>

        `;

      }).join("")

    : `

      <div class="empty-state">

        No objectives for ${MONTHS[selectedMonth]} yet.

        Add your monthly objectives to get started.

      </div>

    `;

}

// =====================================
// PART 3: DAILY OBJECTIVES
// =====================================

// INITIALIZE DAILY OBJECTIVES

function initializeDaily() {

  $("dailyDate").value = selectedDate;

  // Change selected date

  $("dailyDate").addEventListener("change", () => {

    if (!$("dailyDate").value) return;

    selectedDate = $("dailyDate").value;

    calendarYear = Number(selectedDate.slice(0, 4));

    calendarMonth = getMonthFromDate(selectedDate);

    renderCalendar();
    populateDailyDropdown();
    renderDaily();

  });

  // ADD DAILY OBJECTIVE

  $("dailyForm").addEventListener("submit", event => {

    event.preventDefault();

    const title = $("dailyTitle").value.trim();

    const date = $("dailyDate").value;

    const monthlyId = $("dailyMonthly").value;

    const target = Math.max(
      1,
      Number($("dailyTarget").value) || 1
    );

    const unit = $("dailyUnit").value.trim();

    if (!title || !date) {

      toast("Enter your daily objective and date.");

      return;

    }

    const objective = data.monthly.find(
      item => item.id === monthlyId
    );

    if (
      objective &&
      objective.month !== getMonthFromDate(date)
    ) {

      toast("Choose an objective from the same month.");

      return;

    }

    const task = {

      id: uid(),

      date: date,

      title: title,

      monthlyId: monthlyId,

      target: target,

      unit: unit,

      achieved: 0,

      createdAt: new Date().toISOString()

    };

    data.daily.push(task);

    selectedDate = date;

    calendarYear = Number(date.slice(0, 4));

    calendarMonth = getMonthFromDate(date);

    event.target.reset();

    $("dailyDate").value = selectedDate;

    $("dailyTarget").value = 1;

    save();

    toast("Daily objective added successfully!");

  });

  // UPDATE ACHIEVEMENT

  $("dailyList").addEventListener("change", event => {

    const input = event.target.closest(
      "[data-achievement]"
    );

    if (!input) return;

    const task = data.daily.find(
      item => item.id === input.dataset.achievement
    );

    if (!task) return;

    task.achieved = Math.min(
      task.target,
      Math.max(0, Number(input.value) || 0)
    );

    save();

    toast("Your achievement has been updated!");

  });

  // DELETE DAILY OBJECTIVE

  $("dailyList").addEventListener("click", event => {

    const button = event.target.closest(
      "[data-delete-task]"
    );

    if (!button) return;

    if (!confirm("Delete this daily objective?")) return;

    data.daily = data.daily.filter(
      task => task.id !== button.dataset.deleteTask
    );

    save();

    toast("Daily objective deleted!");

  });

}

// =====================================
// MONTHLY OBJECTIVE DROPDOWN
// =====================================

function populateDailyDropdown() {

  const month = getMonthFromDate(selectedDate);

  const objectives = data.monthly.filter(
    item => item.month === month
  );

  $("dailyMonthly").innerHTML = `

    <option value="">
      Optional - Link to monthly objective
    </option>

    ${objectives.map(item => `

      <option value="${item.id}">
        ${escapeHTML(item.title)}
      </option>

    `).join("")}

  `;

}

// =====================================
// DISPLAY DAILY OBJECTIVES
// =====================================

function renderDaily() {

  const tasks = data.daily.filter(
    task => task.date === selectedDate
  );

  $("selectedDateTitle").textContent = new Date(
    selectedDate + "T12:00:00"
  ).toLocaleDateString("en", {

    weekday: "long",

    day: "numeric",

    month: "long",

    year: "numeric"

  });

  // Calculate daily completion

  const completion = dailyCompletion(tasks);

  $("dailyCompletion").textContent =
    `${completion}% complete`;

  // Display tasks

  $("dailyList").innerHTML = tasks.length

    ? tasks.map(task => {

        const objective = data.monthly.find(
          item => item.id === task.monthlyId
        );

        const progress = taskProgress(task);

        return `

          <div class="daily-item">

            <div class="daily-item-content">

              <h4>${escapeHTML(task.title)}</h4>

              <small>

                ${objective
                  ? "Linked: " + escapeHTML(objective.title) + " | "
                  : ""}

                Target:
                ${formatNumber(task.target)}
                ${escapeHTML(task.unit)}

              </small>

              <div class="daily-progress">

                ${progress}% achieved

              </div>

              <div class="progress-track">

                <div
                  class="progress-fill"
                  style="width:${progress}%">
                </div>

              </div>

            </div>

            <div class="task-actions">

              <label>
                Amount achieved
              </label>

              <input

                class="achievement-input"

                type="number"

                min="0"

                max="${task.target}"

                value="${task.achieved}"

                data-achievement="${task.id}"

                aria-label="Amount achieved">

              <button

                class="delete-btn"

                data-delete-task="${task.id}">

                Delete

              </button>

            </div>

          </div>

        `;

      }).join("")

    : `

      <div class="empty-state">

        Nothing scheduled for this day.

        Add your first daily objective above.

      </div>

    `;

}

// =====================================
// PART 3: INTERACTIVE CALENDAR
// =====================================

function initializeCalendar() {

  // SELECT CALENDAR DATE

  $("calendarDays").addEventListener("click", event => {

    const button = event.target.closest("[data-date]");

    if (!button) return;

    selectedDate = button.dataset.date;

    $("dailyDate").value = selectedDate;

    populateDailyDropdown();

    renderCalendar();

    renderDaily();

  });

  // PREVIOUS MONTH

  $("prevMonth").addEventListener("click", () => {

    calendarMonth--;

    if (calendarMonth < 0) {

      calendarMonth = 11;

      calendarYear--;

    }

    renderCalendar();

  });

  // NEXT MONTH

  $("nextMonth").addEventListener("click", () => {

    calendarMonth++;

    if (calendarMonth > 11) {

      calendarMonth = 0;

      calendarYear++;

    }

    renderCalendar();

  });

}

// =====================================
// DISPLAY CALENDAR
// =====================================

function renderCalendar() {

  const firstDay = new Date(
    calendarYear,
    calendarMonth,
    1
  ).getDay();

  const daysInMonth = new Date(
    calendarYear,
    calendarMonth + 1,
    0
  ).getDate();

  $("calendarTitle").textContent =
    `${MONTHS[calendarMonth]} ${calendarYear}`;

  let html = "";

  // Empty spaces before first day

  for (let i = 0; i < firstDay; i++) {

    html += `
      <div class="day empty"></div>
    `;

  }

  // Generate calendar dates

  for (let day = 1; day <= daysInMonth; day++) {

    const date =

      `${calendarYear}-${String(calendarMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

    const hasTasks = data.daily.some(
      task => task.date === date
    );

    const selected = date === selectedDate;

    const today = date === localDate();

    const completedTasks = data.daily.filter(
      task =>
        task.date === date &&
        taskProgress(task) >= 100
    ).length;

    html += `

      <button

        class="day

          ${selected ? "selected" : ""}

          ${today ? "today" : ""}

          ${hasTasks ? "has-tasks" : ""}

          ${hasTasks && completedTasks === data.daily.filter(t => t.date === date).length
            ? "day-completed"
            : ""}"

        data-date="${date}">

        ${day}

      </button>

    `;

  }

  $("calendarDays").innerHTML = html;

}

// =====================================
// DAILY PROGRESS SUMMARY
// =====================================

function getDailySummary(date) {

  const tasks = data.daily.filter(
    task => task.date === date
  );

  const total = tasks.length;

  const completed = tasks.filter(
    task => taskProgress(task) >= 100
  ).length;

  const incomplete = total - completed;

  const progress = dailyCompletion(tasks);

  return {

    total,

    completed,

    incomplete,

    progress

  };

}

// =====================================
// DAILY MOTIVATIONAL MESSAGE
// =====================================

function getDailyMessage() {

  const summary = getDailySummary(selectedDate);

  if (summary.total === 0) {

    return "A new day is a new opportunity. Plan your actions.";

  }

  if (summary.progress === 100) {

    return "Excellent! You achieved all your daily targets. Keep going!";

  }

  if (summary.progress >= 75) {

    return "You're almost there! Finish strong.";

  }

  if (summary.progress >= 40) {

    return "Good progress. Stay focused on your priorities.";

  }

  return "Take one step at a time. Small actions create big results.";

}

// =====================================
// PART 4: DASHBOARD
// =====================================

function renderDashboard() {

  // Statistics

  $("totalGoals").textContent = data.goals.length;

  $("totalMonthly").textContent = data.monthly.length;

  $("totalDaily").textContent = data.daily.length;

  // Overall progress

  const overall = getOverallProgress();

  $("overallProgress").textContent = `${overall}%`;

  $("overallBar").style.width = `${overall}%`;

  // Yearly goals overview

  $("dashboardGoals").innerHTML = data.goals.length

    ? data.goals.slice(0, 6).map(goal => {

        const progress = getGoalProgress(goal.id);

        return `

          <div class="overview-item">

            <div class="overview-top">

              <span>${escapeHTML(goal.title)}</span>

              <span>${progress}%</span>

            </div>

            <div class="progress-track">

              <div
                class="progress-fill"
                style="width:${progress}%">
              </div>

            </div>

          </div>

        `;

      }).join("")

    : `

      <div class="empty-state">

        Add your first yearly goal to see your progress here.

      </div>

    `;

  // Today's objectives

  const todayTasks = data.daily.filter(
    task => task.date === localDate()
  );

  $("todayPreview").innerHTML = todayTasks.length

    ? todayTasks.slice(0, 5).map(task => `

        <div class="daily-item">

          <div>

            <h4>${escapeHTML(task.title)}</h4>

            <small>
              ${taskProgress(task)}% completed
            </small>

          </div>

          <strong>
            ${task.achieved}/${task.target}
          </strong>

        </div>

      `).join("")

    : `

      <div class="empty-state">

        No tasks scheduled for today.

      </div>

    `;

  // Dashboard insight

  const insight = getInsights()[0];

  $("dashboardInsight").innerHTML = insight

    ? `<p>${escapeHTML(insight.description)}</p>`

    : `<p>Keep building your momentum!</p>`;

}

// =====================================
// PART 4: ANALYTICS
// =====================================

function renderAnalytics() {

  // Completed daily objectives

  const completed = data.daily.filter(
    task => taskProgress(task) >= 100
  ).length;

  const pending = data.daily.length - completed;

  $("completedDaily").textContent = completed;

  $("pendingDaily").textContent = pending;

  // Monthly achievement rate

  const monthlyRate = data.monthly.length

    ? Math.round(

        data.monthly.reduce(

          (sum, item) =>
            sum + getMonthlyProgress(item),

          0

        ) / data.monthly.length

      )

    : 0;

  $("monthlyRate").textContent = `${monthlyRate}%`;

  // Consistency rate

  const dates = [...new Set(
    data.daily.map(task => task.date)
  )];

  const completedDays = dates.filter(date => {

    const tasks = data.daily.filter(
      task => task.date === date
    );

    return dailyCompletion(tasks) === 100;

  }).length;

  const consistency = dates.length

    ? Math.round(
        completedDays / dates.length * 100
      )

    : 0;

  $("consistencyRate").textContent =
    `${consistency}%`;

  // Monthly progress breakdown

  $("analyticsMonths").innerHTML = MONTHS.map(
    (month, index) => {

      const objectives = data.monthly.filter(
        item => item.month === index
      );

      const progress = objectives.length

        ? Math.round(

            objectives.reduce(

              (sum, item) =>
                sum + getMonthlyProgress(item),

              0

            ) / objectives.length

          )

        : 0;

      return `

        <div class="analytics-row">

          <span>${month}</span>

          <div class="progress-track">

            <div
              class="progress-fill"
              style="width:${progress}%">
            </div>

          </div>

          <strong>${progress}%</strong>

        </div>

      `;

    }

  ).join("");

}

// =====================================
// SMART RECOMMENDATIONS
// =====================================

function getInsights() {

  const insights = [];

  // No goals

  if (!data.goals.length) {

    insights.push({

      icon: "target",

      title: "Start with your vision",

      description:
        "Create your yearly goals before planning monthly and daily activities."

    });

  }

  // Goals without monthly objectives

  if (data.goals.length && !data.monthly.length) {

    insights.push({

      icon: "calendar-days",

      title: "Break down your goals",

      description:
        "Turn your big yearly goals into smaller monthly objectives."

    });

  }

  // Unfinished daily tasks

  const incomplete = data.daily.filter(
    task => taskProgress(task) < 100
  );

  if (incomplete.length) {

    insights.push({

      icon: "focus",

      title: "Review unfinished objectives",

      description:
        `You have ${incomplete.length} daily objectives that are not fully achieved. Review and reschedule them.`

    });

  }

  // Neglected yearly goals

  const neglected = data.goals.filter(goal => {

    const objectives = data.monthly.filter(
      item => item.goalId === goal.id
    );

    return objectives.length === 0 ||

      objectives.every(
        item => getMonthlyProgress(item) === 0
      );

  });

  if (neglected.length) {

    insights.push({

      icon: "alert-circle",

      title: "Give attention to neglected goals",

      description:
        `Consider creating milestones or recording progress for: ${neglected.map(g => g.title).join(", ")}.`

    });

  }

  // No daily plan

  const todayTasks = data.daily.filter(
    task => task.date === localDate()
  );

  if (!todayTasks.length) {

    insights.push({

      icon: "sun",

      title: "Plan your day",

      description:
        "You have no tasks scheduled today. Add meaningful actions that move your goals forward."

    });

  }

  // All daily objectives completed

  if (
    todayTasks.length &&
    dailyCompletion(todayTasks) === 100
  ) {

    insights.push({

      icon: "trophy",

      title: "Excellent execution!",

      description:
        "You have achieved all your recorded targets for today. Keep building consistency."

    });

  }

  // General encouragement

  if (
    data.goals.length &&
    data.monthly.length &&
    data.daily.length
  ) {

    insights.push({

      icon: "trending-up",

      title: "Keep building momentum",

      description:
        "Your yearly goals, monthly milestones and daily actions are connected. Review your progress regularly."

    });

  }

  return insights;

}

// =====================================
// DISPLAY RECOMMENDATIONS
// =====================================

function renderRecommendations() {

  const insights = getInsights();

  $("recommendationList").innerHTML = insights.length

    ? insights.map(item => `

        <div class="insight-card">

          <div class="insight-icon">

            <i data-lucide="${item.icon}"></i>

          </div>

          <div>

            <h3>${escapeHTML(item.title)}</h3>

            <p>${escapeHTML(item.description)}</p>

          </div>

        </div>

      `).join("")

    : `

      <div class="empty-state">

        Your planner is ready for your next chapter.

      </div>

    `;

}

// =====================================
// EXPORT BACKUP
// =====================================
function initializeExport() {

  $("exportBtn").addEventListener("click", () => {

    allYearsData[selectedYear] = data;

    const backup = {
      version: 2,
      exportedAt: new Date().toISOString(),
      selectedYear: selectedYear,
      years: allYearsData
    };

    const blob = new Blob(
      [JSON.stringify(backup, null, 2)],
      { type: "application/json" }
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;
    link.download = `ascend-${selectedYear}-backup.json`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);

    toast("All your years have been backed up!");

  });
}

// =====================================
// IMPORT BACKUP
// =====================================
function initializeImport() {

  $("importFile").addEventListener("change", async event => {

    const file = event.target.files[0];

    if (!file) return;

    try {

      const imported = JSON.parse(await file.text());

      let importedYears = {};

      // New multi-year backup format
      if (
        imported.version === 2 &&
        imported.years &&
        typeof imported.years === "object"
      ) {

        importedYears = imported.years;

      }

      // Older single-year backup format
      else if (
        Array.isArray(imported.goals) &&
        Array.isArray(imported.monthly) &&
        Array.isArray(imported.daily)
      ) {

        importedYears[imported.selectedYear || selectedYear] = imported;

      }

      else {

        throw new Error("Invalid backup file");

      }

      // Validate imported years
      for (const yearData of Object.values(importedYears)) {

        if (
          !yearData ||
          !Array.isArray(yearData.goals) ||
          !Array.isArray(yearData.monthly) ||
          !Array.isArray(yearData.daily)
        ) {
          throw new Error("Invalid year data");
        }

      }

      if (!confirm(
        "Replace all existing planner data with this backup?"
      )) {
        return;
      }

      allYearsData = importedYears;

      if (
        imported.version === 2 &&
        importedYears[imported.selectedYear]
      ) {
        selectedYear = Number(imported.selectedYear);
      }

      data = getYearData(selectedYear);

      $("yearSelector").value = selectedYear;

      selectedMonth = 0;
      calendarMonth = 0;
      calendarYear = selectedYear;

      selectedDate = `${selectedYear}-01-01`;

      $("dailyDate").value = selectedDate;

      await save();
      updateYearDisplay();

      renderAll();

      toast("All planner data restored successfully!");

    } catch (error) {

      console.error(error);

      toast("Invalid backup file.");

    } finally {

      event.target.value = "";

    }

  });

}
// =====================================
// DARK MODE
// =====================================

// =====================================
// DARK MODE
// =====================================

function initializeTheme() {

  const themeBtn = $("themeBtn");

  if (!themeBtn) return;

  // Restore saved theme
  const isDark = localStorage.getItem("ascendDark") === "true";

  document.body.classList.toggle("dark", isDark);

  // Display the correct icon
  function updateThemeIcon() {

    themeBtn.innerHTML = document.body.classList.contains("dark")
      ? '<i data-lucide="sun"></i>'
      : '<i data-lucide="moon"></i>';

    if (window.lucide) {
      lucide.createIcons();
    }

  }

  updateThemeIcon();

  // Toggle theme
  themeBtn.addEventListener("click", () => {

    document.body.classList.toggle("dark");

    const darkMode = document.body.classList.contains("dark");

    localStorage.setItem("ascendDark", darkMode);

    updateThemeIcon();

  });

}

// =====================================
// RENDER ALL APPLICATION SECTIONS
// =====================================

function renderAll() {

  renderGoals();

  renderMonths();

  renderCalendar();

  populateDailyDropdown();

  renderDaily();

  renderDashboard();

  renderAnalytics();

  renderRecommendations();

  if (window.lucide) {

    lucide.createIcons();

  }

}

// =====================================
// INITIALIZE APPLICATION
// =====================================
// =====================================
// INITIALIZE APPLICATION
// =====================================

async function initializeApp() {

  await loadData();

  initializeYearSelector();
  updateYearDisplay();

  initializeNavigation();

  initializeGoals();

  initializeMonths();

  initializeDaily();

  initializeCalendar();

  initializeExport();

  initializeImport();

  initializeTheme();

  initializeMobileNavigation();

  renderAll();
}

// =====================================
// START APPLICATION
// =====================================

function initializeCollapsibles() {
  document.querySelectorAll("[data-collapse-trigger]")
    .forEach(button => {
      button.addEventListener("click", () => {
        const targetId = button.dataset.collapseTrigger;
        const content = document.getElementById(targetId);

        if (!content) return;

        const isOpen = button.getAttribute("aria-expanded") === "true";

        button.setAttribute("aria-expanded", String(!isOpen));
        content.hidden = isOpen;

        const icon = button.querySelector(".collapse-icon");

        if (icon) {
          icon.textContent = isOpen ? "+" : "−";
        }
      });
    });
}

// ==========================================
// MOBILE NAVIGATION
// ==========================================

function initializeMobileNavigation() {

  const menuButton = document.getElementById("mobileMenuBtn");
  const sidebar = document.querySelector(".sidebar");
  const overlay = document.getElementById("mobileOverlay");

  if (!menuButton || !sidebar || !overlay) return;

  function openMenu() {

    sidebar.classList.add("mobile-open");
    overlay.classList.add("active");

    menuButton.setAttribute("aria-expanded", "true");

    menuButton.innerHTML = '<i data-lucide="x"></i>';

    if (window.lucide) lucide.createIcons();

  }

  function closeMenu() {

    sidebar.classList.remove("mobile-open");
    overlay.classList.remove("active");

    menuButton.setAttribute("aria-expanded", "false");

    menuButton.innerHTML = '<i data-lucide="menu"></i>';

    if (window.lucide) lucide.createIcons();

  }

  menuButton.addEventListener("click", () => {

    if (sidebar.classList.contains("mobile-open")) {
      closeMenu();
    } else {
      openMenu();
    }

  });

  overlay.addEventListener("click", closeMenu);

  sidebar.querySelectorAll("[data-tab]").forEach(button => {

    button.addEventListener("click", () => {

      closeMenu();

    });

  });

  window.addEventListener("resize", () => {

    if (window.innerWidth > 768) {
      closeMenu();
    }

  });

}
function updateYearDisplay() {

  const year = selectedYear;

  $("currentYearDisplay").textContent =
    `${year} EDITION`;

  $("welcomeYear").textContent = year;

  $("journeyYear").textContent =
    `YOUR ${year} JOURNEY`;

  $("goalsYearHeading").textContent =
    `Your ${year} Vision`;

  $("footerYear").textContent = year;

  document.title =
    `ASCEND ${year} | Personal Growth Planner`;
}

// ==========================================
// ASCEND FRONTEND AUTHENTICATION
// DEMO ONLY - REPLACE WITH SUPABASE LATER
// ==========================================

let plannerInitialized = false;
let appUIInitialized = false;

const AUTH_USERS_KEY = "ascendDemoUsers";
const AUTH_SESSION_KEY = "ascendDemoSession";

function getAuthUsers() {
  try {
    return JSON.parse(
      localStorage.getItem(AUTH_USERS_KEY) || "{}"
    );
  } catch {
    return {};
  }
}

// Password hashing for the frontend prototype.
// Requires HTTPS or localhost.
async function hashPassword(password, salt) {
  const encoder = new TextEncoder();

  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );

  const result = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: Uint8Array.from(
        atob(salt),
        char => char.charCodeAt(0)
      ),
      iterations: 150000,
      hash: "SHA-256"
    },
    key,
    256
  );

  return btoa(
    String.fromCharCode(
      ...new Uint8Array(result)
    )
  );
}

function createSalt() {
  const bytes = crypto.getRandomValues(
    new Uint8Array(16)
  );

  return btoa(
    String.fromCharCode(...bytes)
  );
}

// ==========================================
// SWITCH AUTHENTICATION VIEWS
// ==========================================

function showAuthView(view) {
  const views = [
    "login",
    "register",
    "recovery"
  ];

  views.forEach(name => {
    const element = document.getElementById(
      name + "View"
    );

    if (!element) return;

    element.hidden = name !== view;
    element.classList.toggle(
      "active",
      name === view
    );
  });

  showAuthMessage("");

  if (window.lucide) {
    lucide.createIcons();
  }
}

// ==========================================
// AUTHENTICATION MESSAGES
// ==========================================

function showAuthMessage(message, type = "error") {
  const element = document.getElementById("authMessage");

  if (!element) return;

  element.textContent = message;

  element.className = "auth-message";

  if (message) {
    element.classList.add("show", type);
  }
}

// ==========================================
// PASSWORD VISIBILITY
// ==========================================

function initializePasswordVisibility() {
  document.querySelectorAll(
    "[data-toggle-password]"
  ).forEach(button => {

    button.addEventListener("click", () => {
      const input = document.getElementById(
        button.dataset.togglePassword
      );

      if (!input) return;

      const visible = input.type === "password";

      input.type = visible ? "text" : "password";

      button.innerHTML = visible
        ? '<i data-lucide="eye-off"></i>'
        : '<i data-lucide="eye"></i>';

      button.setAttribute(
        "aria-label",
        visible ? "Hide password" : "Show password"
      );

      if (window.lucide) {
        lucide.createIcons();
      }
    });

  });
}

// ==========================================
// PASSWORD STRENGTH
// ==========================================

function initializePasswordStrength() {
  const input = document.getElementById(
    "registerPassword"
  );

  const bar = document.getElementById(
    "passwordStrengthBar"
  );

  const text = document.getElementById(
    "passwordStrengthText"
  );

  if (!input || !bar || !text) return;

  input.addEventListener("input", () => {
    const password = input.value;

    let score = 0;

    if (password.length >= 8) score++;
    if (/[A-Z]/.test(password)) score++;
    if (/[a-z]/.test(password)) score++;
    if (/[0-9]/.test(password)) score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;

    const levels = [
      { label: "Very weak", width: "10%", color: "#dc5555" },
      { label: "Weak", width: "25%", color: "#dc5555" },
      { label: "Fair", width: "45%", color: "#e6a23c" },
      { label: "Good", width: "70%", color: "#8ba65b" },
      { label: "Strong", width: "85%", color: "#429b78" },
      { label: "Very strong", width: "100%", color: "#269b70" }
    ];

    const level = password.length
      ? levels[score]
      : { label: "Password strength", width: "0%", color: "transparent" };

    bar.style.width = level.width;
    bar.style.backgroundColor = level.color;
    text.textContent = level.label;
  });
}

// ==========================================
// OPEN THE PLANNER
// ==========================================

let currentUser = null;
async function openPlanner(user) {
  currentUser = user;

  document.getElementById("authScreen").hidden = true;
  document.getElementById("plannerApp").hidden = false;

  if (!appUIInitialized) {
    await initializeApp();
    appUIInitialized = true;
  } else {
    // Load the newly signed-in user's own data
    await loadData();

    updateYearDisplay();
    renderAll();
  }

  if (window.lucide) {
    lucide.createIcons();
  }
}

// ==========================================
// REGISTER ACCOUNT - SUPABASE
// ==========================================

function initializeRegistration() {
  const form = document.getElementById("registerForm");

  if (!form) return;

  form.addEventListener("submit", async event => {
    event.preventDefault();
    showAuthMessage("");

    const name = document.getElementById("registerName").value.trim();
    const email = document.getElementById("registerEmail").value.trim().toLowerCase();
    const password = document.getElementById("registerPassword").value;
    const confirmPassword = document.getElementById("confirmPassword").value;
    const terms = document.getElementById("acceptTerms").checked;

    if (!name || !email || !password) {
      return showAuthMessage("Please fill in all required fields.");
    }

    if (password.length < 8) {
      return showAuthMessage("Password must contain at least 8 characters.");
    }

    if (password !== confirmPassword) {
      return showAuthMessage("Your passwords do not match.");
    }

    if (!terms) {
      return showAuthMessage("Please accept the terms and conditions.");
    }

    const button = form.querySelector('button[type="submit"]');

    if (button) {
      button.disabled = true;
      button.textContent = "Creating account...";
    }

    try {
      const { data, error } = await supabaseClient.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: name
          }
        }
      });

      if (error) throw error;

      form.reset();

      if (data.session && data.user) {
        showAuthMessage("Account created successfully!", "success");
        await openPlanner(data.user);
          } else {
        showAuthMessage(
          "Account created successfully! You can now sign in with your email and password.",
          "success"
        );
      }
    } catch (error) {
  console.error("Registration error:", error);

  let message = "Unable to create your account. Please try again.";

  const errorText = error.message?.toLowerCase() || "";

  if (
    errorText.includes("already registered") ||
    errorText.includes("already been registered") ||
    errorText.includes("user already registered")
  ) {
    message = "This email is already registered. Please sign in instead.";
  } else if (errorText.includes("password")) {
    message = "Please choose a stronger password with at least 8 characters.";
  } else if (errorText.includes("invalid email")) {
    message = "Please enter a valid email address.";
  } else if (errorText.includes("network")) {
    message = "Connection problem. Please check your internet and try again.";
  }

  showAuthMessage(message);
} 
    finally {
      if (button) {
        button.disabled = false;
        button.innerHTML = 'Create account <i data-lucide="arrow-right"></i>';
      }

      if (window.lucide) lucide.createIcons();
    }
  });
}

// ==========================================
// LOGIN - SUPABASE
// ==========================================

function initializeLogin() {
  const form = document.getElementById("loginForm");

  if (!form) return;

  form.addEventListener("submit", async event => {
    event.preventDefault();
    showAuthMessage("");

    const email = document.getElementById("loginEmail").value.trim().toLowerCase();
    const password = document.getElementById("loginPassword").value;
    const button = form.querySelector('button[type="submit"]');

    if (!email || !password) {
      return showAuthMessage("Enter your email and password.");
    }

    if (button) {
      button.disabled = true;
      button.textContent = "Signing in...";
    }

    try {
      const { data, error } = await supabaseClient.auth.signInWithPassword({
        email,
        password
      });

      if (error) throw error;

      form.reset();

      await openPlanner(data.user);

    } catch (error) {
  console.error("Login error:", error);

  let message = "Unable to sign in. Please try again.";

  if (
    error.message === "Invalid login credentials" ||
    error.message === "Email not confirmed"
  ) {
    message = "Incorrect email or password. Please check your details and try again.";
  } else if (
    error.message?.toLowerCase().includes("network")
  ) {
    message = "Connection problem. Please check your internet and try again.";
  }

  showAuthMessage(message);
}
    finally {
      if (button) {
        button.disabled = false;
        button.innerHTML = 'Sign in <i data-lucide="arrow-right"></i>';
      }

      if (window.lucide) lucide.createIcons();
    }
  });
}

// ==========================================
// PASSWORD RECOVERY - SUPABASE
// ==========================================

function initializeRecovery() {
  const form = document.getElementById("recoveryForm");

  if (!form) return;

  form.addEventListener("submit", async event => {
    event.preventDefault();
    showAuthMessage("");

    const email = document.getElementById("recoveryEmail").value.trim().toLowerCase();

    if (!email) {
      return showAuthMessage("Please enter your email address.");
    }

    try {
      const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin
      });

      if (error) throw error;

      form.reset();

      showAuthMessage(
        "If an account exists for that email, a password recovery link has been sent.",
        "success"
      );

    } catch (error) {
      console.error("Recovery error:", error);
      showAuthMessage(error.message || "Unable to send recovery email.");
    }
  });
}

// ==========================================
// AUTHENTICATION NAVIGATION
// ==========================================

function initializeAuthNavigation() {
  document.querySelectorAll("[data-auth-view]")
    .forEach(button => {
      button.addEventListener("click", () => {
        showAuthMessage("");
        showAuthView(button.dataset.authView);
      });
    });
}

// ==========================================
// LOGOUT - SUPABASE
// ==========================================

function initializeLogout() {
  const button = document.getElementById("logoutBtn");

  if (!button) return;

  button.addEventListener("click", async () => {
    button.disabled = true;

    try {
      const { error } = await supabaseClient.auth.signOut();

      if (error) throw error;

      currentUser = null;

      document.getElementById("plannerApp").hidden = true;
      document.getElementById("authScreen").hidden = false;

      showAuthView("login");
      showAuthMessage("You have signed out successfully.", "success");

      const loginForm = document.getElementById("loginForm");
      if (loginForm) loginForm.reset();

    } catch (error) {
      console.error("Logout error:", error);
      showAuthMessage(error.message || "Unable to sign out.");

    } finally {
      button.disabled = false;
    }
  });
}

// ==========================================
// AUTHENTICATION STARTUP - SUPABASE
// ==========================================

async function initializeAuthentication() {
  initializeAuthNavigation();
  initializePasswordVisibility();
  initializePasswordStrength();
  initializeRegistration();
  initializeLogin();
  initializeRecovery();
  initializeLogout();

  try {
    const { data, error } = await supabaseClient.auth.getSession();

    if (error) throw error;

    if (data.session && data.session.user) {
      openPlanner(data.session.user);
    } else {
      currentUser = null;
      showAuthView("login");
    }

  } catch (error) {
    console.error("Authentication startup error:", error);
    showAuthView("login");
    showAuthMessage("Unable to verify your session. Please try again.");
  }
}

// ==========================================
// APPLICATION START
// ==========================================

document.addEventListener(
  "DOMContentLoaded",
  initializeAuthentication
);
// =============================================
// ASCEND SMART GOAL SUGGESTION ENGINE
// =============================================

(function initializeSmartGoalSuggestions() {

  const $ = id => document.getElementById(id);

  const category = $("goalCategory");
  const suggestion = $("goalSuggestion");
  const suggestionField = $("goalSuggestionField");
  const customField = $("customGoalField");
  const customTitle = $("customGoalTitle");
  const goalTitle = $("goalTitle");
  const details = $("goalDetailsFields");
  const questionsContainer = $("goalSpecificQuestions");
  const questionsFields = $("goalQuestionsFields");
  const questionsHeading = $("goalQuestionsHeading");
  const questionsDescription = $("goalQuestionsDescription");
  const activityBuilder = $("activityBuilderSection");
  const saveButton = $("saveGoalBtn");
  const goalForm = $("goalForm");

  if (!category || !suggestion || !goalForm) {
    console.error("Ascend goal suggestion elements are missing.");
    return;
  }

  // ---------------------------------------------
  // GOAL TEMPLATE LIBRARY
  // ---------------------------------------------

  const goalTemplates = {

    "Spirituality": [
      { title: "Read the entire Bible" },
      { title: "Read the New Testament" },
      { title: "Complete a Bible study programme" },
      { title: "Develop a daily prayer routine" },
      { title: "Memorise scripture" },
      { title: "Complete a devotional programme" },
      { title: "Read the Quran" },
      { title: "Develop a meditation routine" }
    ],

    "Health & Fitness": [
      { title: "Lose weight" },
      { title: "Gain healthy weight" },
      { title: "Build muscle" },
      { title: "Improve cardiovascular fitness" },
      { title: "Run a 5K or 10K" },
      { title: "Improve my eating habits" },
      { title: "Improve my sleep routine" },
      { title: "Quit smoking" }
    ],

    "Personal Development": [
  {
    title: "Read personal development books",
    bookPlan: true,
    bookPurpose: "personal"
  },
  { title: "Learn a new language" },
  { title: "Improve my communication skills" },
  { title: "Develop public speaking skills" },
  { title: "Build self-discipline" },
  { title: "Improve time management" },
  { title: "Develop leadership skills" },
  { title: "Reduce social media usage" }
],
    "Education & Learning": [
  {
    title: "Read academic or educational books",
    bookPlan: true,
    bookPurpose: "academic"
  },
  { title: "Complete a university degree" },
  { title: "Complete a master's degree" },
  { title: "Prepare for professional examinations" },
  { title: "Learn French" },
  { title: "Learn programming" },
  { title: "Learn data analysis" },
  { title: "Complete an online certification" },
  { title: "Complete my research project or thesis" }
],
    "Career & Profession": [
      { title: "Get a new job" },
      { title: "Secure a promotion" },
      { title: "Change careers" },
      { title: "Obtain a professional licence" },
      { title: "Build a professional portfolio" },
      { title: "Apply for international employment" },
      { title: "Increase my professional income" },
      { title: "Establish a private practice" }
    ],

    "Finance & Wealth": [
      {
        title: "Save a specific amount of money",
        questions: [
          { key: "targetAmount", label: "How much do you want to save? (KSh)", type: "number" },
          { key: "currentSavings", label: "How much have you already saved? (KSh)", type: "number" },
          { key: "monthlySaving", label: "How much can you save monthly? (KSh)", type: "number" }
        ]
      },
      {
        title: "Build an emergency fund",
        questions: [
          { key: "targetAmount", label: "Emergency fund target (KSh)", type: "number" },
          { key: "currentSavings", label: "Current emergency savings (KSh)", type: "number" }
        ]
      },
      {
        title: "Pay off my debts",
        questions: [
          { key: "debtAmount", label: "Total outstanding debt (KSh)", type: "number" },
          { key: "monthlyPayment", label: "Monthly repayment target (KSh)", type: "number" }
        ]
      },
      { title: "Save for a car" },
      { title: "Save for land" },
      { title: "Start investing" },
      { title: "Build passive income" },
      { title: "Create a monthly budget" }
    ],

    "Family": [
      { title: "Pay school fees", questions: [
        { key: "student", label: "Student or beneficiary name", type: "text" },
        { key: "school", label: "School or institution", type: "text" },
        { key: "totalFees", label: "Total fees required (KSh)", type: "number" },
        { key: "paidFees", label: "Amount already paid (KSh)", type: "number" },
        { key: "deadline", label: "Payment deadline", type: "date" },
        { key: "terms", label: "Number of payment instalments", type: "number" }
      ] },
      { title: "Build or improve a family home" },
      { title: "Support my parents financially" },
      { title: "Save for my children's education" },
      { title: "Build a family emergency fund" },
      { title: "Plan a family holiday" }
    ],

    "Relationships & Social Life": [
      { title: "Build meaningful friendships" },
      { title: "Improve my relationship with my partner" },
      { title: "Become more socially active" },
      { title: "Reconnect with old friends" },
      { title: "Build a professional network" },
      { title: "Improve my communication in relationships" }
    ],

    "Business & Entrepreneurship": [
      { title: "Start a farming business", questions: [
        { key: "farmingType", label: "Type of farming", type: "select", options: [
          "Crop farming", "Maize farming", "Wheat farming",
          "Vegetable farming", "Fruit farming", "Greenhouse farming",
          "Poultry farming", "Dairy farming", "Beef cattle",
          "Goat farming", "Sheep farming", "Pig farming",
          "Fish farming", "Beekeeping", "Mixed farming", "Other"
        ]},
        { key: "acres", label: "How many acres do you need or have?", type: "number" },
        { key: "landStatus", label: "Land arrangement", type: "select", options: [
          "I own the land", "I will lease land",
          "I need to buy land", "I am still deciding"
        ]},
        { key: "farmLocation", label: "Where will the farm be located?", type: "text" },
        { key: "productionTarget", label: "What production target do you have?", type: "text" },
        { key: "startupCapital", label: "Estimated startup capital (KSh)", type: "number" },
        { key: "availableCapital", label: "Capital currently available (KSh)", type: "number" }
      ]},

      { title: "Start poultry farming", questions: [
        { key: "birdType", label: "Type of poultry", type: "select", options: [
          "Broilers", "Layers", "Indigenous chickens", "Turkeys", "Ducks", "Other"
        ]},
        { key: "birdQuantity", label: "How many birds do you plan to start with?", type: "number" },
        { key: "landStatus", label: "Housing arrangement", type: "select", options: [
          "Housing already available", "Need to build housing", "Need to rent space"
        ]},
        { key: "startupCapital", label: "Estimated startup capital (KSh)", type: "number" },
        { key: "availableCapital", label: "Current available capital (KSh)", type: "number" }
      ]},

      { title: "Start dairy farming" },
      { title: "Establish a greenhouse" },
      { title: "Start fish farming" },
      { title: "Start goat or sheep farming" },
      { title: "Start a retail shop" },
      { title: "Start an online business" },
      { title: "Start a transport business" },
      { title: "Start a restaurant or food business" },
      { title: "Start a real estate business" },
      { title: "Register a company" },
      { title: "Develop a business plan" },
      { title: "Expand an existing business" },
      { title: "Increase business revenue" }
    ],

    "Lifestyle & Recreation": [
      { title: "Buy a car" },
      { title: "Buy land", questions: [
        { key: "location", label: "Preferred location", type: "text" },
        { key: "acres", label: "How many acres?", type: "number" },
        { key: "landBudget", label: "Estimated purchase budget (KSh)", type: "number" },
        { key: "deposit", label: "Current deposit or savings (KSh)", type: "number" }
      ]},
      { title: "Build my own house", questions: [
        { key: "location", label: "Where do you plan to build?", type: "text" },
        { key: "landStatus", label: "Do you already own land?", type: "select", options: [
          "Yes", "No", "I plan to purchase land"
        ]},
        { key: "houseType", label: "Type of house", type: "select", options: [
          "Bedsitter", "One bedroom", "Two bedroom",
          "Three bedroom", "Four or more bedrooms", "Other"
        ]},
        { key: "budget", label: "Estimated construction budget (KSh)", type: "number" }
      ]},
      { title: "Travel to a new country" },
      { title: "Visit all counties in Kenya" },
      { title: "Learn photography" },
      { title: "Learn to swim" },
      { title: "Learn a musical instrument" },
      { title: "Furnish my home" }
    ],

    "Other": [
      { title: "Start a community project" },
      { title: "Start a charity initiative" },
      { title: "Volunteer regularly" },
      { title: "Mentor young people" },
      { title: "Organise a community event" },
      { title: "Create an environmental project" }
    ]

  };

  // ---------------------------------------------
  // SHOW / HIDE GOAL CONFIGURATION
  // ---------------------------------------------

  function showGoalConfiguration() {
    details.hidden = false;
    activityBuilder.hidden = true;
    saveButton.hidden = false;
}

  function hideGoalConfiguration() {
    details.hidden = true;
    activityBuilder.hidden = true;
    saveButton.hidden = true;
    questionsContainer.hidden = true;
    questionsFields.innerHTML = "";
  }

  // ---------------------------------------------
  // RENDER GOAL-SPECIFIC QUESTIONS
  // ---------------------------------------------

function renderGoalQuestions(template) {

  questionsFields.innerHTML = "";

  const questions = template.questions || [];

  // =====================================
  // SPECIAL BOOK READING PLAN
  // =====================================

  if (template.bookPlan === true) {

    questionsHeading.textContent = `Book reading plan`;

    questionsDescription.textContent =
      template.bookPurpose === "personal"
        ? "Add the personal development books you want to read. You can add one book or several."
        : "Add the academic or educational books you want to study. You can add one book or several.";

    const bookList = document.createElement("div");
    bookList.id = "bookPlanList";
    bookList.className = "book-plan-list";

    const addBookButton = document.createElement("button");
    addBookButton.type = "button";
    addBookButton.textContent = "+ Add another book";
    addBookButton.className = "secondary-button";

    function addBookRow(book = {}) {

      const row = document.createElement("div");
      row.className = "book-plan-entry";

      const titleField = document.createElement("div");
      titleField.className = "field";

      const titleLabel = document.createElement("label");
      titleLabel.textContent = "Book title";

      const titleInput = document.createElement("input");
      titleInput.type = "text";
      titleInput.placeholder = "Enter book title";
      titleInput.required = true;
      titleInput.dataset.bookTitle = "true";
      titleInput.value = book.title || "";

      titleField.append(titleLabel, titleInput);

      const authorField = document.createElement("div");
      authorField.className = "field";

      const authorLabel = document.createElement("label");
      authorLabel.textContent = "Author (optional)";

      const authorInput = document.createElement("input");
      authorInput.type = "text";
      authorInput.placeholder = "Enter author";
      authorInput.dataset.bookAuthor = "true";
      authorInput.value = book.author || "";

      authorField.append(authorLabel, authorInput);

      const pagesField = document.createElement("div");
      pagesField.className = "field";

      const pagesLabel = document.createElement("label");
      pagesLabel.textContent = "Total pages";

      const pagesInput = document.createElement("input");
      pagesInput.type = "number";
      pagesInput.min = "1";
      pagesInput.step = "1";
      pagesInput.placeholder = "e.g. 320";
      pagesInput.required = true;
      pagesInput.dataset.bookPages = "true";
      pagesInput.value = book.pages || "";

      pagesField.append(pagesLabel, pagesInput);

      const removeButton = document.createElement("button");
      removeButton.type = "button";
      removeButton.textContent = "Remove book";
      removeButton.className = "remove-book-button";

      removeButton.addEventListener("click", () => {
        row.remove();
      });

      row.append(
        titleField,
        authorField,
        pagesField,
        removeButton
      );

      bookList.appendChild(row);
    }

    addBookButton.addEventListener("click", () => {
      addBookRow();
    });

    addBookRow();

    questionsFields.append(
      bookList,
      addBookButton
    );

    questionsContainer.hidden = false;
    return;
  }

  // =====================================
  // NORMAL GOAL-SPECIFIC QUESTIONS
  // =====================================

  if (questions.length === 0) {
    questionsContainer.hidden = true;
    return;
  }

  questionsHeading.textContent = `Details for: ${template.title}`;

  questionsDescription.textContent =
    "These details help Ascend understand your target and organise your activities.";

  questions.forEach(question => {

    const field = document.createElement("div");
    field.className = "field";

    const label = document.createElement("label");
    label.textContent = question.label;

    const input = question.type === "select"
      ? document.createElement("select")
      : document.createElement("input");

    if (question.type === "select") {

      const placeholder = document.createElement("option");
      placeholder.value = "";
      placeholder.textContent = "Select an option";
      input.appendChild(placeholder);

      question.options.forEach(optionText => {
        const option = document.createElement("option");
        option.value = optionText;
        option.textContent = optionText;
        input.appendChild(option);
      });

    } else {

      input.type = question.type || "text";

      if (input.type === "number") {
        input.min = "0";
        input.step = "any";
      }
    }

    input.dataset.goalQuestion = question.key;
    input.id = `goalQuestion_${question.key}`;

    label.htmlFor = input.id;

    field.append(label, input);
    questionsFields.appendChild(field);
  });

  questionsContainer.hidden = false;
}


  // ---------------------------------------------
  // LIFE AREA SELECTED
  // ---------------------------------------------

  category.addEventListener("change", () => {

    suggestion.innerHTML = `
      <option value="">Choose a suggested goal</option>
    `;

    const templates = goalTemplates[category.value] || [];

    templates.forEach((template, index) => {
      const option = document.createElement("option");
      option.value = String(index);
      option.textContent = template.title;
      suggestion.appendChild(option);
    });

    const customOption = document.createElement("option");
    customOption.value = "custom";
    customOption.textContent = "+ Create my own goal";
    suggestion.appendChild(customOption);

    suggestionField.hidden = !category.value;
    customField.hidden = true;
    customTitle.value = "";
    goalTitle.value = "";

    hideGoalConfiguration();
  });

  // ---------------------------------------------
  // SUGGESTION SELECTED
  // ---------------------------------------------

  suggestion.addEventListener("change", () => {

    const selectedValue = suggestion.value;

    customField.hidden = selectedValue !== "custom";
    customTitle.required = selectedValue === "custom";

    goalTitle.value = "";

    if (selectedValue === "") {
      hideGoalConfiguration();
      return;
    }

    if (selectedValue === "custom") {
      hideGoalConfiguration();
      customTitle.focus();
      return;
    }

    const template = goalTemplates[category.value]?.[
      Number(selectedValue)
    ];

    if (!template) return;

    goalTitle.value = template.title;

    renderGoalQuestions(template);
    showGoalConfiguration();
  });

  // ---------------------------------------------
  // CUSTOM GOAL ENTERED
  // ---------------------------------------------

  customTitle.addEventListener("input", () => {

    goalTitle.value = customTitle.value.trim();

    if (suggestion.value !== "custom") return;

    if (goalTitle.value.length > 0) {
      questionsContainer.hidden = true;
      showGoalConfiguration();
    } else {
      hideGoalConfiguration();
    }

  });

  // ---------------------------------------------
  // COLLECT GOAL-SPECIFIC ANSWERS
  // ---------------------------------------------

  let detailsInput = $("goalSpecificData");

  if (!detailsInput) {
    detailsInput = document.createElement("input");
    detailsInput.type = "hidden";
    detailsInput.id = "goalSpecificData";
    goalForm.appendChild(detailsInput);
  }



goalForm.addEventListener("submit", () => {

  // Keep compatibility with existing goal-saving code.
  if (suggestion.value === "custom") {
    goalTitle.value = customTitle.value.trim();
  }

  const answers = {};

  questionsFields.querySelectorAll("[data-goal-question]")
    .forEach(input => {
      if (input.value.trim() !== "") {
        answers[input.dataset.goalQuestion] = input.value.trim();
      }
    });

  // Capture book reading plan.
  const bookRows = questionsFields.querySelectorAll(".book-plan-entry");

  if (bookRows.length > 0) {
  answers.planType = "books";

  answers.books = Array.from(bookRows).map(row => ({
    title: row.querySelector("[data-book-title]")?.value.trim() || "",
    author: row.querySelector("[data-book-author]")?.value.trim() || "",
    pages: Number(row.querySelector("[data-book-pages]")?.value || 0)
  }));
}
  detailsInput.value = JSON.stringify(answers);

}, true);

})();
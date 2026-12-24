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
      daily: [],
    };
  }

  // Ensure older saved data remains compatible
  const yearData = allYearsData[year];

  if (!Array.isArray(yearData.goals)) {
    yearData.goals = [];
  }

  if (!Array.isArray(yearData.monthly)) {
    yearData.monthly = [];
  }

  if (!Array.isArray(yearData.daily)) {
    yearData.daily = [];
  }

  return yearData;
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
function getMonthlyScheduleStatus(objective) {

  const today = getTodayLocalDate();
  const progress = getMonthlyProgress(objective);

  // Fully achieved objectives are always Finished.
  if (progress >= 100) {
    return {
      label: "Finished",
      className: "finished"
    };
  }

  const year = Number(selectedYear);
  const month = Number(objective.month);

  const start = new Date(year, month, 1);
  const end = new Date(year, month + 1, 0);

  const startDate = [
    year,
    String(month + 1).padStart(2, "0"),
    "01"
  ].join("-");

  const endDate = [
    year,
    String(month + 1).padStart(2, "0"),
    String(end.getDate()).padStart(2, "0")
  ].join("-");

  if (today < startDate) {
    return progress > 0
      ? {
          label: "Ahead of schedule",
          className: "ahead"
        }
      : {
          label: "On time",
          className: "on-time"
        };
  }

  if (today > endDate) {
    return {
      label: "Behind schedule",
      className: "behind"
    };
  }

  const current = new Date(today + "T00:00:00");

  const totalDays = end.getDate();

  const elapsedDays = Math.min(
    totalDays,
    Math.max(
      0,
      Math.ceil((current - start) / 86400000)
    )
  );

  const expectedProgress =
    elapsedDays / totalDays * 100;

  if (progress > expectedProgress + 2) {
    return {
      label: "Ahead of schedule",
      className: "ahead"
    };
  }

  if (progress < expectedProgress - 2) {
    return {
      label: "Behind schedule",
      className: "behind"
    };
  }

  return {
    label: "On time",
    className: "on-time"
  };
}
function getDailyScheduleStatus(task) {

  const today = getTodayLocalDate();
  const progress = taskProgress(task);

  // Completed objectives are finished.
  if (progress >= 100) {
    return {
      label: "Finished",
      className: "finished"
    };
  }

  // Future objectives
  if (task.date > today) {
    return progress > 0
      ? {
          label: "Ahead of schedule",
          className: "ahead"
        }
      : {
          label: "On time",
          className: "on-time"
        };
  }

  // Unfinished objectives whose scheduled day has elapsed.
  if (task.date < today) {
    return {
      label: "Behind schedule",
      className: "behind"
    };
  }

  // Today's unfinished objectives.
  return {
    label: "On time",
    className: "on-time"
  };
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
function getYearlyGoalScheduleStatus(goal) {

  const today = getTodayLocalDate();

  const startDate = goal.startDate;
  const endDate = goal.endDate;

  const progress = getGoalProgress(goal.id);

  // Fully achieved goals are always Finished.
  if (progress >= 100) {
    return {
      label: "Finished",
      className: "finished"
    };
  }

  if (!startDate || !endDate) {
    return {
      label: "On time",
      className: "on-time"
    };
  }

  // Future goal
  if (today < startDate) {
    return progress > 0
      ? {
          label: "Ahead of schedule",
          className: "ahead"
        }
      : {
          label: "On time",
          className: "on-time"
        };
  }

  // Deadline passed, but goal is incomplete.
  if (today > endDate) {
    return {
      label: "Behind schedule",
      className: "behind"
    };
  }

  const start = new Date(startDate + "T00:00:00");
  const end = new Date(endDate + "T00:00:00");
  const current = new Date(today + "T00:00:00");

  const totalDays = Math.max(
    1,
    Math.ceil((end - start) / 86400000)
  );

  const elapsedDays = Math.min(
    totalDays,
    Math.max(
      0,
      Math.ceil((current - start) / 86400000)
    )
  );

  const expectedProgress = Math.round(
    elapsedDays / totalDays * 100
  );

  if (progress > expectedProgress + 2) {
    return {
      label: "Ahead of schedule",
      className: "ahead"
    };
  }

  if (progress < expectedProgress - 2) {
    return {
      label: "Behind schedule",
      className: "behind"
    };
  }

  return {
    label: "On time",
    className: "on-time"
  };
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

async function switchYear(year) {

  const newYear = Number(year);

  if (
    !Number.isInteger(newYear) ||
    newYear < START_YEAR ||
    newYear > 2200
  ) {
    toast("Please select a valid year.");
    $("yearSelector").value = selectedYear;
    return;
  }

  if (newYear === selectedYear) return;

  try {

    // Preserve the currently selected year's data.
    allYearsData[selectedYear] = data;

    // Save the current year before switching.
    await save();

    // Activate the newly selected year.
    selectedYear = newYear;

    // Load or initialize the selected year's data.
    data = getYearData(selectedYear);

    // Reset calendar and month navigation.
    selectedMonth = 0;
    calendarMonth = 0;
    calendarYear = selectedYear;

    selectedDate = `${selectedYear}-01-01`;

    // Update year selector.
    $("yearSelector").value = String(selectedYear);

    // Update year labels and page title.
    updateYearDisplay();

    // Refresh all planner sections.
    renderAll();

    // Refresh daily date and timetable.
    updateDailySelectedDate(selectedDate);

    // Persist the selected year's data.
    await save();

    toast(`Welcome to your ${selectedYear} planner!`);

  } catch (error) {

    console.error("Year switching error:", error);

    toast("Unable to switch years. Please try again.");

  }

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

// =====================================
// DAILY OBJECTIVES: RESTORE SAVED TIMETABLE
// =====================================

if (tab === "daily") {

  const navigation = $("dailyPlannerNavigation");

  const timeline = $("dailyTimelineView");
  const activities = $("dailyActivitiesView");

  const selectedDate =
    $("dailyPlanDate")?.value || getTodayLocalDate();

  // Retrieve the saved timetable for the selected date.
  const savedPlan =
    data.dailyPlans?.[selectedDate];

  if (
    savedPlan &&
    Array.isArray(savedPlan.schedule)
  ) {

    // Restore the saved timetable into memory.
    window.ascendWorkdayPlan = savedPlan;

    // Show timetable navigation.
    if (navigation) {
      navigation.hidden = false;
    }

    // Rebuild timetable content.
    if (typeof renderDailyTimeline === "function") {
      renderDailyTimeline();
    }

    // Display the timetable.
    if (typeof setDailyView === "function") {
      setDailyView("timeline");
    }

  } else {

    // No saved timetable exists for this date.
    if (navigation) {
      navigation.hidden = true;
    }

    if (timeline) {
      timeline.hidden = true;
      timeline.style.display = "none";
      timeline.classList.remove("active");
    }

    if (activities) {
      activities.hidden = true;
      activities.style.display = "none";
      activities.classList.remove("active");
    }

  }

  updateDailyActivityCount();

}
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

  const response = await fetch("./chapters.csv");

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
    throw new Error("Please check the Bible reading dates.");
  }

  if (
    Number(startDate.slice(0, 4)) !== selectedYear ||
    Number(endDate.slice(0, 4)) !== selectedYear
  ) {
    throw new Error(`Both dates must be within ${selectedYear}.`);
  }

  if (BIBLE_CHAPTERS !== 1189) {
    throw new Error("Bible chapter data validation failed.");
  }

  const chapterWeights = await loadBibleChapterWeights();

  if (chapterWeights.length !== BIBLE_CHAPTERS) {
    throw new Error("Incorrect number of Bible chapter weights.");
  }

  // Convert chapter reading time into minutes.
function getReadingDuration(firstChapter, chapterCount) {
  const weights = window.bibleChapterWeights;

  if (!Array.isArray(weights) || weights.length !== 1189) {
    throw new Error("Bible chapter duration data is missing or invalid.");
  }

  const startIndex = firstChapter - 1;
  const selectedChapters = weights.slice(
    startIndex,
    startIndex + chapterCount
  );

  if (
    selectedChapters.length !== chapterCount ||
    selectedChapters.some(chapter =>
      !Number.isFinite(Number(chapter.weight)) ||
      Number(chapter.weight) <= 0
    )
  ) {
    throw new Error("Bible reading duration data is missing or invalid.");
  }

  const totalSeconds = selectedChapters.reduce(
    (total, chapter) => total + Number(chapter.weight),
    0
  );

  return Math.max(1, Math.ceil(totalSeconds / 60));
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

      if (count > 0) {
        createBibleMonthlyObjective(
          goal,
          item.month,
          chapterCursor,
          endChapter,
          "direct"
        );
      }

      chapterCursor = endChapter + 1;
    });

    if (chapterCursor !== BIBLE_CHAPTERS + 1) {
      throw new Error("Bible monthly schedule validation failed.");
    }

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
    throw new Error("No reading days were found in the selected dates.");
  }

  const allocations = splitBibleChaptersByWorkload(
    chapterWeights,
    dates.map(() => 1)
  );

  const monthlyObjectives = {};

  dates.forEach((date, index) => {
    const count = allocations[index];

    if (count <= 0) return;

    const endChapter = chapterCursor + count - 1;
    const month = getMonthFromDate(date);

    let monthlyId = null;

    if (goal.commitment === "both") {
      if (!monthlyObjectives[month]) {
        monthlyObjectives[month] = createBibleMonthlyObjective(
          goal,
          month,
          chapterCursor,
          endChapter,
          "daily"
        );

        monthlyObjectives[month].firstChapter = chapterCursor;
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

    const estimatedMinutes = getReadingDuration(
      chapterCursor,
      count
    );

    data.daily.push({
      id: uid(),
      goalId: goal.id,
      monthlyId,
      activityId: null,
      readingType: "bible",
      date,
      title: bibleRangeTitle(chapterCursor, endChapter),
      target: count,
      achieved: 0,
      unit: "chapters",
      estimatedMinutes,
      generated: true,
      createdAt: new Date().toISOString()
    });

    chapterCursor = endChapter + 1;
  });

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

  if (!books.length) {
    throw new Error("Please add at least one book.");
  }

  const start = new Date(`${goal.startDate}T00:00:00`);
  const end = new Date(`${goal.endDate}T00:00:00`);

  if (
    !Number.isFinite(start.getTime()) ||
    !Number.isFinite(end.getTime()) ||
    end < start
  ) {
    throw new Error("Please check the book reading dates.");
  }

  const validBooks = books.map(book => ({
    title: String(book.title || "").trim(),
    author: String(book.author || "").trim(),
    pages: Math.round(Number(book.pages))
  }));

  if (validBooks.some(book =>
    !book.title ||
    !Number.isFinite(book.pages) ||
    book.pages <= 0
  )) {
    throw new Error(
      "Please enter a valid title and page count for every book."
    );
  }

  // Default reading speed: 30 pages per hour.
  const MINUTES_PER_PAGE = 2;

  goal.bookPlan = true;
  goal.books = validBooks;

  // Distribute books across available months.
  const availableMonths = [];

  for (
    let month = new Date(
      start.getFullYear(),
      start.getMonth(),
      1
    );
    month <= end;
    month.setMonth(month.getMonth() + 1)
  ) {
    availableMonths.push({
      year: month.getFullYear(),
      month: month.getMonth()
    });
  }

  // Allow multiple books in a month when necessary.
  validBooks.forEach((book, index) => {

    const monthIndex = Math.min(
      availableMonths.length - 1,
      Math.floor(
        index * availableMonths.length / validBooks.length
      )
    );

    const assignedMonth = availableMonths[monthIndex];

    const monthStart = new Date(
      assignedMonth.year,
      assignedMonth.month,
      1
    );

    const monthEnd = new Date(
      assignedMonth.year,
      assignedMonth.month + 1,
      0
    );

    const readingStart = new Date(
      Math.max(monthStart.getTime(), start.getTime())
    );

    const readingEnd = new Date(
      Math.min(monthEnd.getTime(), end.getTime())
    );

    const readingDates = [];

    for (
      let date = new Date(readingStart);
      date <= readingEnd;
      date.setDate(date.getDate() + 1)
    ) {
      readingDates.push(new Date(date));
    }

    if (!readingDates.length) {
      throw new Error(
        `No reading days available for ${book.title}.`
      );
    }

    // Monthly reading objective.
    const monthlyObjective = {
      id: uid(),
      month: assignedMonth.month,
      year: assignedMonth.year,
      goalId: goal.id,
      title: `Finish reading: ${book.title}`,
      target: book.pages,
      unit: "pages",
      achieved: 0,
      trackingMode: "daily",
      generated: true
    };

    data.monthly.push(monthlyObjective);

    // Distribute pages evenly across reading dates.
    const pagesPerDay = Math.floor(
      book.pages / readingDates.length
    );

    const extraPages =
      book.pages % readingDates.length;

    readingDates.forEach((date, dayIndex) => {

      const dailyTarget =
        pagesPerDay +
        (dayIndex < extraPages ? 1 : 0);

      if (dailyTarget <= 0) return;

      const dateKey = [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, "0"),
        String(date.getDate()).padStart(2, "0")
      ].join("-");

      const estimatedMinutes = Math.max(
        1,
        Math.ceil(dailyTarget * MINUTES_PER_PAGE)
      );

      data.daily.push({
        id: uid(),
        goalId: goal.id,
        monthlyId: monthlyObjective.id,
        activityId: null,
        readingType: "book",
        bookTitle: book.title,
        bookAuthor: book.author,
        date: dateKey,
        title: `Read ${book.title}`,
        target: dailyTarget,
        achieved: 0,
        unit: "pages",
        estimatedMinutes,
        generated: true,
        createdAt: new Date().toISOString()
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

  // GET ESTIMATED ACTIVITY DURATION
  const estimatedMinutes = Number(
    $("singleGoalEstimatedMinutes").value
  );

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

  if (
    !Number.isFinite(estimatedMinutes) ||
    estimatedMinutes < 5
  ) {
    throw new Error(
      "Please enter an estimated duration of at least 5 minutes."
    );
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
    estimatedMinutes,
    targetMode: "total"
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

  $("singleGoalEstimatedMinutes").required =
    !hasMultipleActivities;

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

 const isSpecialReadingPlan =
  $("goalForm").dataset.specialReadingPlan === "true";

if (!isSpecialReadingPlan && !multipleAnswer) {
  toast("Please indicate whether this goal needs multiple activities.");
  return;
}

if (
  !isSpecialReadingPlan &&
  multipleAnswer === "yes" &&
  draftActivities.length < 2
) {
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


const saveGoalButton = $("saveGoalBtn");

if (saveGoalButton) {
  saveGoalButton.classList.add("is-saving");
}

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

  targetMode: activity.measurement === "completion"
  ? "per_occurrence"
  : "total"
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
// COLLAPSE CREATE YEARLY GOAL AFTER SUCCESSFUL SAVE
const yearlyContent = $("yearlyFormContent");
const yearlyTrigger = document.querySelector(
  '[data-collapse-trigger="yearlyFormContent"]'
);

if (yearlyContent) {
  yearlyContent.hidden = true;
}

if (yearlyTrigger) {
  yearlyTrigger.setAttribute("aria-expanded", "false");
}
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

} finally {

  if (saveGoalButton) {
    saveGoalButton.classList.remove("is-saving");
  }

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

  const estimatedMinutes = Number(
    $("activityEstimatedMinutes").value
  );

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

  if (!Number.isFinite(estimatedMinutes) || estimatedMinutes < 5) {
    toast("Enter an estimated duration of at least 5 minutes.");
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
    unit,
    estimatedMinutes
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
  $("activityEstimatedMinutes").value = "30";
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

    $("activityEstimatedMinutes").value =
      activity.estimatedMinutes || 30;

    $("activityInterval").value = activity.intervalDays || 2;
    $("activityScheduledDate").value = activity.scheduledDate || "";

    document.querySelectorAll(
      'input[name="activityWeekdays"]'
    ).forEach(input => {
      input.checked = activity.weekdays.includes(Number(input.value));
    });

    $("activityWeekdaysField").hidden =
      activity.frequency !== "weekdays";

    $("activityIntervalField").hidden =
      activity.frequency !== "interval";

    $("activityDateField").hidden =
      activity.frequency !== "once";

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

${(() => {
  const status = getYearlyGoalScheduleStatus(goal);

  return `
    <span class="schedule-status ${status.className}">
      ${status.label}
    </span>
  `;
})()}

                <div class="progress-track">
                  <div
                    class="progress-fill"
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

}
// =====================================
// PART 2: MONTHLY OBJECTIVES
// =====================================
function initializeMonths() {

  const monthContent = $("monthGridContent");

  const monthTrigger = document.querySelector(
    '[data-collapse-trigger="monthGridContent"]'
  );

  // CREATE ALL 12 MONTH CARDS

  $("monthGrid").innerHTML = MONTHS.map(
    (month, index) => `
      <button
        type="button"
        class="month-card ${index === 0 ? "selected" : ""}"
        data-month="${index}">

        <strong>${month}</strong>

        <span id="monthCount${index}">
          0 objectives
        </span>

      </button>
    `
  ).join("");

  // SELECT A MONTH AND COLLAPSE THE SELECTOR

  $("monthGrid").addEventListener("click", event => {

    const card = event.target.closest("[data-month]");

    if (!card) return;

    selectedMonth = Number(card.dataset.month);

    // Update selected month styling
    document.querySelectorAll(".month-card").forEach(item => {
      item.classList.toggle(
        "selected",
        Number(item.dataset.month) === selectedMonth
      );
    });

    // Collapse month selector
    monthContent.hidden = true;

    if (monthTrigger) {
      monthTrigger.setAttribute("aria-expanded", "false");
    }

    renderMonths();

  });

  // DELETE MONTHLY OBJECTIVE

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
const status = getMonthlyScheduleStatus(item);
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

<span class="schedule-status ${status.className}">
  ${status.label}
</span>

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

function initializeDaily() {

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
        const status = getDailyScheduleStatus(task);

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

<span class="schedule-status ${status.className}">
  ${status.label}
</span>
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
 updateDailyActivityCount();
}

function scheduleDailyGoalActivities(plan) {

  if (!plan || !Array.isArray(plan.schedule)) return;

  const selectedDate = plan.date;
  const todayDate = getTodayLocalDate();

  const unscheduledActivities = Array.isArray(plan.unscheduledActivities)
    ? [...plan.unscheduledActivities]
    : [];

  const scheduledEvents = [];

  const formatTime = minutes => {
    const normalized = ((minutes % 1440) + 1440) % 1440;
    const hours = Math.floor(normalized / 60);
    const mins = normalized % 60;
    return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
  };

  const getTask = id =>
    (data.daily || []).find(item => item.id === id);

  const isCompleted = task =>
    task?.completed === true ||
    task?.status === "completed";

  const isSessionCompleted = (task, sessionId) => {
    if (!task || !sessionId) return false;

    return (task.completedSessions || []).some(session =>
      session.sessionId === sessionId &&
      session.completed === true
    );
  };

  // =====================================
  // REMAINING OBJECTIVE MINUTES
  // =====================================

  const getRemainingMinutes = task => {

    const goal = (data.goals || []).find(
      item => item.id === task.goalId
    );

    const activity = task.activityId
      ? (goal?.activities || []).find(
          item => item.id === task.activityId
        )
      : null;

    const duration = Number(
      task.estimatedMinutes ??
      activity?.estimatedMinutes ??
      activity?.durationMinutes ??
      0
    );

    if (!Number.isFinite(duration) || duration <= 0) {
      return 0;
    }

    const target = Math.max(1, Number(task.target) || 1);

    const achieved = Math.min(
      target,
      Math.max(0, Number(task.achieved) || 0)
    );

    const objectiveRemaining = Math.ceil(
      duration * ((target - achieved) / target)
    );

    const completedSessionMinutes = (
      task.completedSessions || []
    ).reduce((total, session) => {

      if (session?.completed !== true) return total;

      return total + Math.max(
        0,
        Number(session.minutes) || 0
      );

    }, 0);

    return Math.max(
      0,
      objectiveRemaining - completedSessionMinutes
    );
  };

  // =====================================
  // TASK TITLE
  // =====================================

  const getTaskTitle = task => {

    const goal = (data.goals || []).find(
      item => item.id === task.goalId
    );

    const activity = task.activityId
      ? (goal?.activities || []).find(
          item => item.id === task.activityId
        )
      : null;

    return activity?.title ||
      task.title ||
      goal?.title ||
      "Untitled activity";
  };

  // =====================================
  // PRAYER IDENTIFICATION
  // =====================================

  const isPrayerTask = task => {

    const goal = (data.goals || []).find(
      item => item.id === task.goalId
    );

    const activity = task.activityId
      ? (goal?.activities || []).find(
          item => item.id === task.activityId
        )
      : null;

    return /consistent prayer life/i.test([
      goal?.title || "",
      activity?.title || "",
      task.title || ""
    ].join(" "));
  };

  // =====================================
  // TIME SETTINGS
  // =====================================

  const wakeParts = (plan.wakeTime || "07:00")
    .split(":")
    .map(Number);

  const bedtimeParts = (plan.bedtime || "21:00")
    .split(":")
    .map(Number);

  let wakeMinutes =
    wakeParts[0] * 60 + wakeParts[1];

  const bedtimeMinutes =
    bedtimeParts[0] * 60 + bedtimeParts[1];

  if (
    !Number.isFinite(wakeMinutes) ||
    !Number.isFinite(bedtimeMinutes)
  ) {
    return;
  }

  const now = new Date();

  const currentMinutes =
    now.getHours() * 60 + now.getMinutes();

  const dayHasStarted =
    selectedDate < todayDate ||
    (
      selectedDate === todayDate &&
      currentMinutes >= wakeMinutes
    );

  // =====================================
  // MORNING PREPARATION SETTINGS
  // =====================================

  const baseScheduleForPreparation =
    Array.isArray(plan.baseSchedule)
      ? plan.baseSchedule
      : plan.schedule;

  // Check whether morning preparation already exists
  // as a scheduled fixed event.

  const existingPreparationEvent = baseScheduleForPreparation.find(item => {

    const title = String(item.title || "").toLowerCase();
    const type = String(item.type || "").toLowerCase();

    return (
      type === "preparation" ||
      type === "morning-preparation" ||
      title.includes("morning preparation")
    );
  });

  // Read the configured preparation duration.
  // If an actual preparation event already exists,
  // use its scheduled duration instead of creating a duplicate.

  let morningPreparationMinutes = Math.max(
    0,
    Number(
      plan.morningPreparationMinutes ??
      plan.preparationMinutes ??
      plan.planningSettings?.morningPreparationMinutes ??
      plan.planningSettings?.preparationMinutes ??
      0
    )
  );

  if (existingPreparationEvent) {

    const existingDuration =
      Number(existingPreparationEvent.endMinutes) -
      Number(existingPreparationEvent.startMinutes);

    if (Number.isFinite(existingDuration) && existingDuration > 0) {
      morningPreparationMinutes = existingDuration;
    }

  }

  // =====================================
  // CAPTURE COMPLETED OBJECTIVE EVENTS
  // =====================================

  const completedObjectiveEvents = [];
  const completedEventKeys = new Set();

  const possibleCompletedEvents = [
    ...(plan.completedObjectiveEvents || []),
    ...plan.schedule
  ];

  possibleCompletedEvents.forEach(event => {

    if (!event?.dailyObjectiveId) return;

    const task = getTask(event.dailyObjectiveId);

    if (!task || task.date > selectedDate) return;

    const objectiveCompleted = isCompleted(task);

    const sessionCompleted = isSessionCompleted(
      task,
      event.sessionId
    );

    if (!objectiveCompleted && !sessionCompleted) return;

    const uniqueKey = event.sessionId
      ? `session:${event.dailyObjectiveId}:${event.sessionId}`
      : `event:${event.dailyObjectiveId}:${event.startMinutes}:${event.endMinutes}`;

    if (completedEventKeys.has(uniqueKey)) return;

    completedEventKeys.add(uniqueKey);

    completedObjectiveEvents.push({
      ...event,
      taskCompleted: objectiveCompleted,
      sessionCompleted: true,
      completed: true
    });

  });

  // =====================================
  // FIXED OBJECTIVE IDENTIFICATION
  // =====================================

  const fixedObjectiveIds = new Set(
    Array.isArray(plan.fixedObjectiveIds)
      ? plan.fixedObjectiveIds
      : []
  );

  const baseFixedObjectiveIds = new Set();

  (plan.baseSchedule || []).forEach(item => {

    if (
      item.type === "daily-objective" &&
      item.dailyObjectiveId
    ) {
      baseFixedObjectiveIds.add(item.dailyObjectiveId);
    }

  });

  Array.from(fixedObjectiveIds).forEach(id => {

    if (!baseFixedObjectiveIds.has(id)) {
      fixedObjectiveIds.delete(id);
    }

  });

  baseFixedObjectiveIds.forEach(id => {
    fixedObjectiveIds.add(id);
  });

  // =====================================
  // IDENTIFY EXISTING QUEUED OBJECTIVES
  // =====================================

  const validQueue = unscheduledActivities.filter(item => {

    if (!item.dailyObjectiveId) return true;

    const task = getTask(item.dailyObjectiveId);

    return !task || !isCompleted(task);

  });

  unscheduledActivities.length = 0;
  unscheduledActivities.push(...validQueue);

  const alreadyQueuedObjectiveIds = new Set(
    unscheduledActivities
      .map(item => item.dailyObjectiveId)
      .filter(Boolean)
  );

  // =====================================
  // PRAYER: 70% MORNING / 30% EVENING
  // =====================================

  const prayerObjectives = (data.daily || []).filter(task => {

    if (
      !task?.id ||
      task.date !== selectedDate ||
      isCompleted(task) ||
      fixedObjectiveIds.has(task.id) ||
      alreadyQueuedObjectiveIds.has(task.id) ||
      !isPrayerTask(task)
    ) {
      return false;
    }

    return getRemainingMinutes(task) > 0;
  });

  prayerObjectives.forEach(task => {

    const duration = getRemainingMinutes(task);

    if (duration < 2) return;

    const morningMinutes = Math.ceil(duration * 0.70);
    const eveningMinutes = duration - morningMinutes;

    const sessions = [
      {
        id: `prayer-morning-${task.id}`,
        title: "Morning prayer",
        minutes: morningMinutes,
        start: wakeMinutes
      },
      {
        id: `prayer-evening-${task.id}`,
        title: "Evening prayer",
        minutes: eveningMinutes,
        start: bedtimeMinutes - eveningMinutes
      }
    ].filter(session => session.minutes > 0);

    task.completedSessions = Array.isArray(task.completedSessions)
      ? task.completedSessions
      : [];

    fixedObjectiveIds.add(task.id);

    sessions.forEach((session, index) => {

      const completedRecord = task.completedSessions.find(
        item =>
          item.sessionId === session.id &&
          item.completed === true
      );

      if (completedRecord) return;

      scheduledEvents.push({

        id: `scheduled-${session.id}`,

        sessionId: session.id,
        sessionNumber: index + 1,
        sessionMinutes: session.minutes,
        sessionCompleted: false,

        title: session.title,
        type: "goal-activity",

        startMinutes: session.start,
        endMinutes: session.start + session.minutes,

        startTime: formatTime(session.start),
        endTime: formatTime(session.start + session.minutes),

        flexible: false,

        goalId: task.goalId || null,
        activityId: task.activityId || null,
        dailyObjectiveId: task.id,

        originalDate: task.date,
        carriedFromDate: task.date,
        carryForwardDays: 0,

        isOverdue: false,
        isCarryForward: false,

        target: task.target,
        unit: task.unit || "",
        achieved: task.achieved || 0,

        estimatedMinutes: session.minutes,
        totalRemainingMinutes: duration,

        detail: `${session.title} · ${session.minutes} minutes`

      });

    });

  });

  // =====================================
  // IDENTIFY PENDING OBJECTIVES
  // =====================================

  const seenObjectiveIds = new Set();

  const dailyObjectives = (data.daily || []).filter(task => {

    if (!task?.id || !task.date) return false;

    if (task.date > selectedDate) return false;

    if (isCompleted(task)) return false;

    if (
      fixedObjectiveIds.has(task.id) ||
      alreadyQueuedObjectiveIds.has(task.id)
    ) {
      return false;
    }

    if (task.date < selectedDate && task.date >= todayDate) {
      return false;
    }

    if (seenObjectiveIds.has(task.id)) return false;

    seenObjectiveIds.add(task.id);

    return true;
  });

  // =====================================
  // PREPARE ACTIVITIES
  // =====================================

  const activities = [];

  dailyObjectives.forEach(task => {

    const goal = (data.goals || []).find(
      item => item.id === task.goalId
    );

    const activity = task.activityId
      ? goal?.activities?.find(
          item => item.id === task.activityId
        )
      : null;

    const title = getTaskTitle(task);

    const duration = Number(
      task.estimatedMinutes ??
      activity?.estimatedMinutes ??
      activity?.durationMinutes ??
      0
    );

    if (
      !Number.isFinite(duration) ||
      duration <= 0 ||
      (task.activityId && !activity)
    ) {

      unscheduledActivities.push({

        id: `unscheduled-${task.id}`,
        title,
        type: "daily-objective",

        goalId: task.goalId || null,
        activityId: task.activityId || null,
        dailyObjectiveId: task.id,

        originalDate: task.date,
        carriedFromDate: task.date,

        carryForwardDays: Math.max(
          0,
          Math.round(
            (
              new Date(`${selectedDate}T00:00:00`) -
              new Date(`${task.date}T00:00:00`)
            ) / 86400000
          )
        ),

        target: task.target,
        unit: task.unit || "",
        achieved: task.achieved || 0,

        estimatedMinutes: null,

        reason: !activity && task.activityId
          ? "The original goal activity could not be found."
          : "No valid estimated duration has been assigned."

      });

      return;
    }

    const remainingMinutes = getRemainingMinutes(task);

    if (remainingMinutes <= 0) return;

    const carryForwardDays = Math.max(
      0,
      Math.round(
        (
          new Date(`${selectedDate}T00:00:00`) -
          new Date(`${task.date}T00:00:00`)
        ) / 86400000
      )
    );

    activities.push({
      task,
      title,
      duration,
      remainingMinutes,
      carryForwardDays
    });

  });

  // =====================================
  // OTHER DAY: CALCULATE REQUIRED WAKE TIME
  // INCLUDING MORNING PREPARATION
  // =====================================

  let calculatedPreparationStart = wakeMinutes;
  let calculatedPreparationEnd = wakeMinutes;

  if (plan.dayType === "other" && !dayHasStarted) {

    const earliestWakeMinutes = Number(
      plan.planningSettings?.earliestWakeTimeMinutes ?? 300
    );

    const latestWakeMinutes = Number(
      plan.planningSettings?.latestWakeTimeMinutes ?? 420
    );

    const requiredActivityMinutes = activities.reduce(
      (total, item) => total + item.remainingMinutes,
      0
    );

    const requiredPrayerMinutes = prayerObjectives.reduce(
      (total, task) => total + getRemainingMinutes(task),
      0
    );

    // Fixed commitments, including any existing preparation event.

    const fixedSchedule =
      Array.isArray(plan.baseSchedule)
        ? plan.baseSchedule
        : plan.schedule;

    const fixedIntervals = fixedSchedule
      .filter(item =>
        item.type !== "sleep" &&
        item.type !== "personal"
      )
      .map(item => ({
        start: Math.max(
          earliestWakeMinutes,
          Number(item.startMinutes)
        ),
        end: Math.min(
          bedtimeMinutes,
          Number(item.endMinutes)
        )
      }))
      .filter(item =>
        Number.isFinite(item.start) &&
        Number.isFinite(item.end) &&
        item.end > item.start
      )
      .sort((a, b) => a.start - b.start);

    const mergedFixedIntervals = [];

    fixedIntervals.forEach(interval => {

      const previous =
        mergedFixedIntervals[mergedFixedIntervals.length - 1];

      if (previous && interval.start <= previous.end) {

        previous.end = Math.max(
          previous.end,
          interval.end
        );

      } else {

        mergedFixedIntervals.push({ ...interval });

      }

    });

    const fixedMinutes = mergedFixedIntervals.reduce(
      (total, item) =>
        total + item.end - item.start,
      0
    );

    // Do not count preparation twice if it already exists
    // as a fixed event in the base timetable.

    const preparationAlreadyScheduled =
      Boolean(existingPreparationEvent);

    const additionalPreparationMinutes =
      preparationAlreadyScheduled
        ? 0
        : morningPreparationMinutes;

    const requiredMinutes =
      requiredActivityMinutes +
      requiredPrayerMinutes +
      fixedMinutes +
      additionalPreparationMinutes;

    const calculatedWakeTime =
      bedtimeMinutes - requiredMinutes;

    const previousWakeMinutes = wakeMinutes;

    wakeMinutes = Math.max(
      earliestWakeMinutes,
      Math.min(
        latestWakeMinutes,
        calculatedWakeTime
      )
    );

    plan.wakeTime = formatTime(wakeMinutes);

    plan.sleepHours =
      (wakeMinutes + 1440 - bedtimeMinutes) / 60;

    // Move morning prayer to the newly calculated wake time.

    scheduledEvents.forEach(event => {

      if (
        event.sessionId ===
        `prayer-morning-${event.dailyObjectiveId}`
      ) {

        event.startMinutes = wakeMinutes;

        event.endMinutes =
          wakeMinutes + event.sessionMinutes;

        event.startTime = formatTime(event.startMinutes);
        event.endTime = formatTime(event.endMinutes);

      }

    });

    // Preparation begins after the morning prayer session.
    // This prevents prayer and preparation from overlapping.

    const morningPrayerEnd = scheduledEvents
      .filter(event =>
        String(event.sessionId || "").startsWith("prayer-morning-")
      )
      .reduce(
        (latest, event) =>
          Math.max(latest, Number(event.endMinutes) || 0),
        wakeMinutes
      );

    if (existingPreparationEvent) {

      calculatedPreparationStart = Math.max(
        morningPrayerEnd,
        Number(existingPreparationEvent.startMinutes) || morningPrayerEnd
      );

      calculatedPreparationEnd =
        Number(existingPreparationEvent.endMinutes) ||
        (
          calculatedPreparationStart +
          morningPreparationMinutes
        );

      // Move the existing preparation event when necessary.

      existingPreparationEvent.startMinutes =
        calculatedPreparationStart;

      existingPreparationEvent.endMinutes =
        calculatedPreparationEnd;

      existingPreparationEvent.startTime =
        formatTime(calculatedPreparationStart);

      existingPreparationEvent.endTime =
        formatTime(calculatedPreparationEnd);

    } else {

      calculatedPreparationStart = morningPrayerEnd;

      calculatedPreparationEnd =
        calculatedPreparationStart +
        morningPreparationMinutes;

      if (morningPreparationMinutes > 0) {

        scheduledEvents.push({

          id: "other-day-morning-preparation",

          title: "Morning preparation",

          type: "routine",

          startMinutes: calculatedPreparationStart,
          endMinutes: calculatedPreparationEnd,

          startTime: formatTime(calculatedPreparationStart),
          endTime: formatTime(calculatedPreparationEnd),

          flexible: false

        });

      }

    }

    // Update original sleep and waking boundaries.

    [...plan.schedule, ...(plan.baseSchedule || [])]
      .forEach(item => {

        if (item.type === "sleep") {

          item.endMinutes = wakeMinutes + 1440;
          item.endTime = formatTime(wakeMinutes);

        }

        if (
          item.type === "personal" &&
          Number(item.startMinutes) === previousWakeMinutes
        ) {

          item.startMinutes = wakeMinutes;
          item.startTime = formatTime(wakeMinutes);

        }

      });

    console.log("ASCEND Other Day wake calculation:", {

      requiredActivityMinutes,
      requiredPrayerMinutes,
      morningPreparationMinutes,
      additionalPreparationMinutes,
      fixedMinutes,

      previousWakeTime: formatTime(previousWakeMinutes),
      calculatedWakeTime: formatTime(wakeMinutes),

      preparationStart: formatTime(calculatedPreparationStart),
      preparationEnd: formatTime(calculatedPreparationEnd),

      minimumWakeTime: formatTime(earliestWakeMinutes),
      maximumWakeTime: formatTime(latestWakeMinutes)

    });

  }

  // =====================================
  // OTHER DAY PREPARATION FOR ALREADY STARTED DAYS
  // =====================================

  if (plan.dayType === "other" && dayHasStarted) {

    const morningPrayerEnd = scheduledEvents
      .filter(event =>
        String(event.sessionId || "").startsWith("prayer-morning-")
      )
      .reduce(
        (latest, event) =>
          Math.max(latest, Number(event.endMinutes) || 0),
        wakeMinutes
      );

    if (existingPreparationEvent) {

      calculatedPreparationStart =
        Number(existingPreparationEvent.startMinutes) ||
        morningPrayerEnd;

      calculatedPreparationEnd =
        Number(existingPreparationEvent.endMinutes) ||
        (
          calculatedPreparationStart +
          morningPreparationMinutes
        );

    } else {

      calculatedPreparationStart = morningPrayerEnd;

      calculatedPreparationEnd =
        calculatedPreparationStart +
        morningPreparationMinutes;

      if (morningPreparationMinutes > 0) {

        scheduledEvents.push({

          id: "other-day-morning-preparation",

          title: "Morning preparation",

          type: "routine",

          startMinutes: calculatedPreparationStart,
          endMinutes: calculatedPreparationEnd,

          startTime: formatTime(calculatedPreparationStart),
          endTime: formatTime(calculatedPreparationEnd),

          flexible: false

        });

      }

    }

  }

  // =====================================
  // IDENTIFY FLEXIBLE TIME WINDOWS
  // =====================================

  const eligibleOriginals = new Set(
    plan.schedule.filter(item =>
      item.type === "personal" ||
      (
        item.type === "break" &&
        plan.integrateGoalsInBreaks === true &&
        item.flexible === true
      )
    )
  );

  if (plan.dayType === "other") {

    eligibleOriginals.clear();

    const flexibleStart = Math.max(
      wakeMinutes,
      calculatedPreparationEnd
    );

    eligibleOriginals.add({

      id: "other-day-flexible-window",

      title: "Other Day activities",

      type: "personal",

      startMinutes: flexibleStart,
      endMinutes: bedtimeMinutes,

      startTime: formatTime(flexibleStart),
      endTime: formatTime(bedtimeMinutes),

      flexible: true

    });

  }

  // =====================================
  // OCCUPIED TIME
  // =====================================

  const occupiedSchedule =
    plan.dayType === "other" &&
    Array.isArray(plan.baseSchedule)
      ? plan.baseSchedule
      : plan.schedule;

  const occupiedSlots = [

    ...occupiedSchedule
      .filter(item => {

        if (plan.dayType === "other" && item.type === "personal") {
          return false;
        }

        return !eligibleOriginals.has(item);

      })
      .map(item => ({
        start: Number(item.startMinutes),
        end: Number(item.endMinutes)
      })),

    ...scheduledEvents.map(item => ({
      start: Number(item.startMinutes),
      end: Number(item.endMinutes)
    })),

    ...(dayHasStarted
      ? completedObjectiveEvents.map(item => ({
          start: Number(item.startMinutes),
          end: Number(item.endMinutes)
        }))
      : [])

  ]
    .filter(slot =>
      Number.isFinite(slot.start) &&
      Number.isFinite(slot.end) &&
      slot.end > slot.start
    )
    .sort((a, b) => a.start - b.start);

  // =====================================
  // IDENTIFY AVAILABLE SLOTS
  // =====================================

  const availableSlots = [];

  eligibleOriginals.forEach(original => {

    const originalStart = Number(original.startMinutes);
    const originalEnd = Number(original.endMinutes);

    if (
      !Number.isFinite(originalStart) ||
      !Number.isFinite(originalEnd) ||
      originalEnd <= originalStart
    ) {
      return;
    }

    let cursor = originalStart;

    const overlappingBusySlots = occupiedSlots.filter(slot =>
      slot.start < originalEnd &&
      slot.end > originalStart
    );

    overlappingBusySlots.forEach(busy => {

      const busyStart = Math.max(busy.start, originalStart);
      const busyEnd = Math.min(busy.end, originalEnd);

      if (busyStart > cursor) {

        availableSlots.push({
          original,
          start: cursor,
          end: busyStart
        });

      }

      cursor = Math.max(cursor, busyEnd);

    });

    if (cursor < originalEnd) {

      availableSlots.push({
        original,
        start: cursor,
        end: originalEnd
      });

    }

  });

  // =====================================
  // PRIORITIZE EVENING BEFORE MORNING
  // =====================================

  const getSlotPriority = slot => {

    if (slot.original.type === "break") return 2;

    if (slot.start >= 12 * 60) return 0;

    return 1;
  };

  availableSlots.sort((a, b) => {

    const difference =
      getSlotPriority(a) - getSlotPriority(b);

    if (difference !== 0) return difference;

    return a.start - b.start;
  });

  // =====================================
  // PRIORITIZE OLDEST OBJECTIVES
  // =====================================

  activities.sort((a, b) =>
    a.task.date.localeCompare(b.task.date)
  );

  // =====================================
  // ALLOCATE SESSIONS
  // =====================================

  activities.forEach(({
    task,
    title,
    duration,
    remainingMinutes,
    carryForwardDays
  }) => {

    let minutesLeft = remainingMinutes;
    let sessionNumber = 0;

    const startingCompletedMinutes = (
      task.completedSessions || []
    ).reduce((total, session) => {

      if (session?.completed !== true) return total;

      return total + Math.max(
        0,
        Number(session.minutes) || 0
      );

    }, 0);

    for (const slot of availableSlots) {

      if (minutesLeft <= 0) break;

      const availableMinutes = slot.end - slot.start;

      if (availableMinutes <= 0) continue;

      const allocatedMinutes = Math.min(
        availableMinutes,
        minutesLeft
      );

      const isMorningPersonal =
        slot.original.type === "personal" &&
        slot.start < 12 * 60;

      const start = isMorningPersonal
        ? slot.end - allocatedMinutes
        : slot.start;

      const end = start + allocatedMinutes;

      sessionNumber++;

      const sessionId =
        `session-${task.id}-${Math.round(startingCompletedMinutes)}-${sessionNumber}`;

      scheduledEvents.push({

        id: `scheduled-${sessionId}`,

        sessionId,
        sessionNumber,
        sessionMinutes: allocatedMinutes,
        sessionCompleted: false,

        title,

        type: task.readingType
          ? "reading"
          : "goal-activity",

        readingType: task.readingType || null,

        startMinutes: start,
        endMinutes: end,

        startTime: formatTime(start),
        endTime: formatTime(end),

        flexible: false,

        goalId: task.goalId || null,
        activityId: task.activityId || null,
        dailyObjectiveId: task.id,

        originalDate: task.date,
        carriedFromDate: task.date,
        carryForwardDays,

        isOverdue: task.date < selectedDate,
        isCarryForward: task.date < selectedDate,

        target: task.target,
        unit: task.unit || "",
        achieved: task.achieved || 0,

        estimatedMinutes: allocatedMinutes,
        totalRemainingMinutes: remainingMinutes,

        detail: `Session ${sessionNumber} · ${allocatedMinutes} minutes · Target: ${task.target} ${task.unit || ""}`

      });

      if (isMorningPersonal) {
        slot.end = start;
      } else {
        slot.start = end;
      }

      minutesLeft -= allocatedMinutes;

    }

    // =====================================
    // CARRY FORWARD REMAINING WORK
    // =====================================

    if (minutesLeft > 0) {

      const existingQueueItem = unscheduledActivities.find(
        item => item.dailyObjectiveId === task.id
      );

      if (existingQueueItem) {

        existingQueueItem.estimatedMinutes = minutesLeft;

        existingQueueItem.scheduledMinutes =
          remainingMinutes - minutesLeft;

      } else {

        unscheduledActivities.push({

          id: `unscheduled-${task.id}`,

          title,
          type: "daily-objective",

          goalId: task.goalId || null,
          activityId: task.activityId || null,
          dailyObjectiveId: task.id,

          originalDate: task.date,
          carriedFromDate: task.date,
          carryForwardDays,

          isOverdue: task.date < selectedDate,
          isCarryForward: task.date < selectedDate,

          readingType: task.readingType || null,

          target: task.target,
          unit: task.unit || "",
          achieved: task.achieved || 0,

          estimatedMinutes: minutesLeft,
          originalEstimatedMinutes: duration,

          scheduledMinutes: remainingMinutes - minutesLeft,

          reason: `Only part of this activity could fit. ${minutesLeft} minutes remain. This work must carry forward until completed.`

        });

      }

    }

  });

  // =====================================
  // CONVERT UNUSED MORNING TIME INTO SLEEP
  // NORMAL WORKING DAY ONLY
  // =====================================

  let absorbedMorningMinutes = 0;

  if (plan.dayType !== "other") {

    const latestWakeTime = Number(
      plan.planningSettings?.latestWakeTimeMinutes ?? 420
    );

    const preparationStart = Number(
      plan.planningSettings?.preparationStartMinutes ?? 1440
    );

    const morningPersonalSlots = availableSlots
      .filter(slot =>
        slot.original.type === "personal" &&
        slot.start < 12 * 60 &&
        slot.end > slot.start
      )
      .sort((a, b) => a.start - b.start);

    if (morningPersonalSlots.length) {

      const firstMorningSlot = morningPersonalSlots[0];

      if (firstMorningSlot.start <= wakeMinutes) {

        const remainingMorningMinutes =
          firstMorningSlot.end - firstMorningSlot.start;

        const maximumWakeTime = Math.min(
          latestWakeTime,
          preparationStart
        );

        absorbedMorningMinutes = Math.min(
          remainingMorningMinutes,
          Math.max(0, maximumWakeTime - wakeMinutes)
        );

        if (absorbedMorningMinutes > 0) {

          firstMorningSlot.start += absorbedMorningMinutes;

          const newWakeTime =
            wakeMinutes + absorbedMorningMinutes;

          plan.wakeTime = formatTime(newWakeTime);

          plan.sleepHours =
            (newWakeTime + 1440 - bedtimeMinutes) / 60;

          plan.schedule.forEach(item => {

            if (item.type !== "sleep") return;

            item.endMinutes = newWakeTime + 1440;
            item.endTime = formatTime(newWakeTime);

          });

          (plan.baseSchedule || []).forEach(item => {

            if (item.type === "sleep") {

              item.endMinutes = newWakeTime + 1440;
              item.endTime = formatTime(newWakeTime);

            }

            if (
              item.type === "personal" &&
              Number(item.startMinutes) === wakeMinutes
            ) {

              item.startMinutes = newWakeTime;
              item.startTime = formatTime(newWakeTime);

            }

          });

        }

      }

    }

  }

  // =====================================
  // RESTORE UNUSED FLEXIBLE TIME
  // =====================================

  const replacementEvents = [];

  availableSlots.forEach((slot, index) => {

    if (slot.start >= slot.end) return;

    replacementEvents.push({

      ...slot.original,

      id: `${slot.original.id}-remaining-${index}`,

      title: slot.original.type === "break"
        ? slot.original.title
        : "Unallocated personal time",

      startMinutes: slot.start,
      endMinutes: slot.end,

      startTime: formatTime(slot.start),
      endTime: formatTime(slot.end)

    });

  });

  // =====================================
  // FINAL LIVE COMPLETION VALIDATION
  // =====================================

  const validCompletedEvents = completedObjectiveEvents.filter(event => {

    const task = getTask(event.dailyObjectiveId);

    if (!task) return false;

    return (
      isCompleted(task) ||
      isSessionCompleted(task, event.sessionId)
    );

  });

  // =====================================
  // REBUILD TIMETABLE
  // =====================================

  if (
    plan.dayType === "other" &&
    Array.isArray(plan.baseSchedule)
  ) {

    plan.schedule = [

      ...plan.baseSchedule.filter(item =>
        item.type !== "personal"
      ),

      ...scheduledEvents,

      ...replacementEvents,

      ...validCompletedEvents

    ];

  } else {

    plan.schedule = [

      ...plan.schedule.filter(item =>
        !eligibleOriginals.has(item)
      ),

      ...scheduledEvents,

      ...replacementEvents,

      ...validCompletedEvents

    ];

  }

  plan.schedule.sort((a, b) =>
    Number(a.startMinutes) - Number(b.startMinutes)
  );

  plan.unscheduledActivities = unscheduledActivities;
  plan.fixedObjectiveIds = [...fixedObjectiveIds];
  plan.completedObjectiveEvents = validCompletedEvents;

  console.log("ASCEND daily scheduling results:", {

    date: selectedDate,
    dayType: plan.dayType,
    dayHasStarted,

    wakeTime: plan.wakeTime,
    bedtime: plan.bedtime,

    morningPreparationMinutes:
      plan.dayType === "other"
        ? morningPreparationMinutes
        : 0,

    morningPreparationStart:
      plan.dayType === "other"
        ? formatTime(calculatedPreparationStart)
        : null,

    morningPreparationEnd:
      plan.dayType === "other"
        ? formatTime(calculatedPreparationEnd)
        : null,

    pendingObjectives: dailyObjectives.length,

    completedObjectivesPreserved: validCompletedEvents.length,

    scheduledSessions: scheduledEvents.length,

    scheduledMinutes: scheduledEvents.reduce(
      (total, item) =>
        total + (Number(item.sessionMinutes) || 0),
      0
    ),

    absorbedMorningMinutes,

    remainingUnallocatedMinutes: unscheduledActivities.reduce(
      (total, item) =>
        total + Math.max(
          0,
          Number(item.estimatedMinutes) || 0
        ),
      0
    ),

    unallocatedTimeWindows: replacementEvents.map(item => ({
      start: item.startTime,
      end: item.endTime
    }))

  });

}



// =====================================
// RENDER GENERATED DAILY TIMELINE
// =====================================

function renderDailyTimeline() {

  const plan = window.ascendWorkdayPlan;
  const timeline = $("dailyTimeline");
  const insights = $("dailyScheduleInsights");
  const status = $("dailyScheduleStatus");

  if (!timeline || !insights || !status) return;

  const unscheduled = plan?.unscheduledActivities || [];

  // =====================================
  // EMPTY STATE
  // =====================================

  if (
    !plan ||
    (
      (!Array.isArray(plan.schedule) || !plan.schedule.length) &&
      !unscheduled.length &&
      !(data.daily || []).some(task =>
        (task.completedSessions || []).some(session =>
          session?.completed === true &&
          (!session.date || session.date === plan?.date)
        )
      )
    )
  ) {

    timeline.innerHTML = `
      <div class="empty-state">
        <p>No timetable generated yet.</p>
        <small>Plan your day to see your schedule here.</small>
      </div>
    `;

    insights.innerHTML = "";
    status.textContent = "Not planned";

    const bedtime = $("recommendedBedtime");
    const wakeTime = $("recommendedWakeTime");
    const sleepDuration = $("recommendedSleepDuration");
    const sleepMessage = $("sleepRecommendationMessage");

    if (bedtime) bedtime.textContent = "—";
    if (wakeTime) wakeTime.textContent = "—";
    if (sleepDuration) sleepDuration.textContent = "—";

    if (sleepMessage) {
      sleepMessage.textContent =
        "Plan your day to receive sleep recommendations.";
    }

    const availableTimeDisplay = $("availableTimeDisplay");
    const sleepTargetDisplay = $("sleepTargetDisplay");

    if (availableTimeDisplay) availableTimeDisplay.textContent = "—";
    if (sleepTargetDisplay) sleepTargetDisplay.textContent = "—";

    const heading = $("dailyPlanHeading");
    const description = $("dailyPlanDescription");

    if (heading) heading.textContent = "Your day is not planned yet.";

    if (description) {
      description.textContent =
        "Create a timetable to organize your commitments.";
    }

    return;
  }

  // =====================================
  // HELPERS
  // =====================================

  const formatTime = minutes => {

    if (!Number.isFinite(Number(minutes))) {
      return "Time unavailable";
    }

    const normalized = ((Number(minutes) % 1440) + 1440) % 1440;

    const hours = Math.floor(normalized / 60);
    const mins = normalized % 60;
    const period = hours >= 12 ? "PM" : "AM";

    return `${hours % 12 || 12}:${String(mins).padStart(2, "0")} ${period}`;
  };

  const formatDuration = minutes => {

    const safeMinutes = Math.max(
      0,
      Math.round(Number(minutes) || 0)
    );

    const hours = Math.floor(safeMinutes / 60);
    const mins = safeMinutes % 60;

    if (hours && mins) return `${hours}h ${mins}m`;
    if (hours) return `${hours}h`;

    return `${mins}m`;
  };

  const escapeHTML = value =>
    String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);

  const dailyTasks = data.daily || [];

  const getObjective = item => {

    if (!item.dailyObjectiveId) return null;

    return dailyTasks.find(
      task => task.id === item.dailyObjectiveId
    ) || null;
  };

  const getTaskForSession = sessionId =>
    dailyTasks.find(task =>
      (task.completedSessions || []).some(
        session => session.sessionId === sessionId
      )
    ) || null;

  const getCompletedSessionMinutes = task => {

    return (task?.completedSessions || []).reduce(
      (total, session) => {

        if (session?.completed !== true) return total;

        return total + Math.max(
          0,
          Number(session.minutes) || 0
        );
      },
      0
    );
  };

  const isCompleted = task =>
    Number(task?.achieved || 0) >=
    (Number(task?.target) || 1);

  // =====================================
  // BUILD SCHEDULE
  // =====================================

  const seenSessionIds = new Set();

  const schedule = (plan.schedule || []).filter(item => {

    if (!item.sessionId) return true;

    if (seenSessionIds.has(item.sessionId)) {
      return false;
    }

    seenSessionIds.add(item.sessionId);
    return true;

  });

  // =====================================
  // RESTORE COMPLETED SESSIONS
  // WITHOUT CREATING DUPLICATES
  // =====================================

  const scheduledSessionIds = new Set(
    schedule
      .filter(item => item.sessionId)
      .map(item => item.sessionId)
  );

  const recoveredSessions = [];

  dailyTasks.forEach(task => {

    (task.completedSessions || []).forEach(session => {

      if (
        session?.completed !== true ||
        !session.sessionId ||
        scheduledSessionIds.has(session.sessionId) ||
        (session.date && session.date !== plan.date)
      ) {
        return;
      }

      scheduledSessionIds.add(session.sessionId);

      recoveredSessions.push({
        sessionId: session.sessionId,
        dailyObjectiveId: task.id,
        sessionNumber: session.sessionNumber || "",
        sessionMinutes: Number(session.minutes) || 0,
        estimatedMinutes: Number(session.minutes) || 0,
        title: task.title || task.name || "Completed objective session",
        type: task.type || "daily-objective",
        startMinutes: null,
        endMinutes: null,
        sessionCompleted: true,
        completed: true,
        timeUnavailable: true
      });

    });

  });

  schedule.push(...recoveredSessions);

  // =====================================
  // SORT TIMETABLE
  // =====================================

  schedule.sort((a, b) => {

    const aHasTime = Number.isFinite(Number(a.startMinutes));
    const bHasTime = Number.isFinite(Number(b.startMinutes));

    if (a.type === "sleep" && b.type !== "sleep") return 1;
    if (b.type === "sleep" && a.type !== "sleep") return -1;

    if (!aHasTime && bHasTime) return 1;
    if (aHasTime && !bHasTime) return -1;

    return (Number(a.startMinutes) || 0) -
      (Number(b.startMinutes) || 0);
  });

  const activities = schedule.filter(
    item => item.type !== "sleep"
  );

  const totalScheduledMinutes = activities.reduce(
    (total, item) => {

      if (
        !Number.isFinite(Number(item.startMinutes)) ||
        !Number.isFinite(Number(item.endMinutes))
      ) {
        return total;
      }

      return total + Math.max(
        0,
        Number(item.endMinutes) - Number(item.startMinutes)
      );
    },
    0
  );

  // =====================================
  // COLLECT UNIQUE OBJECTIVES
  // =====================================

  const linkedObjectives = new Map();

  activities.forEach(item => {

    const task =
      getObjective(item) ||
      (item.sessionId ? getTaskForSession(item.sessionId) : null);

    if (task) linkedObjectives.set(task.id, task);
  });

  unscheduled.forEach(item => {

    const task = dailyTasks.find(
      daily => daily.id === item.dailyObjectiveId
    );

    if (task) linkedObjectives.set(task.id, task);
  });

  const allLinkedObjectives = [...linkedObjectives.values()];

  const completedDailyObjectives =
    allLinkedObjectives.filter(isCompleted);

  const dailyCompletionPercentage =
    allLinkedObjectives.length
      ? Math.round(
          completedDailyObjectives.length /
          allLinkedObjectives.length * 100
        )
      : 0;

  const goalObjectives = new Map();

  activities.forEach(item => {

    if (item.type !== "goal-activity") return;

    const task =
      getObjective(item) ||
      (item.sessionId ? getTaskForSession(item.sessionId) : null);

    if (task) goalObjectives.set(task.id, task);
  });

  const completedGoalObjectives =
    [...goalObjectives.values()].filter(isCompleted);

  const completionPercentage =
    goalObjectives.size
      ? Math.round(
          completedGoalObjectives.length /
          goalObjectives.size * 100
        )
      : 0;

  const isOtherDay = plan.dayType === "other";

  // =====================================
  // INSIGHTS
  // =====================================

  status.textContent = "Planned";

  insights.innerHTML = `
    <div class="daily-insight-card">
      <span>Day type</span>
      <strong>${isOtherDay ? "Other day" : "Normal working day"}</strong>
    </div>

    <div class="daily-insight-card">
      <span>Scheduled activities</span>
      <strong>${activities.length}</strong>
    </div>

    <div class="daily-insight-card">
      <span>Planned time</span>
      <strong>${formatDuration(totalScheduledMinutes)}</strong>
    </div>

    <div class="daily-insight-card">
      <span>Daily objectives completed</span>
      <strong>
        ${completedDailyObjectives.length}/${allLinkedObjectives.length}
      </strong>
    </div>
  `;

  // =====================================
  // SESSION COMPLETION HANDLER
  // =====================================

  if (!timeline.dataset.sessionHandlerInitialized) {

    timeline.addEventListener("change", async event => {

      const checkbox = event.target.closest(
        "[data-session-completion]"
      );

      if (!checkbox) return;

      const sessionId = checkbox.dataset.sessionCompletion;
      const currentPlan = window.ascendWorkdayPlan;

      // Always use the current data array.
      const currentDailyTasks = data.daily || [];

      const session = currentPlan?.schedule?.find(
        item => item.sessionId === sessionId
      );

      const task = currentDailyTasks.find(item =>
        item.id === session?.dailyObjectiveId
      ) || currentDailyTasks.find(item =>
        Array.isArray(item.completedSessions) &&
        item.completedSessions.some(record =>
          record.sessionId === sessionId
        )
      );

      if (!task) {
        toast("Could not find the linked daily objective.");
        renderDailyTimeline();
        return;
      }

      task.completedSessions = Array.isArray(task.completedSessions)
        ? task.completedSessions
        : [];

      const existingRecord = task.completedSessions.find(
        item => item.sessionId === sessionId
      );

      // -------------------------------------
      // GET UNIQUE SESSIONS FOR THIS OBJECTIVE
      // -------------------------------------

      const objectiveSessions = [
        ...new Map(
          (currentPlan?.schedule || [])
            .filter(item =>
              item.dailyObjectiveId === task.id &&
              item.sessionId
            )
            .map(item => [item.sessionId, item])
        ).values()
      ];

      const getMinutes = item => {

        const duration = Number(
          item?.sessionMinutes ??
          item?.estimatedMinutes ??
          (
            Number(item?.endMinutes) -
            Number(item?.startMinutes)
          )
        );

        return Number.isFinite(duration) && duration > 0
          ? duration
          : 0;
      };

      const sessionMinutes =
        getMinutes(session) ||
        getMinutes(existingRecord);

      // Include the selected session if it is not in the
      // current schedule, such as a recovered completed session.
      if (
        !objectiveSessions.some(item =>
          item.sessionId === sessionId
        )
      ) {
        objectiveSessions.push({
          sessionId,
          sessionMinutes
        });
      }

      const totalSessionMinutes = objectiveSessions.reduce(
        (sum, item) => sum + getMinutes(item),
        0
      );

      // -------------------------------------
      // CALCULATE THIS SESSION'S SHARE
      // -------------------------------------

      const target = Math.max(
        0,
        Number(task.target) || 0
      );

      let sessionAchievement = 0;

      if (target > 0 && totalSessionMinutes > 0) {

        sessionAchievement =
          target *
          (sessionMinutes / totalSessionMinutes);

      } else if (
        target > 0 &&
        objectiveSessions.length === 1
      ) {

        sessionAchievement = target;

      }

      try {

        // -------------------------------------
        // CHECK SESSION
        // -------------------------------------

        if (checkbox.checked) {

          if (!existingRecord) {

            task.completedSessions.push({
              sessionId,
              minutes: sessionMinutes,
              achieved: sessionAchievement,
              completed: true,
              completedAt: new Date().toISOString(),
              date: currentPlan?.date || task.date
            });

          } else {

            existingRecord.minutes =
              Number(existingRecord.minutes) || sessionMinutes;

            // Also populate achievement for older records
            // that were saved before this progress update.
            existingRecord.achieved =
              Number.isFinite(Number(existingRecord.achieved)) &&
              existingRecord.achieved !== undefined
                ? Number(existingRecord.achieved)
                : sessionAchievement;

            existingRecord.completed = true;
            existingRecord.completedAt = new Date().toISOString();
            existingRecord.date =
              existingRecord.date || currentPlan?.date || task.date;

          }

        } else {

          // -------------------------------------
          // UNCHECK SESSION
          // -------------------------------------

          task.completedSessions = task.completedSessions.filter(
            item => item.sessionId !== sessionId
          );

        }

        // -------------------------------------
        // RECALCULATE DAILY OBJECTIVE ACHIEVEMENT
        // -------------------------------------

        const achieved = task.completedSessions
          .filter(item => item.completed === true)
          .reduce(
            (sum, item) => {
              const amount = Number(item.achieved);

              return sum + (
                Number.isFinite(amount) && amount > 0
                  ? amount
                  : 0
              );
            },
            0
          );

        task.achieved = Math.min(
          target || Infinity,
          achieved
        );

        // -------------------------------------
        // SAVE AND REFRESH ALL PROGRESS VIEWS
        // -------------------------------------

        await save();

        if (typeof renderDaily === "function") renderDaily();
        if (typeof renderGoals === "function") renderGoals();
        if (typeof renderDashboard === "function") renderDashboard();
        if (typeof renderAnalytics === "function") renderAnalytics();

        if (typeof renderRecommendations === "function") {
          renderRecommendations();
        }

        renderDailyTimeline();

        toast(
          checkbox.checked
            ? "Session completed and progress saved."
            : "Session reopened and progress updated."
        );

      } catch (error) {

        console.error(
          "Unable to save session progress:",
          error
        );

        toast(
          "Unable to save session progress. Please try again."
        );

        renderDailyTimeline();

      }

    });

    timeline.dataset.sessionHandlerInitialized = "true";
  }

  // =====================================
  // BUILD TIMETABLE ROWS
  // =====================================

  const timetableRows = schedule.map(item => {

    const task =
      getObjective(item) ||
      (item.sessionId ? getTaskForSession(item.sessionId) : null);

    const hasTime =
      Number.isFinite(Number(item.startMinutes)) &&
      Number.isFinite(Number(item.endMinutes));

    const start = hasTime
      ? formatTime(item.startMinutes)
      : "Time unavailable";

    const end = hasTime
      ? formatTime(item.endMinutes)
      : "—";

    const nextDay =
      hasTime && Number(item.endMinutes) >= 1440;

    const duration = hasTime
      ? Math.max(
          0,
          Number(item.endMinutes) - Number(item.startMinutes)
        )
      : Math.max(
          0,
          Number(item.sessionMinutes || item.estimatedMinutes) || 0
        );

    const sessionRecord = task && item.sessionId
      ? (task.completedSessions || []).find(
          session => session.sessionId === item.sessionId
        )
      : null;

    const sessionCompleted =
      sessionRecord?.completed === true;

    const objectiveCompleted = task && isCompleted(task);

    const isGoalActivity =
      item.type === "goal-activity" && Boolean(task);

    const isCarriedForward =
      task && task.date < plan.date;

    const target = task
      ? `${formatNumber(task.target)} ${escapeHTML(task.unit || "")}`
      : item.type === "sleep"
        ? `${plan.sleepHours || 8} hours`
        : "—";

    const detail = item.detail
      ? escapeHTML(item.detail)
      : "";

    let activityType = "Daily routine";

    if (item.type === "goal-activity") {
      activityType = "Personal goal";
    } else if (item.type === "reading") {
      activityType = "Reading";
    } else if (item.type === "daily-objective") {
      activityType = "Daily objective";
    } else if (item.type === "sleep") {
      activityType = "Rest";
    } else if (item.type === "wake") {
      activityType = "Start of day";
    } else if (item.type === "preparation") {
      activityType = "Morning preparation";
    } else if (item.type === "work") {
      activityType = "Work commitment";
    } else if (item.type === "break") {
      activityType = "Break";
    } else if (item.type === "travel") {
      activityType = "Travel";
    } else if (item.type === "personal") {
      activityType = "Personal time";
    } else if (item.type === "other-activity") {
      activityType = "Additional activity";
    }

    let checkboxHTML = "—";

    if (task && item.sessionId) {

      checkboxHTML = `
        <label class="timeline-completion-control">
          <input
            type="checkbox"
            data-session-completion="${escapeHTML(item.sessionId)}"
            ${sessionCompleted ? "checked" : ""}
            aria-label="Mark session ${item.sessionNumber || ""} completed"
          >
          <span class="timeline-checkmark"></span>
        </label>
      `;

    } else if (objectiveCompleted) {

      checkboxHTML = `
        <span class="timeline-no-checkbox">Objective completed</span>
      `;
    }

    return `
      <tr class="
        daily-timetable-row
        ${sessionCompleted ? "is-completed" : ""}
        ${isGoalActivity ? "is-goal-activity" : ""}
      ">

        <td class="daily-table-time">
          <strong>${start}</strong>
          <span>
            ${end}${nextDay ? " (+1 day)" : ""}
          </span>
        </td>

        <td class="daily-table-activity">
          <strong>
            ${escapeHTML(item.title || "Scheduled activity")}
          </strong>

          <small>${activityType}</small>

          ${item.sessionId ? `
            <small>
              Session ${item.sessionNumber || ""} ·
              ${formatDuration(item.sessionMinutes || duration)}
            </small>
          ` : ""}

          ${item.timeUnavailable ? `
            <small class="carry-forward-badge">
              Completed session · Original timetable time unavailable
            </small>
          ` : ""}

          ${isCarriedForward ? `
            <small class="carry-forward-badge">
              Carried Forward · Originally due ${escapeHTML(task.date)}
            </small>
          ` : ""}

          ${detail ? `
            <small class="daily-table-detail">${detail}</small>
          ` : ""}
        </td>

        <td class="daily-table-target">
          ${target}
        </td>

        <td class="daily-table-duration">
          ${formatDuration(duration)}
        </td>

        <td class="daily-table-checkbox">
          ${checkboxHTML}
        </td>

      </tr>
    `;
  });

  // =====================================
  // RENDER TIMETABLE
  // =====================================

  timeline.innerHTML = `
    <div class="daily-table-wrapper">

      <table class="daily-timetable-table">

        <thead>
          <tr>
            <th>Time</th>
            <th>Activity</th>
            <th>Target</th>
            <th>Duration</th>
            <th class="daily-table-status-heading">Done</th>
          </tr>
        </thead>

        <tbody>
          ${timetableRows.join("")}
        </tbody>

      </table>

    </div>

    <div class="daily-table-progress">

      <div class="daily-table-progress-heading">
        <div>
          <strong>Daily planner progress</strong>
          <small>Completion of unique linked daily objectives</small>
        </div>

        <strong class="daily-table-progress-value">
          ${completedDailyObjectives.length}/${allLinkedObjectives.length}
          (${dailyCompletionPercentage}%)
        </strong>
      </div>

      <div class="daily-table-progress-track">
        <div
          class="daily-table-progress-fill"
          style="width:${dailyCompletionPercentage}%"
        ></div>
      </div>

    </div>

    <div class="daily-table-progress">

      <div class="daily-table-progress-heading">
        <div>
          <strong>Personal goal progress</strong>
          <small>Completion of unique scheduled goal objectives</small>
        </div>

        <strong class="daily-table-progress-value">
          ${completedGoalObjectives.length}/${goalObjectives.size}
          (${completionPercentage}%)
        </strong>
      </div>

      <div class="daily-table-progress-track">
        <div
          class="daily-table-progress-fill"
          style="width:${completionPercentage}%"
        ></div>
      </div>

    </div>
  `;

  // =====================================
  // UNSCHEDULED COMMITMENTS
  // =====================================

  if (unscheduled.length) {

    const unscheduledHTML = `
      <section class="unscheduled-commitments">

        <div class="unscheduled-heading">
          <div>
            <h3>Unscheduled commitments</h3>
            <p>
              These objectives could not be fitted into
              the available timetable. They remain part of your goals.
            </p>
          </div>

          <span class="unscheduled-count">
            ${unscheduled.length}
          </span>
        </div>

        <div class="unscheduled-list">

          ${unscheduled.map(item => {

            const task = dailyTasks.find(
              daily => daily.id === item.dailyObjectiveId
            );

            if (!task) return "";

            const completed = isCompleted(task);

            const target = `${formatNumber(task.target)} ${
              escapeHTML(task.unit || "")
            }`;

            const completedMinutes =
              getCompletedSessionMinutes(task);

            return `
              <div class="unscheduled-item ${completed ? "is-completed" : ""}">

                <div class="unscheduled-item-main">

                  <div class="unscheduled-item-details">
                    <strong>${escapeHTML(item.title)}</strong>

                    <small>Target: ${target}</small>

                    <small>
                      Session time completed: ${formatDuration(completedMinutes)}
                    </small>

                    ${item.originalDate ? `
                      <small>
                        Original date: ${escapeHTML(item.originalDate)}
                      </small>
                    ` : ""}

                    <small class="unscheduled-reason">
                      ${escapeHTML(item.reason || "No time allocated.")}
                    </small>
                  </div>

                </div>

                <span class="unscheduled-status">
                  ${completed ? "Objective completed" : "Pending"}
                </span>

              </div>
            `;

          }).join("")}

        </div>

      </section>
    `;

    timeline.insertAdjacentHTML("beforeend", unscheduledHTML);
  }

  // =====================================
  // SLEEP AND WAKE-UP RECOMMENDATIONS
  // =====================================

  const bedtime = $("recommendedBedtime");
  const wakeTime = $("recommendedWakeTime");
  const sleepDuration = $("recommendedSleepDuration");
  const sleepMessage = $("sleepRecommendationMessage");

  if (bedtime) bedtime.textContent = plan.bedtime || "—";
  if (wakeTime) wakeTime.textContent = plan.wakeTime || "—";

  if (sleepDuration) {
    sleepDuration.textContent =
      plan.sleepHours != null
        ? `${plan.sleepHours} hours`
        : "Not calculated";
  }

  if (sleepMessage) {
    sleepMessage.textContent = plan.sleepHours != null
      ? `ASCEND has calculated ${plan.sleepHours} hours of sleep.`
      : "Sleep recommendations are not calculated for this day type.";
  }

  const availableTimeDisplay = $("availableTimeDisplay");
  const sleepTargetDisplay = $("sleepTargetDisplay");

  if (availableTimeDisplay) {
    availableTimeDisplay.textContent = "Calculated";
  }

  if (sleepTargetDisplay) {
    sleepTargetDisplay.textContent =
      plan.sleepHours != null
        ? `${plan.sleepHours} hours`
        : "—";
  }

  // =====================================
  // DAILY PLAN DESCRIPTION
  // =====================================

  const heading = $("dailyPlanHeading");
  const description = $("dailyPlanDescription");

  if (heading) {
    heading.textContent = "Your day is planned.";
  }

  if (description) {
    description.textContent = isOtherDay
      ? "Your personal day is organized around your daily objectives and additional activities. Mark each session complete as you progress."
      : "Follow your timetable and mark each personal goal session complete as you finish it.";
  }

  if (window.lucide) {
    lucide.createIcons();
  }
}

function refreshSavedDailyPlan(plan, date) {

  if (!plan || !Array.isArray(plan.baseSchedule)) {
    return false;
  }

  const selectedDate = date || plan.date;

  if (!selectedDate) {
    return false;
  }

  const now = new Date();

  const todayDate = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0")
  ].join("-");

  const currentMinutes =
    now.getHours() * 60 + now.getMinutes();

  const getMinutesFromTime = time => {

    const parts = String(time || "07:00")
      .split(":")
      .map(Number);

    return (parts[0] || 0) * 60 + (parts[1] || 0);

  };

  const dayHasStarted =
    selectedDate < todayDate ||
    (
      selectedDate === todayDate &&
      currentMinutes >= getMinutesFromTime(plan.wakeTime)
    );

  const formatTime = minutes => {

    const normalized = ((minutes % 1440) + 1440) % 1440;

    const hours = Math.floor(normalized / 60);
    const mins = normalized % 60;

    return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;

  };

  // =====================================
  // LIVE OBJECTIVE LOOKUP
  // =====================================

  const getDailyObjective = id => {

    return (data.daily || []).find(
      item => item.id === id
    ) || null;

  };

  const isObjectiveCompleted = task => {

    return !!task && (
      task.completed === true ||
      task.status === "completed"
    );

  };

  const isSessionCompleted = (task, sessionId) => {

    if (!task || !sessionId) {
      return false;
    }

    return (task.completedSessions || []).some(session =>
      session.sessionId === sessionId &&
      session.completed === true
    );

  };

  // =====================================
  // COMPLETED SESSION MINUTES
  // =====================================

  const getCompletedSessionMinutes = item => {

    if (!Array.isArray(item.completedSessions)) {
      return 0;
    }

    return item.completedSessions.reduce((total, session) => {

      if (session?.completed !== true) {
        return total;
      }

      const minutes = Number(session.minutes || 0);

      return total + (
        Number.isFinite(minutes) && minutes > 0
          ? minutes
          : 0
      );

    }, 0);

  };

  // =====================================
  // IDENTIFY PRAYER OBJECTIVES
  // =====================================

  const isPrayerObjective = item => {

    const goal = (data.goals || []).find(
      goal => goal.id === item.goalId
    );

    const activity = item.activityId
      ? (goal?.activities || []).find(
          activity => activity.id === item.activityId
        )
      : null;

    const title = [
      goal?.title || "",
      activity?.title || "",
      item.title || ""
    ].join(" ");

    return /consistent prayer life/i.test(title);

  };

  // =====================================
  // GET OBJECTIVE REMAINING MINUTES
  // =====================================

  const getRemainingObjectiveMinutes = item => {

    const goal = (data.goals || []).find(
      goal => goal.id === item.goalId
    );

    const activity = item.activityId
      ? (goal?.activities || []).find(
          activity => activity.id === item.activityId
        )
      : null;

    const duration = Number(
      item.estimatedMinutes ??
      activity?.estimatedMinutes ??
      activity?.durationMinutes ??
      0
    );

    if (
      !Number.isFinite(duration) ||
      duration <= 0 ||
      isPrayerObjective(item)
    ) {
      return 0;
    }

    const target = Math.max(
      1,
      Number(item.target) || 1
    );

    const achieved = Math.min(
      target,
      Math.max(0, Number(item.achieved) || 0)
    );

    const remainingRatio = (target - achieved) / target;

    const remainingBeforeSessions = Math.ceil(
      duration * remainingRatio
    );

    return Math.max(
      0,
      remainingBeforeSessions -
      getCompletedSessionMinutes(item)
    );

  };

  // =====================================
  // GET REMAINING PRAYER MINUTES
  // =====================================

  const getRemainingPrayerMinutes = item => {

    const goal = (data.goals || []).find(
      goal => goal.id === item.goalId
    );

    const activity = item.activityId
      ? (goal?.activities || []).find(
          activity => activity.id === item.activityId
        )
      : null;

    const duration = Number(
      item.estimatedMinutes ??
      activity?.estimatedMinutes ??
      activity?.durationMinutes ??
      0
    );

    if (!Number.isFinite(duration) || duration <= 0) {
      return 0;
    }

    const target = Math.max(
      1,
      Number(item.target) || 1
    );

    const achieved = Math.min(
      target,
      Math.max(0, Number(item.achieved) || 0)
    );

    const remainingRatio = (target - achieved) / target;

    const remainingBeforeSessions = Math.ceil(
      duration * remainingRatio
    );

    return Math.max(
      0,
      remainingBeforeSessions -
      getCompletedSessionMinutes(item)
    );

  };

  // =====================================
  // CAPTURE EXISTING SCHEDULE EVENTS
  // =====================================

  const existingEvents = [
    ...(plan.completedObjectiveEvents || []),
    ...(plan.schedule || [])
  ];

  const existingEventsBySession = new Map();

  existingEvents.forEach(event => {

    if (!event?.sessionId) return;

    const previous = existingEventsBySession.get(
      event.sessionId
    );

    if (
      !previous ||
      (
        !Number.isFinite(Number(previous.startMinutes)) &&
        Number.isFinite(Number(event.startMinutes))
      )
    ) {

      existingEventsBySession.set(
        event.sessionId,
        event
      );

    }

  });

  // =====================================
  // RECOVER COMPLETED SESSION EVENTS
  // =====================================

  const completedObjectiveEvents = [];

  const capturedEventKeys = new Set();

  (data.daily || []).forEach(task => {

    if (!task?.id || task.date > selectedDate) {
      return;
    }

    const completedSessions = Array.isArray(task.completedSessions)
      ? task.completedSessions
      : [];

    completedSessions.forEach((record, index) => {

      if (
        record?.completed !== true ||
        !record.sessionId ||
        record.date !== selectedDate
      ) {
        return;
      }

      const uniqueKey = `session:${record.sessionId}`;

      if (capturedEventKeys.has(uniqueKey)) {
        return;
      }

      capturedEventKeys.add(uniqueKey);

      const existingEvent =
        existingEventsBySession.get(record.sessionId);

      const goal = (data.goals || []).find(
        item => item.id === task.goalId
      );

      const activity = task.activityId
        ? (goal?.activities || []).find(
            item => item.id === task.activityId
          )
        : null;

      const title =
        existingEvent?.title ||
        activity?.title ||
        task.activityTitle ||
        task.title ||
        goal?.title ||
        "Completed activity";

      const minutes = Math.max(
        0,
        Number(record.minutes) || 0
      );

      const hasOriginalTime =
        existingEvent &&
        Number.isFinite(Number(existingEvent.startMinutes)) &&
        Number.isFinite(Number(existingEvent.endMinutes)) &&
        Number(existingEvent.endMinutes) >
          Number(existingEvent.startMinutes);

      completedObjectiveEvents.push({

        ...(existingEvent || {}),

        id: existingEvent?.id ||
          `completed-session-${record.sessionId}`,

        sessionId: record.sessionId,

        sessionNumber:
          existingEvent?.sessionNumber || index + 1,

        sessionMinutes: minutes,

        sessionCompleted: true,
        completed: true,

        title,

        type: existingEvent?.type ||
          (task.readingType ? "reading" : "goal-activity"),

        readingType:
          existingEvent?.readingType ||
          task.readingType ||
          null,

        dailyObjectiveId: task.id,

        goalId: task.goalId || null,
        activityId: task.activityId || null,

        originalDate: task.date,
        carriedFromDate: task.date,

        target: task.target,
        unit: task.unit || "",
        achieved: task.achieved || 0,

        estimatedMinutes: minutes,

        detail: existingEvent?.detail ||
          `Completed session · ${minutes} minutes`,

        startMinutes: hasOriginalTime
          ? Number(existingEvent.startMinutes)
          : undefined,

        endMinutes: hasOriginalTime
          ? Number(existingEvent.endMinutes)
          : undefined,

        startTime: hasOriginalTime
          ? existingEvent.startTime
          : undefined,

        endTime: hasOriginalTime
          ? existingEvent.endTime
          : undefined,

        completionDate: record.date,
        completedAt: record.completedAt

      });

    });

  });

  // =====================================
  // PRESERVE OBJECTIVE-LEVEL COMPLETIONS
  // =====================================

  existingEvents.forEach(event => {

    if (!event?.dailyObjectiveId) {
      return;
    }

    const task = getDailyObjective(
      event.dailyObjectiveId
    );

    if (!task || task.date > selectedDate) {
      return;
    }

    if (!isObjectiveCompleted(task)) {
      return;
    }

    const uniqueKey = event.sessionId
      ? `session:${event.sessionId}`
      : `event:${task.id}:${event.startMinutes}:${event.endMinutes}`;

    if (capturedEventKeys.has(uniqueKey)) {
      return;
    }

    capturedEventKeys.add(uniqueKey);

    completedObjectiveEvents.push({

      ...event,

      sessionCompleted: isSessionCompleted(
        task,
        event.sessionId
      ),

      completed: true

    });

  });

  // =====================================
  // REBUILD FROM ORIGINAL TIMETABLE
  // =====================================

  const refreshedPlan = {

    ...plan,

    date: selectedDate,

    schedule: plan.baseSchedule.map(item => ({ ...item })),

    unscheduledActivities: [],

    completedObjectiveEvents

  };

  // =====================================
  // PLANNING SETTINGS
  // =====================================

  if (refreshedPlan.planningSettings) {

    const settings = refreshedPlan.planningSettings;

    const bedtime = Number(
      settings.bedtimeMinutes ?? 1260
    );

    const latestWakeTime = 7 * 60;

    const minimumSleepMinutes = Math.max(
      480,
      Number(settings.minimumSleepMinutes) || 480
    );

    // Never allow a wake time earlier than 05:00.
    const earliestAllowedBySleep = Math.max(
      5 * 60,
      bedtime - (1440 - minimumSleepMinutes)
    );

    const isWorkday =
      refreshedPlan.dayType === "workday";

    // =====================================
    // FIXED OBJECTIVE IDENTIFICATION
    // =====================================

    const fixedObjectiveIds = new Set(
      Array.isArray(refreshedPlan.fixedObjectiveIds)
        ? refreshedPlan.fixedObjectiveIds
        : []
    );

    const baseFixedObjectiveIds = new Set();

    refreshedPlan.baseSchedule.forEach(item => {

      if (
        item.type === "daily-objective" &&
        item.dailyObjectiveId
      ) {
        baseFixedObjectiveIds.add(item.dailyObjectiveId);
      }

    });

    Array.from(fixedObjectiveIds).forEach(id => {

      if (!baseFixedObjectiveIds.has(id)) {
        fixedObjectiveIds.delete(id);
      }

    });

    baseFixedObjectiveIds.forEach(id => {
      fixedObjectiveIds.add(id);
    });

    refreshedPlan.fixedObjectiveIds = [
      ...fixedObjectiveIds
    ];

    // =====================================
    // IDENTIFY ELIGIBLE OBJECTIVES
    // =====================================

    const eligibleObjectives = (data.daily || []).filter(item => {

      if (!item || !item.id || !item.date) {
        return false;
      }

      if (item.date > selectedDate) {
        return false;
      }

      if (isObjectiveCompleted(item)) {
        return false;
      }

      const eligible =
        item.goalId ||
        item.activityId ||
        item.readingType === "bible" ||
        item.readingType === "book";

      if (!eligible) {
        return false;
      }

      const target = Math.max(
        1,
        Number(item.target) || 1
      );

      const achieved = Math.max(
        0,
        Number(item.achieved) || 0
      );

      return achieved < target;

    });

    // =====================================
    // CALCULATE REQUIRED FLEXIBLE TIME
    // =====================================

    const flexibleObjectives = eligibleObjectives.filter(item =>
      !fixedObjectiveIds.has(item.id) &&
      !isPrayerObjective(item)
    );

    const requiredGoalMinutes = flexibleObjectives.reduce(
      (total, item) =>
        total + getRemainingObjectiveMinutes(item),
      0
    );

    // Prayer is scheduled separately by the scheduler.
    // Nevertheless, its remaining duration must be reserved
    // when calculating how much additional morning time is needed.

    const prayerObjectives = eligibleObjectives.filter(item =>
      isPrayerObjective(item)
    );

    const requiredPrayerMinutes = prayerObjectives.reduce(
      (total, item) =>
        total + getRemainingPrayerMinutes(item),
      0
    );

    // =====================================
    // IDENTIFY ELIGIBLE TIME WINDOWS
    // =====================================

    const integrateBreaks =
      settings.integrateGoalsInBreaks === true ||
      refreshedPlan.integrateGoalsInBreaks === true;

    const getEligibleWindows = schedule => {

      return schedule.filter(item => {

        if (item.type === "personal") {
          return true;
        }

        return (
          item.type === "break" &&
          item.flexible === true &&
          integrateBreaks
        );

      });

    };

    // =====================================
    // CALCULATE ACTUAL FREE TIME
    // =====================================

    const calculateAvailableMinutes = schedule => {

      const eligibleWindows = getEligibleWindows(schedule);

      const occupiedSlots = schedule
        .filter(item => !eligibleWindows.includes(item))
        .map(item => ({
          start: Number(item.startMinutes),
          end: Number(item.endMinutes)
        }))
        .filter(slot =>
          Number.isFinite(slot.start) &&
          Number.isFinite(slot.end) &&
          slot.end > slot.start
        );

      let totalAvailable = 0;

      eligibleWindows.forEach(window => {

        const start = Number(window.startMinutes);
        const end = Number(window.endMinutes);

        if (
          !Number.isFinite(start) ||
          !Number.isFinite(end) ||
          end <= start
        ) {
          return;
        }

        const overlapping = occupiedSlots
          .filter(slot =>
            slot.start < end &&
            slot.end > start
          )
          .sort((a, b) => a.start - b.start);

        let cursor = start;

        overlapping.forEach(slot => {

          const busyStart = Math.max(start, slot.start);
          const busyEnd = Math.min(end, slot.end);

          if (busyStart > cursor) {
            totalAvailable += busyStart - cursor;
          }

          cursor = Math.max(cursor, busyEnd);

        });

        if (cursor < end) {
          totalAvailable += end - cursor;
        }

      });

      return totalAvailable;

    };

    // =====================================
    // UPDATE SLEEP BLOCK
    // =====================================

    const updateSleepBlock = wakeTime => {

      refreshedPlan.schedule.forEach(item => {

        if (item.type === "sleep") {

          item.endMinutes = wakeTime + 1440;
          item.endTime = formatTime(wakeTime);

        }

      });

    };

    // =====================================
    // CALCULATE REQUIRED ADDITIONAL TIME
    // =====================================

    const requiredTotalMinutes =
      requiredGoalMinutes + requiredPrayerMinutes;

    // =====================================
    // WORKDAY WAKE-TIME CALCULATION
    // =====================================

    if (isWorkday) {

      const preparationStart = Number(
        settings.preparationStartMinutes
      );

      const normalWakeTime = Number.isFinite(preparationStart)
        ? Math.min(latestWakeTime, preparationStart)
        : latestWakeTime;

      const morningPersonalWindow =
        refreshedPlan.schedule.find(item =>

          item.type === "personal" &&
          Number.isFinite(Number(item.startMinutes)) &&
          Number.isFinite(Number(item.endMinutes)) &&
          Number(item.endMinutes) === preparationStart &&
          Number(item.startMinutes) <= latestWakeTime

        );

      if (morningPersonalWindow) {

        morningPersonalWindow.startMinutes = normalWakeTime;
        morningPersonalWindow.startTime = formatTime(normalWakeTime);

      }

      const availableTime = calculateAvailableMinutes(
        refreshedPlan.schedule
      );

      const additionalMorningTime = morningPersonalWindow
        ? Math.max(
            0,
            requiredTotalMinutes - availableTime
          )
        : 0;

      const wakeTime = Math.max(
        earliestAllowedBySleep,
        normalWakeTime - additionalMorningTime
      );

      refreshedPlan.wakeTime = formatTime(wakeTime);

      refreshedPlan.sleepHours =
        (wakeTime + 1440 - bedtime) / 60;

      if (morningPersonalWindow) {

        morningPersonalWindow.startMinutes = wakeTime;
        morningPersonalWindow.startTime = formatTime(wakeTime);

      }

      updateSleepBlock(wakeTime);

    }

    // =====================================
    // OTHER DAY WAKE-TIME CALCULATION
    // =====================================

    else {

      const fixedActivities = refreshedPlan.baseSchedule.filter(item => {

        const isFixed =
          item.type === "other-activity" ||
          (
            item.type === "daily-objective" &&
            item.dailyObjectiveId
          ) ||
          item.flexible === false;

        const start = Number(item.startMinutes);
        const end = Number(item.endMinutes);

        return (
          isFixed &&
          Number.isFinite(start) &&
          Number.isFinite(end) &&
          end > start &&
          start < bedtime
        );

      });

      const firstFixedStart = fixedActivities.length

        ? Math.min(
            ...fixedActivities.map(item =>
              Number(item.startMinutes)
            )
          )

        : latestWakeTime;

      const normalWakeTime = Math.min(
        latestWakeTime,
        firstFixedStart
      );

      const morningPersonalWindow =
        refreshedPlan.schedule.find(item =>

          item.type === "personal" &&
          Number(item.endMinutes) === firstFixedStart &&
          Number(item.startMinutes) <= latestWakeTime

        );

      if (morningPersonalWindow) {

        morningPersonalWindow.startMinutes = normalWakeTime;
        morningPersonalWindow.startTime = formatTime(normalWakeTime);

      }

      const availableTime = calculateAvailableMinutes(
        refreshedPlan.schedule
      );

      const additionalMorningTime = morningPersonalWindow
        ? Math.max(
            0,
            requiredTotalMinutes - availableTime
          )
        : 0;

      const wakeTime = Math.max(
        earliestAllowedBySleep,
        normalWakeTime - additionalMorningTime
      );

      refreshedPlan.wakeTime = formatTime(wakeTime);

      refreshedPlan.sleepHours =
        (wakeTime + 1440 - bedtime) / 60;

      if (morningPersonalWindow) {

        morningPersonalWindow.startMinutes = wakeTime;
        morningPersonalWindow.startTime = formatTime(wakeTime);

      }

      updateSleepBlock(wakeTime);

    }

  }

  // =====================================
  // RESTORE COMPLETED ENTRIES
  // =====================================

  const restoreCompletedEntries = () => {

    completedObjectiveEvents.forEach(scheduledItem => {

      const task = getDailyObjective(
        scheduledItem.dailyObjectiveId
      );

      if (!task || task.date > selectedDate) {
        return;
      }

      const objectiveCompleted =
        isObjectiveCompleted(task);

      const sessionCompleted =
        isSessionCompleted(task, scheduledItem.sessionId);

      if (!objectiveCompleted && !sessionCompleted) {
        return;
      }

      const alreadyExists = refreshedPlan.schedule.some(item => {

        if (
          scheduledItem.sessionId &&
          item.sessionId === scheduledItem.sessionId
        ) {
          return true;
        }

        return (
          !scheduledItem.sessionId &&
          item.dailyObjectiveId === scheduledItem.dailyObjectiveId &&
          Number(item.startMinutes) === Number(scheduledItem.startMinutes) &&
          Number(item.endMinutes) === Number(scheduledItem.endMinutes)
        );

      });

      if (!alreadyExists) {

        refreshedPlan.schedule.push({

          ...scheduledItem,

          sessionCompleted:
            sessionCompleted ||
            scheduledItem.sessionCompleted === true,

          completed: true

        });

      }

    });

  };

  // Restore completed sessions before scheduling.
  restoreCompletedEntries();

  // =====================================
  // REBUILD GOAL SESSIONS
  // =====================================

  scheduleDailyGoalActivities(refreshedPlan);

  // =====================================
  // RESTORE COMPLETED ENTRIES AGAIN
  // =====================================

  restoreCompletedEntries();

  // =====================================
  // FINAL LIVE COMPLETION VALIDATION
  // =====================================

  refreshedPlan.completedObjectiveEvents =
    completedObjectiveEvents.filter(event => {

      const task = getDailyObjective(
        event.dailyObjectiveId
      );

      if (!task) return false;

      return (
        isObjectiveCompleted(task) ||
        isSessionCompleted(task, event.sessionId)
      );

    });

  // =====================================
  // FINAL TIMETABLE SORT
  // =====================================

  refreshedPlan.schedule.sort((a, b) => {

    const aHasTime =
      Number.isFinite(Number(a.startMinutes));

    const bHasTime =
      Number.isFinite(Number(b.startMinutes));

    if (!aHasTime && !bHasTime) return 0;
    if (!aHasTime) return 1;
    if (!bHasTime) return -1;

    return Number(a.startMinutes) - Number(b.startMinutes);

  });

  // =====================================
  // SAVE REFRESHED PLAN
  // =====================================

  data.dailyPlans = data.dailyPlans || {};

  data.dailyPlans[selectedDate] = refreshedPlan;

  window.ascendWorkdayPlan = refreshedPlan;

  save();

  return true;

}


function updateDailySelectedDate(date) {

  if (!date) return;

  selectedDate = date;

  data.dailyPlans = data.dailyPlans || {};

  // RESTORE THE PLAN FOR THE SELECTED DATE
  let savedPlan = data.dailyPlans[date] || null;

  // REFRESH THE SAVED PLAN
  if (savedPlan) {

    refreshSavedDailyPlan(savedPlan, date);

    // Retrieve the refreshed version.
    savedPlan = data.dailyPlans[date] || savedPlan;

  }

  window.ascendWorkdayPlan = savedPlan;

  // UPDATE PLAN BUTTON TEXT
  const hasSavedPlan = Boolean(savedPlan);

  const planButtonText = $("planDayBtnText");

  if (planButtonText) {
    planButtonText.textContent = hasSavedPlan
      ? "Replan My Day"
      : "Plan My Day";
  }

  // SYNCHRONIZE PLAN DATE
  const planDate = $("dailyPlanDate");

  if (planDate) {
    planDate.value = date;
  }

  // REFRESH DAILY OBJECTIVES
  renderDaily();

  const navigation = $("dailyPlannerNavigation");

  if (window.ascendWorkdayPlan) {

    if (navigation) navigation.hidden = false;

    renderDailyTimeline();

    setDailyView("timeline");

  } else {

    if (navigation) navigation.hidden = true;

    renderDailyTimeline();

  }

}

function updateDailyActivityCount() {
  const countDisplay = $("scheduledActivityCount");
  if (!countDisplay) return;

  const count = (data.daily || []).filter(item =>
    item.date === selectedDate
  ).length;

  countDisplay.textContent = String(count);
}

// =====================================
// PART 3: INTERACTIVE CALENDAR
// =====================================
function initializeCalendar() {

  // SYNCHRONIZE PLAN MY DAY DATE

  const planDate = $("dailyPlanDate");

  if (planDate) {

    planDate.addEventListener("change", () => {

      updateDailySelectedDate(planDate.value);

    });

  }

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

  renderDaily();

  renderDashboard();

  renderAnalytics();

  renderRecommendations();

  if (window.lucide) {
    lucide.createIcons();
  }

}

function initializeDailyDateWatcher() {

  // Prevent multiple date watchers.
  if (window.ascendDailyDateWatcher) {
    clearInterval(window.ascendDailyDateWatcher);
  }

  let lastKnownDate = getTodayLocalDate();

  window.ascendDailyDateWatcher = setInterval(() => {

    const currentDate = getTodayLocalDate();

    // Do nothing if the date has not changed.
    if (currentDate === lastKnownDate) {
      return;
    }

    // Record the new date.
    lastKnownDate = currentDate;

    // Automatically select and refresh the new day.
    updateDailySelectedDate(currentDate);

  }, 30000);

}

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

  initializeDailyNavigation();

  initializeDailyPlanning();

  // GET TODAY'S DATE
  const today = getTodayLocalDate();

  // RESTORE TODAY'S SAVED PLAN
  data.dailyPlans = data.dailyPlans || {};

  const todayPlan = data.dailyPlans[today];

  if (todayPlan) {
    refreshSavedDailyPlan(todayPlan, today);
  }

  // SELECT TODAY
  updateDailySelectedDate(today);

  // RENDER APP
  renderAll();

  // START AUTOMATIC MIDNIGHT DETECTION
  initializeDailyDateWatcher();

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
  // Only Bible and personal development books
  // have special planning extensions.
  // ---------------------------------------------

  const goalTemplates = {

  "Spirituality": [
    {
      title: "Read the entire Bible",
      biblePlan: true
    },
    {
      title: "Develop a consistent prayer life"
    }
  ],

  "Health & Fitness": [
    { title: "Build muscle" },
    { title: "Improve overall fitness" }
  ],

  "Personal Development": [
    {
      title: "Read personal development books",
      bookPlan: true,
      bookPurpose: "personal"
    },
    {
      title: "Build self-discipline"
    }
  ],

  "Education & Learning": [
    { title: "Complete a degree or professional qualification" },
    { title: "Prepare for professional examinations" }
  ],

  "Career & Profession": [
    { title: "Get a new job" },
    { title: "Secure a promotion" }
  ],

  "Finance & Wealth": [
    { title: "Build personal savings" },
    { title: "Pay off my debts" }
  ],

  "Family": [
    { title: "Support my family financially" },
    { title: "Build or improve a family home" }
  ],

  "Relationships & Social Life": [
    { title: "Build meaningful friendships" },
    { title: "Improve my relationships" }
  ],

  "Business & Entrepreneurship": [
    { title: "Start a business" },
    { title: "Grow an existing business" }
  ],

  "Lifestyle & Recreation": [
    { title: "Buy a car" },
    { title: "Buy land" }
  ],

  "Other": [
    { title: "Start a community project" },
    { title: "Volunteer regularly" }
  ]

};
// =============================================
// SPECIAL READING PLAN FORM CONTROLS
// =============================================

function setSpecialReadingMode(isSpecial) {

  const multipleQuestion = $("multipleActivitiesQuestion");
  const singleTargetFields = $("singleGoalTargetFields");
  const activityBuilder = $("activityBuilderSection");

  const multipleSelect = $("goalHasMultipleActivities");
  const singleDuration = $("singleGoalEstimatedMinutes");
  const activityDuration = $("activityEstimatedMinutes");

  if (multipleQuestion) {
    multipleQuestion.hidden = isSpecial;
  }

  if (singleTargetFields) {
    singleTargetFields.hidden = isSpecial;
  }

  if (activityBuilder) {
    activityBuilder.hidden = true;
  }

  // Hidden required fields must not block submission.
  if (multipleSelect) {
    multipleSelect.required = !isSpecial;
    if (isSpecial) multipleSelect.value = "";
  }

  if (singleDuration) {
    singleDuration.required = !isSpecial;
  }

  if (activityDuration) {
    activityDuration.required = !isSpecial;
  }

  $("goalForm").dataset.specialReadingPlan =
    isSpecial ? "true" : "false";
}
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
    setSpecialReadingMode(false);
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
  setSpecialReadingMode(false);
  customTitle.focus();
  return;
}

    const template = goalTemplates[category.value]?.[
      Number(selectedValue)
    ];

    if (!template) return;

    goalTitle.value = template.title;

    const isSpecialReadingPlan =
  template.biblePlan === true ||
  template.bookPlan === true;

setSpecialReadingMode(isSpecialReadingPlan);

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

// =====================================
// DAILY PLANNER VIEW NAVIGATION
// =====================================
// =====================================
// DAILY PLANNER VIEW NAVIGATION
// =====================================
function setDailyView(selectedView) {

  const views = {
    timeline: $("dailyTimelineView"),
    activities: $("dailyActivitiesView"),
    availability: $("dailyAvailabilityView")
  };

  const buttons = document.querySelectorAll("[data-daily-view]");

  // Update navigation buttons
  buttons.forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.dailyView === selectedView
    );
  });

  // Show only the selected view
  Object.entries(views).forEach(([key, panel]) => {

    if (!panel) return;

    const show = key === selectedView;

    panel.hidden = !show;
    panel.style.display = show ? "block" : "none";

    panel.classList.toggle("active", show);

  });

}


function initializeDailyNavigation() {

  const buttons = document.querySelectorAll("[data-daily-view]");

  buttons.forEach(button => {

    button.addEventListener("click", () => {

      const selectedView = button.dataset.dailyView;

      setDailyView(selectedView);

      // Keep all daily views synchronized to the same date
      const planDate = $("dailyPlanDate");

      if (planDate && planDate.value !== selectedDate) {
        planDate.value = selectedDate;
      }

      const dailyDate = $("dailyDate");

      if (dailyDate && dailyDate.value !== selectedDate) {
        dailyDate.value = selectedDate;
      }

    });

  });

}

function initializeDailyPlanning() {

  const planButton = $("planDayBtn");
  const dayTypePanel = $("dailyPlanningSetup");
  const workdayPanel = $("normalWorkdaySetup");
  const otherDayPanel = $("otherDaySetup");
  const generateSection = $("generateTimetableSection");
  const dayTypeSelect = $("dailyDayType");
  const dayTypeMessage = $("dailyDayTypeMessage");
  const generateButton = $("generateWorkdayPlanBtn");
  const activityList = $("otherDayActivitiesList");
  const addActivityButton = $("addOtherDayActivityBtn");

  if (
    !planButton ||
    !dayTypePanel ||
    !dayTypeSelect ||
    !workdayPanel ||
    !generateButton
  ) {
    console.error("Daily planning setup elements are missing.");
    return;
  }

  if (planButton.dataset.initialized === "true") return;
  planButton.dataset.initialized = "true";

  dayTypePanel.hidden = true;
  workdayPanel.hidden = true;

  if (otherDayPanel) otherDayPanel.hidden = true;
  if (generateSection) generateSection.hidden = true;

  // =====================================
  // TIME HELPERS
  // =====================================

  const getMinutes = id => {

    const value = $(id)?.value;

    if (!value || !value.includes(":")) return null;

    const [hours, minutes] = value.split(":").map(Number);

    if (
      !Number.isFinite(hours) ||
      !Number.isFinite(minutes) ||
      hours < 0 || hours > 23 ||
      minutes < 0 || minutes > 59
    ) {
      return null;
    }

    return hours * 60 + minutes;
  };

  const formatTime = minutes => {

    const normalized = ((minutes % 1440) + 1440) % 1440;

    const hours = Math.floor(normalized / 60);
    const mins = normalized % 60;

    return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
  };

  // =====================================
  // OBJECTIVE HELPERS
  // =====================================

  const isUnfinished = item =>
    Number(item.achieved || 0) < Number(item.target || 1);

  const getObjectiveTitle = item => {

    const goal = (data.goals || []).find(
      goal => goal.id === item.goalId
    );

    const activity = item.activityId
      ? (goal?.activities || []).find(
          activity => activity.id === item.activityId
        )
      : null;

    return activity?.title ||
      item.title ||
      goal?.title ||
      "Untitled objective";
  };

  const isPrayerObjective = item => {

    const goal = (data.goals || []).find(
      goal => goal.id === item.goalId
    );

    const activity = item.activityId
      ? (goal?.activities || []).find(
          activity => activity.id === item.activityId
        )
      : null;

    return /consistent prayer life/i.test([
      goal?.title || "",
      activity?.title || "",
      item.title || ""
    ].join(" "));
  };

  const getRemainingMinutes = item => {

    const goal = (data.goals || []).find(
      goal => goal.id === item.goalId
    );

    const activity = item.activityId
      ? (goal?.activities || []).find(
          activity => activity.id === item.activityId
        )
      : null;

    const duration = Number(
      item.estimatedMinutes ??
      activity?.estimatedMinutes ??
      activity?.durationMinutes ??
      0
    );

    if (!Number.isFinite(duration) || duration <= 0) return 0;

    const target = Math.max(
      1,
      Number(item.target) || 1
    );

    const achieved = Math.min(
      target,
      Math.max(0, Number(item.achieved) || 0)
    );

    const objectiveRemaining = Math.ceil(
      duration * ((target - achieved) / target)
    );

    const completedSessionMinutes = (
      item.completedSessions || []
    ).reduce((total, session) => {

      if (session?.completed !== true) return total;

      return total + Math.max(
        0,
        Number(session.minutes) || 0
      );

    }, 0);

    return Math.max(
      0,
      objectiveRemaining - completedSessionMinutes
    );
  };

  const getEligibleObjectives = selectedDate => {

    const todayDate = getTodayLocalDate();

    return (data.daily || []).filter(item => {

      if (!item?.id || !item.date) return false;

      if (item.date > selectedDate) return false;

      if (
        item.date !== selectedDate &&
        item.date >= todayDate
      ) return false;

      if (!isUnfinished(item)) return false;

      return getRemainingMinutes(item) > 0;
    });
  };

  const getOrdinaryObjectives = objectives =>
    objectives.filter(item => !isPrayerObjective(item));

  const getPrayerWorkload = objectives => {

    const prayerObjectives = objectives.filter(
      isPrayerObjective
    );

    const totalMinutes = prayerObjectives.reduce(
      (total, item) =>
        total + getRemainingMinutes(item),
      0
    );

    const morningMinutes = prayerObjectives.reduce(
      (total, item) =>
        total + Math.ceil(getRemainingMinutes(item) * 0.70),
      0
    );

    const eveningMinutes =
      totalMinutes - morningMinutes;

    return {
      totalMinutes,
      morningMinutes,
      eveningMinutes
    };
  };
// =====================================
// OTHER DAY PREPARATION INPUT
// =====================================

const getOtherDayPreparationMinutes = () => {

  const input = document.getElementById("otherMorningPreparationMinutes");

  if (!input) {
    console.error("Other Day morning preparation input was not found.");
    return 0;
  }

  const value = Number(input.value);

  return Number.isFinite(value) && value >= 0 ? value : NaN;
};
  // =====================================
  // OTHER DAY: ACTIVITY BUILDER
  // =====================================

  let otherActivityCounter = 0;

  function addOtherDayActivity() {

    if (!activityList) return;

    otherActivityCounter++;

    const row = document.createElement("div");

    row.className = "other-day-activity-row";
    row.dataset.activityRow = String(otherActivityCounter);

    row.innerHTML = `
      <div class="other-day-activity-header">
        <strong>Activity ${otherActivityCounter}</strong>

        <button
          type="button"
          class="other-day-remove-btn"
          data-remove-other-activity
          aria-label="Remove activity"
        >
          Remove
        </button>
      </div>

      <div class="other-day-activity-fields">

        <div class="form-group">
          <label>Activity name</label>
          <input
            type="text"
            data-other-activity-title
            placeholder="e.g. Exercise, Reading, Shopping"
            required
          >
        </div>

        <div class="other-day-time-fields">

          <div class="form-group">
            <label>Start time</label>
            <input
              type="time"
              data-other-activity-start
              required
            >
          </div>

          <div class="form-group">
            <label>End time</label>
            <input
              type="time"
              data-other-activity-end
              required
            >
          </div>

        </div>

        <div class="form-group">
          <label>Additional details (optional)</label>
          <textarea
            data-other-activity-details
            rows="2"
            placeholder="Add notes or what you want to accomplish..."
          ></textarea>
        </div>

      </div>
    `;

    activityList.appendChild(row);
  }

  if (addActivityButton && activityList) {

    addActivityButton.addEventListener("click", () => {
      addOtherDayActivity();
    });

    activityList.addEventListener("click", event => {

      const removeButton = event.target.closest(
        "[data-remove-other-activity]"
      );

      if (!removeButton) return;

      removeButton.closest("[data-activity-row]")?.remove();

      activityList.querySelectorAll("[data-activity-row]")
        .forEach((item, index) => {

          const heading = item.querySelector(
            ".other-day-activity-header strong"
          );

          if (heading) {
            heading.textContent = `Activity ${index + 1}`;
          }

        });
    });
  }

  // =====================================
  // STEP 1: OPEN DAY-TYPE SELECTION
  // =====================================

  planButton.addEventListener("click", () => {

    setDailyView("none");

    const navigation = $("dailyPlannerNavigation");

    if (navigation) navigation.hidden = true;

    dayTypePanel.hidden = false;
    workdayPanel.hidden = true;

    if (otherDayPanel) otherDayPanel.hidden = true;
    if (generateSection) generateSection.hidden = true;

    dayTypeSelect.value = "";

    if (dayTypeMessage) {
      dayTypeMessage.textContent =
        "Choose the type of day you want to plan.";
    }

    dayTypePanel.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  });

  // =====================================
  // STEP 2: SELECT DAY TYPE
  // =====================================

  dayTypeSelect.addEventListener("change", () => {

    const selectedType = dayTypeSelect.value;

    workdayPanel.hidden = true;

    if (otherDayPanel) otherDayPanel.hidden = true;
    if (generateSection) generateSection.hidden = true;

    if (selectedType === "workday") {

      workdayPanel.hidden = false;

      if (generateSection) generateSection.hidden = false;

      if (dayTypeMessage) {
        dayTypeMessage.textContent =
          "Enter your working hours, preparation time, commute and breaks.";
      }

      workdayPanel.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });

    } else if (selectedType === "other") {

      if (!otherDayPanel || !activityList || !addActivityButton) {
        alert("The Other Day activity builder is missing from the page.");
        return;
      }

      otherDayPanel.hidden = false;

      if (generateSection) generateSection.hidden = false;

      if (!activityList.children.length) {
        addOtherDayActivity();
      }

      if (dayTypeMessage) {
        dayTypeMessage.textContent =
          "Add your fixed activities. ASCEND will schedule your other commitments around them.";
      }

      otherDayPanel.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });

    } else if (dayTypeMessage) {

      dayTypeMessage.textContent =
        "Choose the type of day you want to plan.";

    }
  });

  // =====================================
  // STEP 3: GENERATE TIMETABLE
  // =====================================

  generateButton.addEventListener("click", async () => {

    if (generateButton.dataset.generating === "true") return;

    const originalButtonContent = generateButton.innerHTML;

    generateButton.dataset.generating = "true";
    generateButton.disabled = true;
    generateButton.setAttribute("aria-busy", "true");

    generateButton.innerHTML = `
      <span class="timetable-spinner"></span>
      Generating Timetable...
    `;

    try {

      await new Promise(resolve => {
        requestAnimationFrame(() => {
          requestAnimationFrame(resolve);
        });
      });

      const selectedType = dayTypeSelect.value;

      const selectedDate =
        $("dailyPlanDate")?.value || getTodayLocalDate();

      if (!selectedDate) {
        alert("Please select a valid planning date.");
        return;
      }

      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(selectedDate) ||
        Number.isNaN(new Date(`${selectedDate}T00:00:00`).getTime())
      ) {
        alert("Please select a valid planning date.");
        return;
      }

      // =====================================
      // SHARED SLEEP SETTINGS
      // =====================================

      const bedtime = 21 * 60;

      const latestWakeTime = 7 * 60;

      const minimumSleepMinutes = 8 * 60;

      const earliestWakeAllowedBySleep =
        bedtime - (1440 - minimumSleepMinutes);

      const calculateWakeTime = ({
        normalWakeTime,
        requiredMinutes,
        availableMinutes,
        morningPrayerMinutes = 0
      }) => {

        const workloadDeficit = Math.max(
          0,
          requiredMinutes - availableMinutes
        );

        const prayerDeficit = Math.max(
          0,
          morningPrayerMinutes -
          Math.max(0, normalWakeTime - earliestWakeAllowedBySleep)
        );

        const additionalMorningTime = Math.max(
          workloadDeficit,
          prayerDeficit
        );

        return Math.max(
          earliestWakeAllowedBySleep,
          normalWakeTime - additionalMorningTime
        );
      };

      // =====================================
      // OTHER DAY PLAN
      // =====================================

      if (selectedType === "other") {

        if (!activityList) {
          alert("The activity builder is missing.");
          return;
        }

        // -------------------------------------
        // READ MORNING PREPARATION
        // -------------------------------------

        const preparation = getOtherDayPreparationMinutes();

        if (
          !Number.isFinite(preparation) ||
          preparation < 0
        ) {
          alert("Please enter a valid morning preparation duration.");
          return;
        }

        const rows = Array.from(
          activityList.querySelectorAll("[data-activity-row]")
        );

        const manualActivities = [];

        for (let index = 0; index < rows.length; index++) {

          const row = rows[index];

          const title = row.querySelector(
            "[data-other-activity-title]"
          )?.value.trim();

          const startValue = row.querySelector(
            "[data-other-activity-start]"
          )?.value;

          const endValue = row.querySelector(
            "[data-other-activity-end]"
          )?.value;

          const details = row.querySelector(
            "[data-other-activity-details]"
          )?.value.trim() || "";

          if (!title || !startValue || !endValue) {
            alert(
              `Please complete the name, start time and end time for Activity ${index + 1}.`
            );
            return;
          }

          const [startHours, startMins] =
            startValue.split(":").map(Number);

          const [endHours, endMins] =
            endValue.split(":").map(Number);

          const startMinutes = startHours * 60 + startMins;
          const endMinutes = endHours * 60 + endMins;

          if (
            !Number.isFinite(startMinutes) ||
            !Number.isFinite(endMinutes) ||
            startMinutes >= endMinutes
          ) {
            alert(
              `Activity ${index + 1}: End time must be later than start time.`
            );
            return;
          }

          if (
            startMinutes < earliestWakeAllowedBySleep ||
            endMinutes > bedtime
          ) {
            alert(
              `Activity ${index + 1} must fall between ${formatTime(earliestWakeAllowedBySleep)} and 9:00 PM so ASCEND can protect your minimum sleep requirement.`
            );
            return;
          }

          manualActivities.push({

            id: crypto.randomUUID(),

            title,
            detail: details,

            startTime: startValue,
            endTime: endValue,

            startMinutes,
            endMinutes,

            type: "other-activity",

            flexible: false,
            source: "manual"

          });
        }

        // -------------------------------------
        // GET ELIGIBLE DAILY OBJECTIVES
        // -------------------------------------

        const existingDailyObjectives =
          getEligibleObjectives(selectedDate);

        const timedDailyActivities = [];

        existingDailyObjectives.forEach(item => {

          const hasStartTime =
            typeof item.startTime === "string" &&
            item.startTime.trim() !== "";

          const hasEndTime =
            typeof item.endTime === "string" &&
            item.endTime.trim() !== "";

          if (!hasStartTime || !hasEndTime) return;

          const [startHours, startMins] =
            item.startTime.split(":").map(Number);

          const [endHours, endMins] =
            item.endTime.split(":").map(Number);

          const startMinutes = startHours * 60 + startMins;
          const endMinutes = endHours * 60 + endMins;

          const validTime =
            Number.isFinite(startMinutes) &&
            Number.isFinite(endMinutes) &&
            startMinutes < endMinutes;

          if (!validTime) return;

          if (
            startMinutes < earliestWakeAllowedBySleep ||
            endMinutes > bedtime
          ) return;

          timedDailyActivities.push({

            id: `daily-${item.id}`,

            dailyObjectiveId: item.id,

            goalId: item.goalId || null,
            activityId: item.activityId || null,
            monthlyId: item.monthlyId || null,

            title: getObjectiveTitle(item),

            target: item.target,
            achieved: item.achieved || 0,
            unit: item.unit || "",

            startTime: item.startTime,
            endTime: item.endTime,

            startMinutes,
            endMinutes,

            type: "daily-objective",

            source: "ascend",

            originalRecord: item

          });

        });

        // -------------------------------------
        // COMBINE FIXED COMMITMENTS
        // -------------------------------------

        const fixedActivities = [
          ...manualActivities,
          ...timedDailyActivities
        ];

        fixedActivities.sort(
          (a, b) => a.startMinutes - b.startMinutes
        );

        for (let index = 1; index < fixedActivities.length; index++) {

          const previous = fixedActivities[index - 1];
          const current = fixedActivities[index];

          if (current.startMinutes < previous.endMinutes) {

            alert(
              `"${previous.title}" overlaps with "${current.title}". Please adjust the times before generating your timetable.`
            );

            return;
          }
        }

        if (
          !fixedActivities.length &&
          !existingDailyObjectives.length
        ) {
          alert(
            "Add at least one activity or create a Daily Objective for this date."
          );
          return;
        }

        // -------------------------------------
        // CALCULATE REMAINING WORKLOAD
        // -------------------------------------

        const fixedObjectiveIds = new Set(
          timedDailyActivities.map(
            item => item.dailyObjectiveId
          )
        );

        const flexibleObjectives = existingDailyObjectives.filter(
          item => !fixedObjectiveIds.has(item.id)
        );

        const ordinaryObjectives =
          getOrdinaryObjectives(flexibleObjectives);

        const prayerWorkload =
          getPrayerWorkload(flexibleObjectives);

        const ordinaryMinutes = ordinaryObjectives.reduce(
          (total, item) =>
            total + getRemainingMinutes(item),
          0
        );

        const requiredGoalMinutes =
          ordinaryMinutes + prayerWorkload.totalMinutes;

        // -------------------------------------
        // CALCULATE AVAILABLE TIME
        // -------------------------------------

        const earliestFixedStart = fixedActivities.length
          ? Math.min(
              ...fixedActivities.map(item => item.startMinutes)
            )
          : latestWakeTime;

        // Reserve morning prayer AND preparation
        // before the first fixed commitment.

        const morningReservedMinutes =
          prayerWorkload.morningMinutes + preparation;

        const normalWakeTime = Math.min(
          latestWakeTime,
          earliestFixedStart - morningReservedMinutes
        );

        const occupiedMinutesAtNormalWake =
          fixedActivities.reduce((total, item) => {

            const overlapStart = Math.max(
              normalWakeTime,
              item.startMinutes
            );

            const overlapEnd = Math.min(
              bedtime,
              item.endMinutes
            );

            return total + Math.max(
              0,
              overlapEnd - overlapStart
            );

          }, 0);

        // Preparation is not available for objectives.

        const availableAtNormalWake = Math.max(
          0,
          bedtime -
          normalWakeTime -
          occupiedMinutesAtNormalWake -
          preparation
        );

        const wakeTime = calculateWakeTime({

          normalWakeTime,

          requiredMinutes: requiredGoalMinutes,

          availableMinutes: availableAtNormalWake,

          morningPrayerMinutes: prayerWorkload.morningMinutes

        });

        const preparationStart =
          wakeTime + prayerWorkload.morningMinutes;

        const preparationEnd =
          preparationStart + preparation;

        if (
          wakeTime < earliestWakeAllowedBySleep ||
          preparationEnd > earliestFixedStart
        ) {

          console.error("ASCEND Other Day wake calculation:", {

            requiredGoalMinutes,

            ordinaryMinutes,

            prayerWorkload,

            preparation,

            earliestFixedStart,

            normalWakeTime,

            wakeTime,

            preparationStart,

            preparationEnd,

            availableAtNormalWake

          });

          alert(
            "Your fixed activities, morning prayer and preparation cannot fit while protecting the minimum eight hours of sleep. Please adjust your commitments."
          );

          return;
        }

        const sleepHours =
          (wakeTime + 1440 - bedtime) / 60;

        // -------------------------------------
        // BUILD OTHER DAY TIMETABLE
        // -------------------------------------

        const schedule = [];

        const addEvent = (
          title,
          start,
          end,
          type,
          flexible = false
        ) => {

          if (end <= start) return;

          schedule.push({

            id: crypto.randomUUID(),

            title,

            startTime: formatTime(start),
            endTime: formatTime(end),

            startMinutes: start,
            endMinutes: end,

            type,
            flexible

          });
        };

        addEvent(
          "Sleep",
          bedtime,
          wakeTime + 1440,
          "sleep"
        );

        // Flexible time starts after preparation.
        // The scheduler can use this window for objectives.

        addEvent(
          "Personal time and goals",
          preparationEnd,
          bedtime,
          "personal",
          true
        );

        // Explicitly reserve preparation.

        if (preparation > 0) {

          addEvent(
            "Morning preparation",
            preparationStart,
            preparationEnd,
            "routine"
          );

        }

        fixedActivities.forEach(item => {
          schedule.push({ ...item });
        });

        window.ascendWorkdayPlan = {

          date: selectedDate,

          dayType: "other",

          planningSettings: {

            bedtimeMinutes: bedtime,

            latestWakeTimeMinutes: latestWakeTime,

            minimumSleepMinutes,

            preparationStartMinutes: preparationStart,

            preparationEndMinutes: preparationEnd,

            preparationMinutes: preparation,

            commuteHomeEndMinutes: earliestFixedStart,

            integrateGoalsInBreaks: false

          },

          sleepHours,

          wakeTime: formatTime(wakeTime),

          bedtime: formatTime(bedtime),

          preparationMinutes: preparation,

          integrateGoalsInBreaks: false,

          schedule: schedule.sort(
            (a, b) => a.startMinutes - b.startMinutes
          ),

          unscheduledActivities: [],

          fixedObjectiveIds: [
            ...fixedObjectiveIds
          ]

        };

        window.ascendWorkdayPlan.baseSchedule =
          window.ascendWorkdayPlan.schedule.map(
            item => ({ ...item })
          );

        scheduleDailyGoalActivities(
          window.ascendWorkdayPlan
        );

        // -------------------------------------
        // VERIFY OBJECTIVE REPRESENTATION
        // -------------------------------------

        const plan = window.ascendWorkdayPlan;

        const representedIds = new Set([

          ...plan.schedule
            .map(item => item.dailyObjectiveId)
            .filter(Boolean),

          ...plan.unscheduledActivities
            .map(item => item.dailyObjectiveId)
            .filter(Boolean)

        ]);

        existingDailyObjectives.forEach(item => {

          if (representedIds.has(item.id)) return;

          plan.unscheduledActivities.push({

            id: `unscheduled-${item.id}`,

            title: getObjectiveTitle(item),

            type: "daily-objective",

            goalId: item.goalId || null,
            activityId: item.activityId || null,

            dailyObjectiveId: item.id,

            target: item.target,
            unit: item.unit || "",
            achieved: item.achieved || 0,

            estimatedMinutes: getRemainingMinutes(item),

            originalDate: item.date,

            reason: item.date < selectedDate
              ? "Carried forward from an earlier date because no suitable time was available."
              : "This objective could not be allocated to the timetable."

          });

        });

      }

      // =====================================
      // NORMAL WORKING DAY PLAN
      // =====================================

      else if (selectedType === "workday") {

        const preparation = Number(
          $("morningPreparationMinutes")?.value
        );

        const travelTo = Number(
          $("travelToWorkMinutes")?.value
        );

        const travelFrom = Number(
          $("travelFromWorkMinutes")?.value
        );

        const workStart = getMinutes("workStartTime");
        const workEnd = getMinutes("workEndTime");

        const morningBreakStart = getMinutes("morningBreakStart");
        const morningBreakEnd = getMinutes("morningBreakEnd");

        const lunchStart = getMinutes("lunchBreakStart");
        const lunchEnd = getMinutes("lunchBreakEnd");

        const integrateBreaks =
          $("integrateGoalsInBreaks")?.value === "yes";

        if (
          !Number.isFinite(preparation) ||
          !Number.isFinite(travelTo) ||
          !Number.isFinite(travelFrom) ||
          preparation < 0 ||
          travelTo < 0 ||
          travelFrom < 0
        ) {
          alert("Please enter valid preparation and travel durations.");
          return;
        }

        if (
          workStart === null ||
          workEnd === null ||
          morningBreakStart === null ||
          morningBreakEnd === null ||
          lunchStart === null ||
          lunchEnd === null
        ) {
          alert("Please complete all work and break times.");
          return;
        }

        if (workStart >= workEnd) {
          alert("Work ending time must be later than starting time.");
          return;
        }

        if (
          morningBreakStart >= morningBreakEnd ||
          morningBreakStart < workStart ||
          morningBreakEnd > workEnd
        ) {
          alert("Your morning break must fall within working hours.");
          return;
        }

        if (
          lunchStart >= lunchEnd ||
          lunchStart < workStart ||
          lunchEnd > workEnd
        ) {
          alert("Your lunch break must fall within working hours.");
          return;
        }

        if (
          morningBreakStart < lunchEnd &&
          lunchStart < morningBreakEnd
        ) {
          alert("Your morning and lunch breaks cannot overlap.");
          return;
        }

        // -------------------------------------
        // WORKDAY TIME SETTINGS
        // -------------------------------------

        const travelToStart = workStart - travelTo;

        const preparationStart =
          travelToStart - preparation;

        const commuteHomeEnd =
          workEnd + travelFrom;

        if (
          preparationStart < earliestWakeAllowedBySleep
        ) {
          alert(
            "Your work start time, travel and preparation require you to begin before your minimum sleep allowance. Please adjust these commitments or your bedtime."
          );
          return;
        }

        if (commuteHomeEnd > bedtime) {
          alert(
            "Your return journey ends after the 9:00 PM bedtime. Please adjust your working hours or travel time to protect at least 8 hours of sleep."
          );
          return;
        }

        // -------------------------------------
        // GET ELIGIBLE DAILY OBJECTIVES
        // -------------------------------------

        const todayObjectives =
          getEligibleObjectives(selectedDate);

        const ordinaryObjectives =
          getOrdinaryObjectives(todayObjectives);

        const prayerWorkload =
          getPrayerWorkload(todayObjectives);

        // -------------------------------------
        // CALCULATE REMAINING WORKLOAD
        // -------------------------------------

        const ordinaryMinutes =
          ordinaryObjectives.reduce(
            (total, item) =>
              total + getRemainingMinutes(item),
            0
          );

        const requiredGoalMinutes =
          ordinaryMinutes + prayerWorkload.totalMinutes;

        // -------------------------------------
        // CALCULATE AVAILABLE TIME
        // -------------------------------------

        const normalWakeTime = Math.min(
          latestWakeTime,
          preparationStart - prayerWorkload.morningMinutes
        );

        const morningAvailable = Math.max(
          0,
          preparationStart - normalWakeTime
        );

        const eveningAvailable = Math.max(
          0,
          bedtime - commuteHomeEnd
        );

        const flexibleBreakMinutes = integrateBreaks
          ? (morningBreakEnd - morningBreakStart) +
            (lunchEnd - lunchStart)
          : 0;

        const availableAtNormalWake =
          morningAvailable +
          eveningAvailable +
          flexibleBreakMinutes;

        const wakeTime = calculateWakeTime({

          normalWakeTime,

          requiredMinutes: requiredGoalMinutes,

          availableMinutes: availableAtNormalWake,

          morningPrayerMinutes: prayerWorkload.morningMinutes

        });

        if (
          wakeTime < earliestWakeAllowedBySleep ||
          wakeTime + prayerWorkload.morningMinutes > preparationStart
        ) {

          console.error("ASCEND wake-up calculation:", {

            requiredGoalMinutes,

            ordinaryMinutes,

            prayerWorkload,

            morningAvailable,

            eveningAvailable,

            flexibleBreakMinutes,

            normalWakeTime,

            wakeTime

          });

          alert(
            "Your current workload and morning preparation cannot fit while protecting the minimum eight hours of sleep. Please adjust your commitments."
          );

          return;
        }

        const sleepHours =
          (wakeTime + 1440 - bedtime) / 60;

        // -------------------------------------
        // BUILD FIXED TIMETABLE
        // -------------------------------------

        const schedule = [];

        const addEvent = (
          title,
          start,
          end,
          type,
          flexible = false
        ) => {

          if (end <= start) return;

          schedule.push({

            id: crypto.randomUUID(),

            title,

            startTime: formatTime(start),
            endTime: formatTime(end),

            startMinutes: start,
            endMinutes: end,

            type,
            flexible

          });
        };

        addEvent(
          "Sleep",
          bedtime,
          wakeTime + 1440,
          "sleep"
        );

        addEvent(
          "Morning personal time and goals",
          wakeTime,
          preparationStart,
          "personal",
          true
        );

        addEvent(
          "Morning preparation",
          preparationStart,
          travelToStart,
          "routine"
        );

        addEvent(
          "Travel to work",
          travelToStart,
          workStart,
          "travel"
        );

        addEvent(
          "Work",
          workStart,
          morningBreakStart,
          "work"
        );

        addEvent(
          "Morning break",
          morningBreakStart,
          morningBreakEnd,
          "break",
          integrateBreaks
        );

        addEvent(
          "Work",
          morningBreakEnd,
          lunchStart,
          "work"
        );

        addEvent(
          "Lunch break",
          lunchStart,
          lunchEnd,
          "break",
          integrateBreaks
        );

        addEvent(
          "Work",
          lunchEnd,
          workEnd,
          "work"
        );

        addEvent(
          "Travel back home",
          workEnd,
          commuteHomeEnd,
          "travel"
        );

        addEvent(
          "Personal time and goals",
          commuteHomeEnd,
          bedtime,
          "personal",
          true
        );

        window.ascendWorkdayPlan = {

          date: selectedDate,

          dayType: "workday",

          planningSettings: {

            bedtimeMinutes: bedtime,

            latestWakeTimeMinutes: latestWakeTime,

            minimumSleepMinutes,

            preparationStartMinutes: preparationStart,

            commuteHomeEndMinutes: commuteHomeEnd,

            integrateGoalsInBreaks: integrateBreaks

          },

          sleepHours,

          wakeTime: formatTime(wakeTime),

          bedtime: formatTime(bedtime),

          preparationMinutes: preparation,

          travelToWorkMinutes: travelTo,

          travelFromWorkMinutes: travelFrom,

          workStart: formatTime(workStart),

          workEnd: formatTime(workEnd),

          integrateGoalsInBreaks: integrateBreaks,

          schedule: schedule.sort(
            (a, b) => a.startMinutes - b.startMinutes
          ),

          unscheduledActivities: []

        };

        window.ascendWorkdayPlan.baseSchedule =
          window.ascendWorkdayPlan.schedule.map(
            item => ({ ...item })
          );

        scheduleDailyGoalActivities(
          window.ascendWorkdayPlan
        );

        // -------------------------------------
        // VERIFY OBJECTIVE REPRESENTATION
        // -------------------------------------

        const plan = window.ascendWorkdayPlan;

        const representedIds = new Set([

          ...plan.schedule
            .map(item => item.dailyObjectiveId)
            .filter(Boolean),

          ...plan.unscheduledActivities
            .map(item => item.dailyObjectiveId)
            .filter(Boolean)

        ]);

        todayObjectives.forEach(item => {

          if (representedIds.has(item.id)) return;

          plan.unscheduledActivities.push({

            id: `unscheduled-${item.id}`,

            title: getObjectiveTitle(item),

            type: "daily-objective",

            goalId: item.goalId || null,
            activityId: item.activityId || null,

            dailyObjectiveId: item.id,

            target: item.target,
            unit: item.unit || "",
            achieved: item.achieved || 0,

            estimatedMinutes: getRemainingMinutes(item),

            originalDate: item.date,

            reason: item.date < selectedDate
              ? "Carried forward from an earlier date because no suitable time was available."
              : "This objective could not be allocated to the timetable."

          });

        });

      }

      // =====================================
      // INVALID DAY TYPE
      // =====================================

      else {

        alert("Please select a day type first.");
        return;

      }

      // =====================================
      // SAVE TIMETABLE
      // =====================================

      data.dailyPlans = data.dailyPlans || {};

      data.dailyPlans[selectedDate] =
        window.ascendWorkdayPlan;

      await save();

      // =====================================
      // DISPLAY GENERATED PLAN
      // =====================================

      if (typeof updateDailySelectedDate === "function") {
        updateDailySelectedDate(selectedDate);
      }

      const navigation = $("dailyPlannerNavigation");

      if (navigation) navigation.hidden = false;

      dayTypePanel.hidden = true;
      workdayPanel.hidden = true;

      if (otherDayPanel) otherDayPanel.hidden = true;
      if (generateSection) generateSection.hidden = true;

      if (typeof renderDailyTimeline !== "function") {

        console.error("renderDailyTimeline() is missing.");

        alert("The timetable display function is missing.");

        return;
      }

      renderDailyTimeline();

      setDailyView("timeline");

      $("dailyTimelineView")?.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });

      console.log(
        "ASCEND daily plan:",
        window.ascendWorkdayPlan
      );

    } catch (error) {

      console.error("Timetable generation failed:", error);

      alert(
        "Unable to generate your timetable. Please try again."
      );

    } finally {

      generateButton.innerHTML = originalButtonContent;

      generateButton.disabled = false;

      generateButton.removeAttribute("aria-busy");

      delete generateButton.dataset.generating;

    }

  });

}

// =====================================
// GET TODAY'S LOCAL DATE
// =====================================

function getTodayLocalDate() {

  const today = new Date();

  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

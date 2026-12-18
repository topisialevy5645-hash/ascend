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

  const achieved = data.daily
    .filter(task => task.monthlyId === objective.id)
    .reduce(
      (sum, task) => sum + Number(task.achieved || 0),
      0
    );

  return Math.min(
    100,
    Math.round(achieved / objective.target * 100)
  );
}

function getGoalProgress(goalId) {
  const objectives = data.monthly.filter(
    item => item.goalId === goalId
  );

  if (!objectives.length) return 0;

  return Math.round(
    objectives.reduce(
      (sum, item) => sum + getMonthlyProgress(item),
      0
    ) / objectives.length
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

function initializeGoals() {

  $("goalForm").addEventListener("submit", async event => {
    event.preventDefault();

    const title = $("goalTitle").value.trim();

    if (!title) {
      toast("Please enter a goal.");
      return;
    }

    const goal = {
      id: uid(),
      title: title,
      category: $("goalCategory").value,
      priority: $("goalPriority").value,
      why: $("goalWhy").value.trim(),
      createdAt: new Date().toISOString()
    };

    try {
      data.goals.push(goal);

      await save();

      event.target.reset();

      toast("Your yearly goal has been added!");

    } catch (error) {
      console.error("Goal creation error:", error);
      toast("Unable to add goal. Please try again.");
    }
  });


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

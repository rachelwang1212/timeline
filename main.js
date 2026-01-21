// 基本数据与工具函数
const dayLabels = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
const storageKeys = {
  fixed: "time-manager.fixed",
  goals: "time-manager.goals",
  schedule: "time-manager.schedule"
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const slotCount = 48; // 24h * 2

const timeToSlot = (timeStr) => {
  const [h, m] = timeStr.split(":").map(Number);
  return h * 2 + (m >= 30 ? 1 : 0);
};

const slotToTime = (slot) => {
  const h = Math.floor(slot / 2);
  const m = slot % 2 === 0 ? "00" : "30";
  return `${String(h).padStart(2, "0")}:${m}`;
};

const newEmptySchedule = () =>
  Array.from({ length: 7 }, () => Array.from({ length: slotCount }, () => ""));

// 导航切换
function initNav() {
  const buttons = $$(".nav-btn");
  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.target;
      buttons.forEach((b) => b.classList.toggle("active", b === btn));
      $$(".page").forEach((p) => p.classList.toggle("active", p.id === target));
    });
  });
  buttons[0].classList.add("active");
}

// 固定日程
function loadFixedForm() {
  const saved = JSON.parse(localStorage.getItem(storageKeys.fixed) || "null");
  if (!saved) return;
  const form = $("#fixed-form");
  Object.entries(saved).forEach(([key, value]) => {
    const field = form.elements[key];
    if (field) field.value = value;
  });
  showFreeTime(saved);
}

function showFreeTime(data) {
  const sleep = Number(data.sleepHours);
  const work = Number(data.workHours);
  const commute = Number(data.commuteHours);
  const meals =
    Number(data.breakfastHours) +
    Number(data.lunchHours) +
    Number(data.dinnerHours);

  const weekdayFree = (24 - sleep - work - commute - meals).toFixed(2);
  const weekendFree = (24 - sleep - meals).toFixed(2);

  $("#free-time").textContent = `工作日剩余空闲时间：${weekdayFree} 小时；周末剩余空闲时间：${weekendFree} 小时。`;
}

function saveFixed() {
  const form = $("#fixed-form");
  const formData = new FormData(form);
  const data = Object.fromEntries(formData.entries());
  localStorage.setItem(storageKeys.fixed, JSON.stringify(data));
  showFreeTime(data);
  alert("固定日程已保存，空闲时间已更新。");
}

// 目标
let goals = [];

function loadGoals() {
  goals = JSON.parse(localStorage.getItem(storageKeys.goals) || "[]");
  renderGoals();
}

function renderGoals() {
  const list = $("#goal-list");
  list.innerHTML = "";
  if (!goals.length) {
    list.innerHTML = '<p class="info">尚未添加目标。</p>';
    return;
  }
  goals.forEach((g, idx) => {
    const el = document.createElement("div");
    el.className = "goal-item";
    const daysText = g.days
      .map((d) => dayLabels[dayIndexFromValue(d)])
      .join("、");
    el.innerHTML = `
      <div>
        <div><strong>${g.title}</strong>（${g.type === "daily" ? "每日" : g.type === "weekly" ? "每周" : "每月"}）</div>
        <div class="goal-meta">单次 ${g.duration} 小时 · 执行：${daysText || "未选"}</div>
      </div>
      <button class="delete-btn" data-idx="${idx}">删除</button>
    `;
    list.appendChild(el);
  });
  list.querySelectorAll(".delete-btn").forEach((btn) =>
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.idx);
      goals.splice(idx, 1);
      localStorage.setItem(storageKeys.goals, JSON.stringify(goals));
      renderGoals();
    })
  );
}

function addGoal() {
  const form = $("#goal-form");
  const title = form.elements.title.value.trim();
  if (!title) return alert("请输入目标名称");
  const type = form.elements.type.value;
  const duration = Number(form.elements.duration.value);
  const days = Array.from(form.elements.days)
    .filter((c) => c.checked)
    .map((c) => Number(c.value));
  if (!days.length) return alert("请选择至少一个执行的星期");
  goals.push({ title, type, duration, days });
  localStorage.setItem(storageKeys.goals, JSON.stringify(goals));
  renderGoals();
  form.reset();
}

// 周日程表
let schedule = newEmptySchedule();

function buildTable() {
  const table = $("#schedule-table");
  const thead = document.createElement("thead");
  const headerRow = document.createElement("tr");
  headerRow.innerHTML = `<th>时间</th>${dayLabels
    .map((d) => `<th>${d}</th>`)
    .join("")}`;
  thead.appendChild(headerRow);

  const tbody = document.createElement("tbody");
  for (let i = 0; i < slotCount; i++) {
    const row = document.createElement("tr");
    row.innerHTML = `<td>${slotToTime(i)}</td>${dayLabels
      .map(
        (_, dayIdx) =>
          `<td class="editable" data-day="${dayIdx}" data-slot="${i}"></td>`
      )
      .join("")}`;
    tbody.appendChild(row);
  }
  table.innerHTML = "";
  table.append(thead, tbody);
}

function renderSchedule() {
  $("#schedule-table")
    .querySelectorAll("td.editable")
    .forEach((cell) => {
      const day = Number(cell.dataset.day);
      const slot = Number(cell.dataset.slot);
      cell.textContent = schedule[day][slot] || "";
    });
}

function enableCellEditing() {
  $("#schedule-table").addEventListener("click", (e) => {
    const cell = e.target.closest("td.editable");
    if (!cell) return;
    const day = Number(cell.dataset.day);
    const slot = Number(cell.dataset.slot);
    const value = prompt(
      `${dayLabels[day]} ${slotToTime(slot)} 的任务：`,
      schedule[day][slot] || ""
    );
    if (value === null) return;
    schedule[day][slot] = value.trim();
    renderSchedule();
    persistSchedule();
  });
}

function persistSchedule() {
  localStorage.setItem(storageKeys.schedule, JSON.stringify(schedule));
}

function loadSchedule() {
  const saved = JSON.parse(localStorage.getItem(storageKeys.schedule) || "null");
  if (saved) {
    schedule = saved;
    renderSchedule();
  }
}

// 自动填充逻辑
function dayIndexFromValue(val) {
  // 0=周日，对应索引6，其余 1-6 映射到 0-5
  return val === 0 ? 6 : val - 1;
}

function fillBlock(dayIdx, startSlot, durationSlots, label) {
  let remaining = durationSlots;
  let slot = startSlot;
  let day = dayIdx;
  while (remaining > 0) {
    if (slot >= slotCount) {
      slot = 0;
      day = (day + 1) % 7;
    }
    schedule[day][slot] = label;
    slot += 1;
    remaining -= 1;
  }
}

function autoFill() {
  const fixed = JSON.parse(localStorage.getItem(storageKeys.fixed) || "null");
  if (!fixed) return alert("请先填写并保存固定日程");

  schedule = newEmptySchedule();
  const sleepStartSlot = timeToSlot(fixed.sleepStart);
  const sleepSlots = Number(fixed.sleepHours) * 2;
  const workStartSlot = timeToSlot(fixed.workStart);
  const workSlots = Number(fixed.workHours) * 2;
  const commuteSlots = Number(fixed.commuteHours) * 2;

  const mealConfig = [
    { start: timeToSlot("07:30"), dur: Number(fixed.breakfastHours) * 2, label: "早餐" },
    { start: timeToSlot("12:30"), dur: Number(fixed.lunchHours) * 2, label: "午餐" },
    { start: timeToSlot("18:30"), dur: Number(fixed.dinnerHours) * 2, label: "晚餐" }
  ];

  // 填充固定日程
  for (let day = 0; day < 7; day++) {
    fillBlock(day, sleepStartSlot, sleepSlots, "睡觉");
    mealConfig.forEach((m) => {
      if (m.dur > 0) fillBlock(day, m.start, m.dur, m.label);
    });
    const isWeekend = day >= 5;
    if (!isWeekend && workSlots > 0) {
      fillBlock(day, workStartSlot, workSlots, "上班");
      if (commuteSlots > 0) {
        const before = Math.floor(commuteSlots / 2);
        const after = commuteSlots - before;
        const commuteStart = Math.max(0, workStartSlot - before);
        fillBlock(day, commuteStart, before, "通勤");
        fillBlock(day, workStartSlot + workSlots, after, "通勤");
      }
    }
  }

  // 填充目标
  goals.forEach((g) => {
    const slotsNeeded = Math.round(g.duration * 2);
    g.days.forEach((val) => {
      const dayIdx = dayIndexFromValue(val);
      // 找第一个连续空闲区间
      let placed = false;
      for (let start = 0; start <= slotCount - slotsNeeded; start++) {
        const slice = schedule[dayIdx].slice(start, start + slotsNeeded);
        if (slice.every((s) => !s)) {
          fillBlock(dayIdx, start, slotsNeeded, g.title);
          placed = true;
          break;
        }
      }
      if (!placed) {
        console.warn(`未找到空闲时间放置目标：${g.title}（${dayLabels[dayIdx]}）`);
      }
    });
  });

  renderSchedule();
  persistSchedule();
}

function clearPlanner() {
  if (!confirm("确定清空周日程表吗？")) return;
  schedule = newEmptySchedule();
  renderSchedule();
  persistSchedule();
}

// 导出 CSV
function exportCsv() {
  const header = ["时间", ...dayLabels];
  const rows = [header];
  for (let slot = 0; slot < slotCount; slot++) {
    const row = [slotToTime(slot)];
    for (let day = 0; day < 7; day++) {
      row.push(schedule[day][slot] || "");
    }
    rows.push(row);
  }
  const csv = rows.map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "周日程表.csv";
  link.click();
  URL.revokeObjectURL(url);
}

// 初始化
function init() {
  initNav();
  buildTable();
  enableCellEditing();
  loadFixedForm();
  loadGoals();
  loadSchedule();

  $("#save-fixed").addEventListener("click", saveFixed);
  $("#add-goal").addEventListener("click", addGoal);
  $("#auto-fill").addEventListener("click", autoFill);
  $("#clear-planner").addEventListener("click", clearPlanner);
  $("#export-csv").addEventListener("click", exportCsv);
}

document.addEventListener("DOMContentLoaded", init);

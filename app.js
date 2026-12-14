"use strict";
const STORAGE_KEY = "calendrier.taches.v1";
const TASK_TYPES = ["devoir", "examen", "expose", "lecture"];
const MONTH_FORMATTER = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" });
const FULL_DATE_FORMATTER = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric"
});
const calendarGrid = document.getElementById("calendar-grid");
const monthLabel = document.getElementById("month-label");
const previousMonthButton = document.getElementById("previous-month");
const nextMonthButton = document.getElementById("next-month");
const todayButton = document.getElementById("today-button");
const dayDialog = document.getElementById("day-dialog");
const dialogDate = document.getElementById("dialog-date");
const closeDialogButton = document.getElementById("close-dialog");
const taskList = document.getElementById("task-list");
const addTaskForm = document.getElementById("add-task-form");
const taskTitleInput = document.getElementById("task-title");
const taskSubjectInput = document.getElementById("task-subject");
const taskTypeInput = document.getElementById("task-type");
const titleError = document.getElementById("title-error");
const undoToast = document.getElementById("undo-toast");
const undoDeleteButton = document.getElementById("undo-delete");
let tasks = loadTasks();
let displayedMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let selectedDate = null;
let dayOriginButton = null;
let deletedTask = null;
let undoTimer = null;
function loadTasks() {
  try {
    const storedValue = localStorage.getItem(STORAGE_KEY);
    if (!storedValue) return [];
    const parsedValue = JSON.parse(storedValue);
    if (!Array.isArray(parsedValue)) return [];
    return parsedValue.filter(isValidStoredTask).map(normalizeStoredTask);
  } catch (error) {
    return [];
  }
}
function isValidStoredTask(task) {
  return task &&
    typeof task.id === "string" &&
    typeof task.title === "string" &&
    typeof task.subject === "string" &&
    TASK_TYPES.includes(task.type) &&
    /^\d{4}-\d{2}-\d{2}$/.test(task.date) &&
    typeof task.done === "boolean";
}
function normalizeStoredTask(task) {
  return {
    id: task.id,
    title: task.title.trim().slice(0, 80),
    subject: task.subject.trim().slice(0, 40),
    type: task.type,
    date: task.date,
    done: task.done
  };
}
function saveTasks() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  } catch (error) {
    // L'application reste utilisable si l'écriture locale échoue.
  }
}
function formatLocalDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
function parseLocalDate(dateString) {
  const [year, month, day] = dateString.split("-").map(Number);
  return new Date(year, month - 1, day);
}
function getMondayIndex(date) {
  return (date.getDay() + 6) % 7;
}
function renderCalendar() {
  monthLabel.textContent = MONTH_FORMATTER.format(displayedMonth);
  calendarGrid.replaceChildren();
  const firstDay = new Date(displayedMonth.getFullYear(), displayedMonth.getMonth(), 1);
  const gridStart = new Date(firstDay);
  gridStart.setDate(firstDay.getDate() - getMondayIndex(firstDay));
  const todayString = formatLocalDate(new Date());
  for (let index = 0; index < 42; index += 1) {
    const date = new Date(gridStart);
    date.setDate(gridStart.getDate() + index);
    const dateString = formatLocalDate(date);
    const dayTasks = tasks
      .filter((task) => task.date === dateString)
      .sort((first, second) => first.title.localeCompare(second.title, "fr"));
    const dayButton = document.createElement("button");
    dayButton.type = "button";
    dayButton.className = "day-button";
    dayButton.dataset.date = dateString;
    if (date.getMonth() !== displayedMonth.getMonth()) {
      dayButton.classList.add("other-month");
    }
    if (dateString === todayString) {
      dayButton.classList.add("today");
    }
    const taskCount = dayTasks.length;
    const taskLabel = taskCount === 1 ? "1 tâche" : `${taskCount} tâches`;
    dayButton.setAttribute("aria-label", `${FULL_DATE_FORMATTER.format(date)}, ${taskLabel}`);
    const dayNumber = document.createElement("span");
    dayNumber.className = "day-number";
    dayNumber.textContent = String(date.getDate());
    dayButton.append(dayNumber);
    const taskContainer = document.createElement("span");
    taskContainer.className = "day-tasks";
    dayTasks.slice(0, 3).forEach((task) => {
      const taskRow = document.createElement("span");
      taskRow.className = `day-task${task.done ? " done" : ""}`;
      const dot = document.createElement("span");
      dot.className = `task-dot ${task.type}`;
      dot.setAttribute("aria-hidden", "true");
      const title = document.createElement("span");
      title.className = "task-title-mini";
      title.textContent = task.title;
      taskRow.append(dot, title);
      taskContainer.append(taskRow);
    });
    if (dayTasks.length > 3) {
      const remaining = dayTasks.length - 3;
      const more = document.createElement("span");
      more.className = "more-tasks";
      more.textContent = `+${remaining} autre${remaining > 1 ? "s" : ""}`;
      taskContainer.append(more);
    }
    dayButton.append(taskContainer);
    dayButton.addEventListener("click", () => openDay(dateString, dayButton));
    calendarGrid.append(dayButton);
  }
}
function openDay(dateString, originButton) {
  selectedDate = dateString;
  dayOriginButton = originButton;
  dialogDate.textContent = FULL_DATE_FORMATTER.format(parseLocalDate(dateString));
  titleError.textContent = "";
  taskTitleInput.value = "";
  taskSubjectInput.value = "";
  taskTypeInput.value = "devoir";
  renderTaskList();
  dayDialog.showModal();
  taskTitleInput.focus();
}
function renderTaskList() {
  taskList.replaceChildren();
  const dayTasks = tasks.filter((task) => task.date === selectedDate);
  if (dayTasks.length === 0) {
    const emptyState = document.createElement("p");
    emptyState.className = "empty-state";
    emptyState.textContent = "Aucune tâche pour ce jour.";
    taskList.append(emptyState);
    return;
  }
  dayTasks.forEach((task) => taskList.append(createTaskItem(task)));
}
function createTaskItem(task) {
  const item = document.createElement("article");
  item.className = `task-item${task.done ? " done" : ""}`;
  item.dataset.taskId = task.id;
  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.className = "task-check";
  checkbox.checked = task.done;
  checkbox.setAttribute("aria-label", `Marquer « ${task.title} » comme ${task.done ? "non terminée" : "terminée"}`);
  checkbox.addEventListener("change", () => toggleTaskDone(task.id, checkbox.checked));
  const details = document.createElement("div");
  details.className = "task-details";
  const name = document.createElement("span");
  name.className = "task-name";
  name.textContent = task.title;
  const meta = document.createElement("span");
  meta.className = "task-meta";
  const subjectText = task.subject ? ` — ${task.subject}` : "";
  meta.textContent = `${getTypeLabel(task.type)}${subjectText}`;
  details.append(name, meta);
  const actions = document.createElement("div");
  actions.className = "task-actions";
  const editButton = document.createElement("button");
  editButton.type = "button";
  editButton.className = "task-action";
  editButton.textContent = "Modifier";
  editButton.addEventListener("click", () => startEditingTask(task.id));
  const deleteButton = document.createElement("button");
  deleteButton.type = "button";
  deleteButton.className = "task-action";
  deleteButton.textContent = "Supprimer";
  deleteButton.addEventListener("click", () => deleteTask(task.id));
  actions.append(editButton, deleteButton);
  item.append(checkbox, details, actions);
  return item;
}
function getTypeLabel(type) {
  const labels = {
    devoir: "Devoir",
    examen: "Examen",
    expose: "Exposé",
    lecture: "Lecture"
  };
  return labels[type];
}
function addTask(event) {
  event.preventDefault();
  const title = taskTitleInput.value.trim();
  if (!title) {
    titleError.textContent = "Le titre est obligatoire.";
    taskTitleInput.focus();
    return;
  }
  titleError.textContent = "";
  const task = {
    id: crypto.randomUUID(),
    title: title.slice(0, 80),
    subject: taskSubjectInput.value.trim().slice(0, 40),
    type: taskTypeInput.value,
    date: selectedDate,
    done: false
  };
  tasks.push(task);
  saveTasks();
  renderCalendar();
  renderTaskList();
  taskTitleInput.value = "";
  taskSubjectInput.value = "";
  taskTypeInput.value = "devoir";
  taskTitleInput.focus();
}
function toggleTaskDone(taskId, done) {
  const task = tasks.find((item) => item.id === taskId);
  if (!task) return;
  task.done = done;
  saveTasks();
  renderCalendar();
  renderTaskList();
}
function startEditingTask(taskId) {
  const task = tasks.find((item) => item.id === taskId);
  if (!task) return;
  const existingItem = taskList.querySelector(`[data-task-id="${CSS.escape(taskId)}"]`);
  if (!existingItem) return;
  const form = document.createElement("form");
  form.className = "edit-task-form";
  form.dataset.taskId = taskId;
  form.innerHTML = `
    <div class="field edit-title">
      <label>Titre</label>
      <input name="title" type="text" maxlength="80" required>
    </div>
    <div class="field">
      <label>Matière</label>
      <input name="subject" type="text" maxlength="40">
    </div>
    <div class="field">
      <label>Type</label>
      <select name="type">
        <option value="devoir">Devoir</option>
        <option value="examen">Examen</option>
        <option value="expose">Exposé</option>
        <option value="lecture">Lecture</option>
      </select>
    </div>
    <div class="field">
      <label>Date</label>
      <input name="date" type="date" required>
    </div>
    <div class="edit-actions">
      <button class="task-action" type="button" name="cancel">Annuler</button>
      <button class="primary-button" type="submit">Enregistrer</button>
    </div>
  `;
  const titleInput = form.elements.title;
  const subjectInput = form.elements.subject;
  const typeInput = form.elements.type;
  const dateInput = form.elements.date;
  titleInput.value = task.title;
  subjectInput.value = task.subject;
  typeInput.value = task.type;
  dateInput.value = task.date;
  form.elements.cancel.addEventListener("click", renderTaskList);
  form.onsubmit = (event) => {
    event.preventDefault();
    saveEditedTask(taskId, titleInput.value, subjectInput.value, typeInput.value, dateInput.value);
  };
  existingItem.replaceWith(form);
  titleInput.focus();
  titleInput.select();
}
function saveEditedTask(taskId, titleValue, subjectValue, typeValue, dateValue) {
  const title = titleValue.trim();
  if (!title) {
    const titleInput = taskList.querySelector(`[data-task-id="${CSS.escape(taskId)}"] input[name="title"]`);
    if (titleInput) titleInput.focus();
    return;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateValue)) return;
  const task = tasks.find((item) => item.id === taskId);
  if (!task) return;
  task.title = title.slice(0, 80);
  task.subject = subjectValue.trim().slice(0, 40);
  task.type = TASK_TYPES.includes(typeValue) ? typeValue : "devoir";
  task.date = dateValue;
  if (selectedDate !== task.date) {
    selectedDate = task.date;
  }
  saveTasks();
  renderCalendar();
  dialogDate.textContent = FULL_DATE_FORMATTER.format(parseLocalDate(selectedDate));
  renderTaskList();
}
function deleteTask(taskId) {
  const taskIndex = tasks.findIndex((task) => task.id === taskId);
  if (taskIndex === -1) return;
  deletedTask = {
    task: { ...tasks[taskIndex] },
    index: taskIndex
  };
  tasks.splice(taskIndex, 1);
  saveTasks();
  renderCalendar();
  renderTaskList();
  showUndoToast();
}
function showUndoToast() {
  clearTimeout(undoTimer);
  undoToast.hidden = false;
  undoTimer = setTimeout(() => {
    undoToast.hidden = true;
    deletedTask = null;
  }, 5000);
}
function undoDelete() {
  if (!deletedTask) return;
  const insertionIndex = Math.min(deletedTask.index, tasks.length);
  tasks.splice(insertionIndex, 0, deletedTask.task);
  deletedTask = null;
  clearTimeout(undoTimer);
  undoToast.hidden = true;
  saveTasks();
  renderCalendar();
  renderTaskList();
}
function closeDialog() {
  if (dayDialog.open) dayDialog.close();
}
previousMonthButton.addEventListener("click", () => {
  displayedMonth = new Date(displayedMonth.getFullYear(), displayedMonth.getMonth() - 1, 1);
  renderCalendar();
});
nextMonthButton.addEventListener("click", () => {
  displayedMonth = new Date(displayedMonth.getFullYear(), displayedMonth.getMonth() + 1, 1);
  renderCalendar();
});
todayButton.addEventListener("click", () => {
  const today = new Date();
  displayedMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  renderCalendar();
});
closeDialogButton.addEventListener("click", closeDialog);
addTaskForm.addEventListener("submit", addTask);
undoDeleteButton.addEventListener("click", undoDelete);
dayDialog.addEventListener("close", () => {
  if (dayOriginButton && document.contains(dayOriginButton)) {
    dayOriginButton.focus();
  }
});
dayDialog.addEventListener("click", (event) => {
  if (event.target === dayDialog) closeDialog();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && dayDialog.open) {
    closeDialog();
  }
});
renderCalendar();

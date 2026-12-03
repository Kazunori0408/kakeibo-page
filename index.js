const STORAGE_KEY = "kurashi-kakeibo-transactions";
const expenseCategories = ["食費", "日用品", "交通費", "住居費", "水道・光熱費", "通信費", "医療費", "趣味・娯楽", "その他"];
const incomeCategories = ["給与", "賞与", "副収入", "臨時収入", "その他"];

const form = document.querySelector("#entry-form");
const categorySelect = document.querySelector("#category");
const monthFilter = document.querySelector("#month-filter");
const transactionList = document.querySelector("#transaction-list");
const emptyState = document.querySelector("#empty-state");
const formMessage = document.querySelector("#form-message");

function localDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function currentMonthString(date = new Date()) {
  return localDateString(date).slice(0, 7);
}

function readTransactions() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return [];
    const data = JSON.parse(saved);
    if (!Array.isArray(data)) throw new Error("Saved data is not a list.");
    return data.filter((item) =>
      item &&
      typeof item.id === "string" &&
      (item.type === "income" || item.type === "expense") &&
      Number.isFinite(item.amount) &&
      item.amount > 0 &&
      typeof item.category === "string" &&
      typeof item.date === "string"
    );
  } catch (error) {
    console.error("家計簿データを読み込めませんでした。", error);
    formMessage.textContent = "保存データを読み込めませんでした。ブラウザの保存領域を確認してください。";
    return [];
  }
}

let transactions = readTransactions();

function saveTransactions() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
    return true;
  } catch (error) {
    console.error("家計簿データを保存できませんでした。", error);
    formMessage.textContent = "記録を保存できませんでした。ブラウザの保存領域を確認してください。";
    return false;
  }
}

function selectedType() {
  return form.elements.type.value;
}

function updateCategories() {
  const categories = selectedType() === "income" ? incomeCategories : expenseCategories;
  categorySelect.replaceChildren(
    ...categories.map((category) => {
      const option = document.createElement("option");
      option.value = category;
      option.textContent = category;
      return option;
    })
  );
  document.querySelectorAll(".type-option").forEach((label) => {
    label.classList.toggle("is-selected", label.dataset.type === selectedType());
  });
}

function formatCurrency(amount) {
  return new Intl.NumberFormat("ja-JP", {
    style: "currency",
    currency: "JPY",
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDate(dateString) {
  const [, month, day] = dateString.split("-");
  return `${Number(month)}/${Number(day)}`;
}

function getVisibleTransactions() {
  const month = monthFilter.value;
  return transactions
    .filter((transaction) => transaction.date.startsWith(month))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
}

function render() {
  const visibleTransactions = getVisibleTransactions();
  const income = visibleTransactions
    .filter((transaction) => transaction.type === "income")
    .reduce((total, transaction) => total + transaction.amount, 0);
  const expense = visibleTransactions
    .filter((transaction) => transaction.type === "expense")
    .reduce((total, transaction) => total + transaction.amount, 0);

  document.querySelector("#income-total").textContent = formatCurrency(income);
  document.querySelector("#expense-total").textContent = formatCurrency(expense);
  const balanceElement = document.querySelector("#balance-total");
  balanceElement.textContent = formatCurrency(income - expense);
  balanceElement.classList.toggle("is-negative", income - expense < 0);
  document.querySelector("#record-count").textContent = `${visibleTransactions.length}件`;
  emptyState.hidden = visibleTransactions.length > 0;
  transactionList.replaceChildren();

  visibleTransactions.forEach((transaction) => {
    const item = document.createElement("li");
    item.className = "transaction";

    const description = document.createElement("div");
    description.className = "transaction-description";
    const icon = document.createElement("span");
    icon.className = `transaction-icon ${transaction.type}`;
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = transaction.type === "income" ? "＋" : "−";
    const text = document.createElement("div");
    text.className = "transaction-text";
    const category = document.createElement("span");
    category.className = "transaction-category";
    category.textContent = transaction.category;
    text.append(category);
    if (transaction.memo) {
      const memo = document.createElement("span");
      memo.className = "transaction-memo";
      memo.textContent = transaction.memo;
      text.append(memo);
    }
    description.append(icon, text);

    const date = document.createElement("time");
    date.className = "transaction-date";
    date.dateTime = transaction.date;
    date.textContent = formatDate(transaction.date);

    const amount = document.createElement("span");
    amount.className = `transaction-amount ${transaction.type}`;
    amount.textContent = `${transaction.type === "income" ? "+" : "−"}${formatCurrency(transaction.amount)}`;

    const deleteButton = document.createElement("button");
    deleteButton.className = "delete-button";
    deleteButton.type = "button";
    deleteButton.dataset.deleteId = transaction.id;
    deleteButton.setAttribute("aria-label", `${transaction.category} ${formatCurrency(transaction.amount)}の記録を削除`);
    deleteButton.title = "記録を削除";
    deleteButton.textContent = "×";

    item.append(description, date, amount, deleteButton);
    transactionList.append(item);
  });
}

form.addEventListener("change", (event) => {
  if (event.target.name === "type") updateCategories();
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  formMessage.textContent = "";

  const formData = new FormData(form);
  const amount = Number(formData.get("amount"));
  const date = String(formData.get("date"));
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    formMessage.textContent = "金額は1円以上の整数で入力してください。";
    return;
  }
  if (!date || date > localDateString()) {
    formMessage.textContent = "日付を確認してください。未来の日付は登録できません。";
    return;
  }

  const transaction = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    type: String(formData.get("type")),
    amount,
    category: String(formData.get("category")),
    date,
    memo: String(formData.get("memo")).trim(),
    createdAt: Date.now(),
  };
  transactions.push(transaction);
  if (!saveTransactions()) {
    transactions.pop();
    return;
  }

  form.elements.amount.value = "";
  form.elements.memo.value = "";
  formMessage.textContent = "記録を追加しました。";
  render();
});

transactionList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-delete-id]");
  if (!button) return;

  const index = transactions.findIndex((transaction) => transaction.id === button.dataset.deleteId);
  if (index === -1) return;
  const [removed] = transactions.splice(index, 1);
  if (!saveTransactions()) {
    transactions.splice(index, 0, removed);
    return;
  }
  formMessage.textContent = "記録を削除しました。";
  render();
});

monthFilter.addEventListener("change", render);

document.querySelector("#date").value = localDateString();
monthFilter.value = currentMonthString();
updateCategories();
render();

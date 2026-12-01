
const SUPABASE_URL = "https://wkwbqlaslvevigptdmjm.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_J1yx130OUgNG6kABnUkrfg_Djz8GvSV";
const FIXED_BUDGET = 20000;

const configured =
  SUPABASE_URL.startsWith("https://") &&
  !SUPABASE_URL.includes("PASTE_") &&
  SUPABASE_ANON_KEY.length > 20 &&
  !SUPABASE_ANON_KEY.includes("PASTE_");

let supabaseClient = null;

if (configured && window.supabase) {
  supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY
  );
}

const $ = (id) => document.getElementById(id);

const money = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(Number(value || 0));

let currentUser = null;
let transactions = [];
let chart = null;
let toastTimer = null;
let transactionRealtimeChannel = null;

/* -------------------- MESSAGES -------------------- */

function showToast(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.classList.remove("hidden");

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.add("hidden");
  }, 3200);
}

function setMessage(element, message, kind = "") {
  element.textContent = message;
  element.className = "form-message" + (kind ? " " + kind : "");
}

function setSignedInUI(signedIn) {
  $("auth-card").classList.toggle("hidden", signedIn);
  $("app-content").classList.toggle("hidden", !signedIn);
  $("signout-btn").classList.toggle("hidden", !signedIn);
  $("user-label").textContent =
    signedIn && currentUser ? currentUser.email : "Not signed in";
}

function showSetupNotice() {
  $("setup-notice").classList.toggle("hidden", configured);
  $("auth-card").classList.toggle("hidden", configured);

  if (!configured) {
    $("auth-message").textContent =
      "Finish Supabase setup first. See README.md and schema.sql.";
    $("auth-message").className = "form-message error";
  }
}

/* -------------------- BUDGET SUMMARY -------------------- */

function getTotals() {
  const income = transactions
    .filter(t => t.type === "income")
    .reduce((sum, t) => sum + Number(t.amount), 0);

  const expenses = transactions
    .filter(t => t.type === "expense")
    .reduce((sum, t) => sum + Number(t.amount), 0);

  return {
    income,
    expenses,
    balance: FIXED_BUDGET + income - expenses
  };
}

function updateSummary() {
  const totals = getTotals();

  $("budget-value").textContent = money(FIXED_BUDGET);
  $("income-value").textContent = money(totals.income);
  $("expense-value").textContent = money(totals.expenses);
  $("balance-value").textContent = money(totals.balance);

  $("balance-value").style.color =
    totals.balance < 0 ? "#b91c1c" : "#0d9488";

  $("balance-caption").textContent =
    totals.balance < 0 ? "Over budget" : "Budget + income − expenses";

  $("warning-banner").classList.toggle("hidden", totals.balance >= 0);
}

/* -------------------- EXPENSE CHART -------------------- */

function renderChart() {
  const totals = {};

  transactions
    .filter(t => t.type === "expense")
    .forEach(t => {
      totals[t.category] = (totals[t.category] || 0) + Number(t.amount);
    });

  const labels = Object.keys(totals);

  $("chart-empty").classList.toggle("hidden", labels.length > 0);

  const canvas = $("category-chart");

  if (chart) {
    chart.destroy();
    chart = null;
  }

  if (!window.Chart || labels.length === 0) {
    canvas.classList.toggle("hidden", labels.length === 0);
    return;
  }

  canvas.classList.remove("hidden");

  chart = new Chart(canvas, {
    type: "doughnut",
    data: {
      labels,
      datasets: [{
        data: labels.map(label => totals[label]),
        backgroundColor: [
          "#4f46e5", "#0d9488", "#f59e0b", "#ec4899",
          "#8b5cf6", "#06b6d4", "#f97316", "#64748b"
        ],
        borderWidth: 2,
        borderColor: "#ffffff"
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: "bottom",
          labels: {
            usePointStyle: true,
            padding: 15,
            boxWidth: 8
          }
        },
        tooltip: {
          callbacks: {
            label: context => `${context.label}: ${money(context.raw)}`
          }
        }
      }
    }
  });
}

/* -------------------- TRANSACTION HISTORY -------------------- */

function renderTransactions() {
  const search = $("search-input").value.trim().toLowerCase();

  const filtered = transactions.filter(t =>
    [t.type, t.category, t.description, t.created_at]
      .join(" ")
      .toLowerCase()
      .includes(search)
  );

  const tbody = $("transaction-list");
  tbody.replaceChildren();

  $("history-empty").style.display = filtered.length ? "none" : "block";

  if (!filtered.length) {
    $("history-empty").textContent = search
      ? "No matching transactions."
      : "No transactions yet. Add your first transaction above.";
  }

  filtered.forEach(t => {
    const tr = document.createElement("tr");
    const date = t.created_at
      ? new Date(t.created_at).toLocaleDateString("en-IN")
      : "—";

    const cells = [
      { text: t.type, className: "" },
      { text: t.category, className: "" },
      { text: t.description || "No description", className: "" },
      { text: date, className: "" },
      {
        text: `${t.type === "income" ? "+" : "−"} ${money(t.amount)}`,
        className: t.type === "income"
          ? "amount-income number-cell"
          : "amount-expense number-cell"
      }
    ];

    cells.forEach((cell, index) => {
      const td = document.createElement("td");

      if (index === 0) {
        const pill = document.createElement("span");
        pill.className = `type-pill ${t.type}`;
        pill.textContent = cell.text;
        td.appendChild(pill);
      } else {
        td.textContent = cell.text;
        if (cell.className) td.className = cell.className;
      }

      tr.appendChild(td);
    });

    const receiptTd = document.createElement("td");

    if (t.receipt_path) {
      const receiptButton = document.createElement("button");
      receiptButton.className = "delete-btn";
      receiptButton.type = "button";
      receiptButton.textContent = "View receipt";
      receiptButton.addEventListener("click", () => openReceipt(t.receipt_path));
      receiptTd.appendChild(receiptButton);
    } else {
      receiptTd.textContent = "—";
    }

    tr.appendChild(receiptTd);

    const actionTd = document.createElement("td");
    const deleteButton = document.createElement("button");
    deleteButton.className = "delete-btn";
    deleteButton.type = "button";
    deleteButton.textContent = "Delete";
    deleteButton.addEventListener("click", () => deleteTransaction(t.id));
    actionTd.appendChild(deleteButton);
    tr.appendChild(actionTd);

    tbody.appendChild(tr);
  });

  updateSummary();
  renderChart();
}

/* -------------------- LOAD TRANSACTIONS -------------------- */

async function loadTransactions() {
  if (!supabaseClient || !currentUser) return;

  const { data, error } = await supabaseClient
    .from("transactions")
    .select("id,type,amount,category,description,receipt_path,created_at")
    .order("created_at", { ascending: false });

  if (error) {
    showToast("Could not load transactions: " + error.message);
    return;
  }

  transactions = data || [];
  renderTransactions();
}

/* -------------------- RECEIPT CLOUD STORAGE -------------------- */

async function uploadReceipt(file) {
  if (!file) return null;

  const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

  if (!allowedTypes.includes(file.type)) {
    throw new Error("Choose a JPG, PNG, or WebP image.");
  }

  if (file.size > 2 * 1024 * 1024) {
    throw new Error("Receipt image must be 2 MB or smaller.");
  }

  const safeName =
    file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-100) ||
    "receipt-image";

  const path = `${currentUser.id}/${Date.now()}-${safeName}`;

  const { error } = await supabaseClient.storage
    .from("receipts")
    .upload(path, file, {
      cacheControl: "3600",
      upsert: false,
      contentType: file.type
    });

  if (error) throw new Error("Receipt upload failed: " + error.message);

  return path;
}

async function openReceipt(path) {
  const { data, error } = await supabaseClient.storage
    .from("receipts")
    .createSignedUrl(path, 60);

  if (error || !data?.signedUrl) {
    showToast(
      "Could not open receipt: " +
      (error?.message || "No signed URL returned.")
    );
    return;
  }

  window.open(data.signedUrl, "_blank", "noopener,noreferrer");
}

async function removeReceipt(path) {
  if (!path) return;

  const { error } = await supabaseClient.storage
    .from("receipts")
    .remove([path]);

  if (error) console.warn("Receipt cleanup failed:", error.message);
}

/* -------------------- ADD TRANSACTION -------------------- */

async function addTransaction(event) {
  event.preventDefault();

  if (!supabaseClient || !currentUser) {
    showToast("Please sign in first.");
    return;
  }

  const type = $("transaction-type").value;
  const amount = Number($("amount").value);
  const category = $("category").value;
  const description = $("description").value.trim() || "No description";
  const file = $("receipt-file").files[0] || null;
  const message = $("transaction-message");

  if (!Number.isFinite(amount) || amount <= 0) {
    setMessage(message, "Enter an amount greater than zero.", "error");
    return;
  }

  if (file && type !== "expense") {
    setMessage(message, "Receipt images can be attached to expenses only.", "error");
    return;
  }

  const totals = getTotals();

  if (type === "expense" && amount > totals.balance) {
    $("warning-banner").classList.remove("hidden");
    setMessage(
      message,
      `Insufficient funds. Available balance is ${money(totals.balance)}.`,
      "error"
    );
    return;
  }

  const submit = $("transaction-form").querySelector('button[type="submit"]');
  submit.disabled = true;
  submit.textContent = "Saving…";

  let receiptPath = null;

  try {
    if (file) receiptPath = await uploadReceipt(file);

    const { error } = await supabaseClient
      .from("transactions")
      .insert({
        user_id: currentUser.id,
        type,
        amount,
        category,
        description,
        receipt_path: receiptPath
      });

    if (error) {
      if (receiptPath) await removeReceipt(receiptPath);
      setMessage(message, "Save failed: " + error.message, "error");
      return;
    }

    $("transaction-form").reset();
    $("description").value = "";

    setMessage(
      message,
      file
        ? "Transaction and receipt saved to the cloud."
        : "Transaction saved to the cloud database.",
      "success"
    );

    await loadTransactions();

    if (type === "expense") {
      try {
        const { error: budgetError } = await supabaseClient.rpc(
          "check_monthly_budget_alert"
        );

        if (budgetError) {
          console.error("Budget alert check failed:", budgetError);
        }
      } catch (budgetCheckError) {
        console.error("Budget alert error:", budgetCheckError);
      }
    }

    await loadExpenseNotifications();
  } catch (error) {
    if (receiptPath) await removeReceipt(receiptPath);

    setMessage(
      message,
      error.message || "Could not save the transaction.",
      "error"
    );
  } finally {
    submit.disabled = false;
    submit.textContent = "＋ Add transaction";
  }
}

/* -------------------- DELETE TRANSACTION -------------------- */

async function deleteTransaction(id) {
  const transaction = transactions.find(t => String(t.id) === String(id));

  if (!confirm("Delete this transaction permanently?")) return;

  const { error } = await supabaseClient
    .from("transactions")
    .delete()
    .eq("id", id);

  if (error) {
    showToast("Delete failed: " + error.message);
    return;
  }

  if (transaction?.receipt_path) {
    await removeReceipt(transaction.receipt_path);
  }

  showToast("Transaction deleted.");
  await loadTransactions();
}

/* -------------------- EXPORT TRANSACTIONS TO CSV -------------------- */

function exportTransactionsToCSV() {
  if (!supabaseClient || !currentUser) {
    showToast("Please sign in to export your transactions.");
    return;
  }

  if (!transactions.length) {
    showToast("No transactions available to export.");
    return;
  }

  const headers = [
    "Transaction Type",
    "Category",
    "Description",
    "Date",
    "Amount (INR)"
  ];

  function escapeCSV(value) {
    let text = String(value ?? "");

    if (/^[\s]*[=+\-@\t\r]/.test(text)) {
      text = "'" + text;
    }

    return '"' + text.replace(/"/g, '""') + '"';
  }

  const rows = transactions.map(transaction => [
    transaction.type,
    transaction.category,
    transaction.description || "No description",
    transaction.created_at
      ? new Date(transaction.created_at).toLocaleString("en-IN")
      : "",
    Number(transaction.amount || 0).toFixed(2)
  ]);

  const csvContent = [headers, ...rows]
    .map(row => row.map(escapeCSV).join(","))
    .join("\r\n");

  const blob = new Blob(
    ["\uFEFF" + csvContent],
    { type: "text/csv;charset=utf-8;" }
  );

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const today = new Date().toISOString().slice(0, 10);

  link.href = url;
  link.download = `smart-expense-transactions-${today}.csv`;

  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast("Transaction CSV downloaded successfully.");
}

/* -------------------- RESET HISTORY -------------------- */

async function resetHistory() {
  if (!currentUser || !supabaseClient) return;

  if (!transactions.length) {
    showToast("There is no transaction history to reset.");
    return;
  }

  if (!confirm("Delete ALL your transactions? This cannot be undone.")) {
    return;
  }

  const receiptPaths = transactions.map(t => t.receipt_path).filter(Boolean);

  const { error } = await supabaseClient
    .from("transactions")
    .delete()
    .eq("user_id", currentUser.id);

  if (error) {
    showToast("Reset failed: " + error.message);
    return;
  }

  if (receiptPaths.length) {
    const { error: storageError } = await supabaseClient.storage
      .from("receipts")
      .remove(receiptPaths);

    if (storageError) {
      console.warn("Some receipt files could not be removed:", storageError.message);
    }
  }

  showToast("Your transaction history has been reset.");
  await loadTransactions();
}

/* -------------------- REALTIME SUBSCRIPTION -------------------- */

function subscribeToTransactionChanges() {
  if (!supabaseClient || !currentUser) return;

  if (transactionRealtimeChannel) {
    supabaseClient.removeChannel(transactionRealtimeChannel);
    transactionRealtimeChannel = null;
  }

  const userId = currentUser.id;

  transactionRealtimeChannel = supabaseClient
    .channel(`transactions-${userId}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "transactions",
        filter: `user_id=eq.${userId}`
      },
      async () => {
        if (currentUser?.id === userId) {
          await loadTransactions();
        }
      }
    )
    .subscribe(status => {
      console.log("Transaction Realtime status:", status);
    });
}

function unsubscribeFromTransactionChanges() {
  if (transactionRealtimeChannel && supabaseClient) {
    supabaseClient.removeChannel(transactionRealtimeChannel);
    transactionRealtimeChannel = null;
  }
}

/* -------------------- USER PROFILE -------------------- */

async function loadOrCreateUserProfile() {
  if (!supabaseClient || !currentUser) return;

  const userId = currentUser.id;

  try {
    const { data: profile, error: readError } = await supabaseClient
      .from("user_profiles")
      .select("user_id, full_name, created_at")
      .eq("user_id", userId)
      .maybeSingle();

    if (readError) throw readError;

    if (!profile) {
      const fullName =
        currentUser.user_metadata?.full_name ||
        currentUser.email?.split("@")[0] ||
        "User";

      const { error: insertError } = await supabaseClient
        .from("user_profiles")
        .insert({
          user_id: userId,
          full_name: fullName
        });

      if (insertError) throw insertError;
    }
  } catch (error) {
    console.error("User profile error:", error.message);
    showToast("Profile could not be loaded: " + error.message);
  }
}

/* -------------------- AUTHENTICATION -------------------- */

async function handleAuth(mode) {
  if (!supabaseClient) {
    setMessage(
      $("auth-message"),
      "Supabase is not configured. Check your project URL and publishable key.",
      "error"
    );
    return;
  }

  const email = $("auth-email").value.trim();
  const password = $("auth-password").value;
  const message = $("auth-message");

  if (!email || !password) {
    setMessage(message, "Enter your email and password.", "error");
    return;
  }

  setMessage(message, "Please wait…");

  try {
    let result;

    if (mode === "signup") {
      result = await supabaseClient.auth.signUp({
        email,
        password
      });
    } else {
      result = await supabaseClient.auth.signInWithPassword({
        email,
        password
      });
    }

    if (result.error) {
      setMessage(message, result.error.message, "error");
      return;
    }

    if (mode === "signup" && !result.data.session) {
      setMessage(
        message,
        "Account created. Check your email to confirm it, then sign in.",
        "success"
      );
      return;
    }

    currentUser = result.data.user;

    if (!currentUser) {
      setMessage(message, "Authentication succeeded, but no user was returned.", "error");
      return;
    }

    setSignedInUI(true);

    await loadOrCreateUserProfile();
    await loadTransactions();
    subscribeToTransactionChanges();
    await loadExpenseNotifications();

    setMessage(message, "");
  } catch (error) {
    console.error("Authentication error:", error);
    setMessage(
      message,
      error.message || "Authentication failed. Please try again.",
      "error"
    );
  }
}

/* -------------------- INITIALIZATION -------------------- */

async function initialize() {
  showSetupNotice();

  if (!configured || !supabaseClient) {
    setSignedInUI(false);
    return;
  }

  try {
    const { data, error } = await supabaseClient.auth.getSession();

    if (error) throw error;

    if (data.session) {
      currentUser = data.session.user;
      setSignedInUI(true);

      await loadOrCreateUserProfile();
      await loadTransactions();
      subscribeToTransactionChanges();
      await loadExpenseNotifications();
    } else {
      setSignedInUI(false);
    }
  } catch (error) {
    console.error("Session initialization error:", error);
    setSignedInUI(false);
  }

  supabaseClient.auth.onAuthStateChange((_event, session) => {
    const previousUserId = currentUser?.id;
    const newUserId = session?.user?.id;

    if (previousUserId !== newUserId) {
      unsubscribeFromTransactionChanges();
    }

    currentUser = session ? session.user : null;
    setSignedInUI(Boolean(session));

    if (session && previousUserId !== newUserId) {
      // Run async work after the auth callback completes.
      setTimeout(async () => {
        if (currentUser?.id !== newUserId) return;

        await loadOrCreateUserProfile();
        await loadTransactions();
        subscribeToTransactionChanges();
        await loadExpenseNotifications();
      }, 0);
    } else if (!session) {
      transactions = [];
      renderTransactions();
    }
  });
}

/* -------------------- LOAD EXPENSE NOTIFICATIONS -------------------- */

async function loadExpenseNotifications() {
  if (!supabaseClient || !currentUser) return;

  const status = $("notification-status");
  const notificationList = $("notification-list");

  try {
    const { data, error } = await supabaseClient
      .from("expense_notifications")
      .select("*")
      .eq("user_id", currentUser.id)
      .order("created_at", { ascending: false });

    if (error) throw error;

    const notifications = data || [];
    notificationList.replaceChildren();

    if (notifications.length === 0) {
      const item = document.createElement("li");
      item.textContent = "No notifications yet.";
      notificationList.appendChild(item);
      status.textContent = "No new notifications.";
      return;
    }

    notifications.forEach(notification => {
      const item = document.createElement("li");
      item.textContent =
        notification.message ||
        notification.title ||
        "Expense notification";

      notificationList.appendChild(item);
    });

    status.textContent = `${notifications.length} notification(s) loaded.`;
  } catch (error) {
    console.error("Could not load notifications:", error.message);
    status.textContent = "Could not load notifications: " + error.message;
  }
}

/* -------------------- BUTTON AND FORM LISTENERS -------------------- */

// Sign in: triggered by submitting the auth form.
$("auth-form")?.addEventListener("submit", event => {
  event.preventDefault();

  handleAuth("signin").catch(error => {
    console.error("Sign-in error:", error);
    setMessage(
      $("auth-message"),
      error.message || "Could not sign in.",
      "error"
    );
  });
});

// Create account: the button is type="button" in index.html.
$("signup-btn")?.addEventListener("click", () => {
  if (!$("auth-form").reportValidity()) return;

  handleAuth("signup").catch(error => {
    console.error("Signup error:", error);
    setMessage(
      $("auth-message"),
      error.message || "Could not create account.",
      "error"
    );
  });
});

// Sign out.
$("signout-btn")?.addEventListener("click", async () => {
  if (!supabaseClient) return;

  const { error } = await supabaseClient.auth.signOut();

  if (error) {
    showToast("Sign out failed: " + error.message);
    return;
  }

  currentUser = null;
  transactions = [];
  unsubscribeFromTransactionChanges();
  renderTransactions();
  setSignedInUI(false);
  showToast("You have signed out.");
});

// Add transaction.
$("transaction-form")?.addEventListener("submit", event => {
  addTransaction(event).catch(error => {
    console.error("Transaction submission error:", error);
    showToast(error.message || "Could not save the transaction.");
  });
});

// Search transaction history.
$("search-input")?.addEventListener("input", renderTransactions);

// Reset transaction history.
$("reset-btn")?.addEventListener("click", () => {
  resetHistory().catch(error => {
    console.error("Reset history error:", error);
    showToast(error.message || "Could not reset history.");
  });
});

// Export CSV.
$("export-csv-btn")?.addEventListener("click", exportTransactionsToCSV);

// Refresh notifications.
$("refresh-notifications-btn")?.addEventListener("click", () => {
  loadExpenseNotifications();
});

// Monthly summary.
async function generateMonthlySummary() {
  const button = $("monthly-report-btn");
  const status = $("monthly-report-status");
  const results = $("monthly-report-results");

  if (!supabaseClient || !currentUser) {
    status.textContent = "Please sign in first.";
    return;
  }

  button.disabled = true;
  status.textContent = "Generating monthly summary...";

  try {
    const { data, error } = await supabaseClient.functions.invoke(
      "monthly-expense-summary",
      { body: {} }
    );

    if (error) throw error;

    if (!data || data.error) {
      throw new Error(data?.error || "No summary returned");
    }

    $("report-income").textContent = money(data.totalIncome);
    $("report-expenses").textContent = money(data.totalExpenses);
    $("report-balance").textContent = money(data.netBalance);
    $("report-count").textContent = data.expenseCount;

    const list = $("report-categories");
    list.replaceChildren();

    Object.entries(data.categoryTotals || {}).forEach(([category, amount]) => {
      const item = document.createElement("li");
      item.textContent = `${category}: ${money(amount)}`;
      list.appendChild(item);
    });

    results.classList.remove("hidden");
    status.textContent = `Summary generated for ${data.month}.`;
  } catch (error) {
    status.textContent = `Error: ${error.message}`;
    console.error("Monthly summary error:", error);
  } finally {
    button.disabled = false;
  }
}

$("monthly-report-btn")?.addEventListener("click", generateMonthlySummary);

// Start the application only once.
initialize();

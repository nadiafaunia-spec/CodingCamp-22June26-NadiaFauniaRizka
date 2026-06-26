/* ============================================================
   Expense & Budget Visualizer — app.js
   Vanilla JS | LocalStorage | Chart.js | Dark Mode | Sort | Budget Limit
   ============================================================ */

// ── DOM References ──────────────────────────────────────────
const form          = document.getElementById('transaction-form');
const itemNameInput = document.getElementById('item-name');
const amountInput   = document.getElementById('amount');
const categoryInput = document.getElementById('category');
const balanceEl     = document.getElementById('total-balance');
const listEl        = document.getElementById('transaction-list');
const chartCanvas   = document.getElementById('expense-chart');
const themeToggle   = document.getElementById('theme-toggle');
const sortSelect    = document.getElementById('sort-by');
const budgetInput   = document.getElementById('budget-limit');
const setLimitBtn   = document.getElementById('set-limit-btn');
const limitStatus   = document.getElementById('limit-status');

// ── State ────────────────────────────────────────────────────
let transactions = [];   // [{ id, name, amount, category, date }]
let budgetLimit  = 0;
let chartInstance = null;

// ── LocalStorage Helpers ─────────────────────────────────────
const STORAGE_KEY       = 'ebv_transactions';
const THEME_KEY         = 'ebv_theme';
const BUDGET_KEY        = 'ebv_budget_limit';

function saveToStorage() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
}

function loadFromStorage() {
  const raw = localStorage.getItem(STORAGE_KEY);
  transactions = raw ? JSON.parse(raw) : [];
}

function saveBudget() {
  localStorage.setItem(BUDGET_KEY, budgetLimit);
}

function loadBudget() {
  const raw = localStorage.getItem(BUDGET_KEY);
  budgetLimit = raw ? Number(raw) : 0;
  if (budgetLimit > 0) {
    budgetInput.value = budgetLimit;
  }
}

// ── Formatting ───────────────────────────────────────────────
function formatRupiah(amount) {
  return 'Rp ' + Number(amount).toLocaleString('id-ID');
}

// ── Category Config ──────────────────────────────────────────
const CATEGORY_META = {
  Food:      { emoji: '🍔', color: '#f59e0b', cssClass: 'category-food' },
  Transport: { emoji: '🚌', color: '#10b981', cssClass: 'category-transport' },
  Fun:       { emoji: '🎉', color: '#ec4899', cssClass: 'category-fun' },
};

// ── Sort Transactions ────────────────────────────────────────
function getSorted(list) {
  const order = sortSelect.value;
  const copy  = [...list];
  switch (order) {
    case 'date-asc':    return copy.sort((a, b) => a.date - b.date);
    case 'amount-desc': return copy.sort((a, b) => b.amount - a.amount);
    case 'amount-asc':  return copy.sort((a, b) => a.amount - b.amount);
    case 'category':    return copy.sort((a, b) => a.category.localeCompare(b.category));
    case 'date-desc':
    default:            return copy.sort((a, b) => b.date - a.date);
  }
}

// ── Render Transaction List ──────────────────────────────────
function renderList() {
  listEl.innerHTML = '';

  if (transactions.length === 0) {
    listEl.innerHTML = '<li class="empty-state">Belum ada transaksi.</li>';
    return;
  }

  const sorted = getSorted(transactions);
  sorted.forEach((tx) => {
    const meta = CATEGORY_META[tx.category] || {};
    const li   = document.createElement('li');
    li.className = `transaction-item ${meta.cssClass || ''}`;
    li.dataset.id = tx.id;

    li.innerHTML = `
      <div class="transaction-info">
        <span class="transaction-name">${escapeHtml(tx.name)}</span>
        <span class="transaction-meta">${meta.emoji || ''} ${tx.category} · ${new Date(tx.date).toLocaleDateString('id-ID')}</span>
      </div>
      <div class="transaction-right">
        <span class="transaction-amount">${formatRupiah(tx.amount)}</span>
        <button class="delete-btn" aria-label="Hapus transaksi ${escapeHtml(tx.name)}">Hapus</button>
      </div>
    `;

    listEl.appendChild(li);
  });
}

// Prevent XSS when injecting user-supplied text into innerHTML
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ── Update Balance ────────────────────────────────────────────
function updateBalance() {
  const total = transactions.reduce((sum, tx) => sum + tx.amount, 0);
  balanceEl.textContent = formatRupiah(total);

  // Budget limit highlight
  if (budgetLimit > 0) {
    const exceeded = total > budgetLimit;
    balanceEl.classList.toggle('over-budget', exceeded);
    limitStatus.textContent = exceeded
      ? `⚠️ Melebihi limit! (${formatRupiah(total)} / ${formatRupiah(budgetLimit)})`
      : `✅ Dalam batas (${formatRupiah(total)} / ${formatRupiah(budgetLimit)})`;
    limitStatus.className = exceeded ? 'limit-exceeded' : 'limit-ok';
  } else {
    limitStatus.textContent = '';
    balanceEl.classList.remove('over-budget');
  }
}

// ── Render Pie Chart ─────────────────────────────────────────
function renderChart() {
  const totals = { Food: 0, Transport: 0, Fun: 0 };
  transactions.forEach((tx) => {
    if (totals[tx.category] !== undefined) {
      totals[tx.category] += tx.amount;
    }
  });

  const labels  = Object.keys(totals).filter((k) => totals[k] > 0);
  const data    = labels.map((k) => totals[k]);
  const colors  = labels.map((k) => CATEGORY_META[k]?.color || '#ccc');

  if (chartInstance) {
    chartInstance.destroy();
  }

  if (data.length === 0) {
    return; // Nothing to render
  }

  chartInstance = new Chart(chartCanvas, {
    type: 'pie',
    data: {
      labels,
      datasets: [{
        data,
        backgroundColor: colors,
        borderWidth: 2,
        borderColor: '#fff',
      }],
    },
    options: {
      responsive: true,
      plugins: {
        legend: {
          position: 'bottom',
          labels: { font: { size: 13 }, padding: 16 },
        },
        tooltip: {
          callbacks: {
            label: (ctx) => ` ${ctx.label}: ${formatRupiah(ctx.parsed)}`,
          },
        },
      },
    },
  });
}

// ── Full Re-render ────────────────────────────────────────────
function render() {
  renderList();
  updateBalance();
  renderChart();
}

// ── Add Transaction ───────────────────────────────────────────
form.addEventListener('submit', (e) => {
  e.preventDefault();

  const name     = itemNameInput.value.trim();
  const amount   = parseFloat(amountInput.value);
  const category = categoryInput.value;

  // Validation
  if (!name) {
    alert('Nama item tidak boleh kosong.');
    itemNameInput.focus();
    return;
  }
  if (isNaN(amount) || amount <= 0) {
    alert('Masukkan jumlah yang valid (lebih dari 0).');
    amountInput.focus();
    return;
  }
  if (!category) {
    alert('Pilih kategori terlebih dahulu.');
    categoryInput.focus();
    return;
  }

  const tx = {
    id:       Date.now(),
    name,
    amount,
    category,
    date:     Date.now(),
  };

  transactions.push(tx);
  saveToStorage();
  render();

  // Reset form
  form.reset();
  itemNameInput.focus();
});

// ── Delete Transaction (event delegation) ────────────────────
listEl.addEventListener('click', (e) => {
  if (!e.target.classList.contains('delete-btn')) return;

  const li = e.target.closest('.transaction-item');
  if (!li) return;

  const id = Number(li.dataset.id);
  transactions = transactions.filter((tx) => tx.id !== id);
  saveToStorage();
  render();
});

// ── Sort Change ───────────────────────────────────────────────
sortSelect.addEventListener('change', () => renderList());

// ── Budget Limit ──────────────────────────────────────────────
setLimitBtn.addEventListener('click', () => {
  const val = parseFloat(budgetInput.value);
  if (isNaN(val) || val < 0) {
    alert('Masukkan angka limit yang valid.');
    return;
  }
  budgetLimit = val;
  saveBudget();
  updateBalance();
});

// ── Dark / Light Mode ─────────────────────────────────────────
function applyTheme(theme) {
  document.body.classList.toggle('dark-mode', theme === 'dark');
  themeToggle.textContent = theme === 'dark' ? '☀️ Light Mode' : '🌙 Dark Mode';
}

themeToggle.addEventListener('click', () => {
  const isDark = document.body.classList.contains('dark-mode');
  const next   = isDark ? 'light' : 'dark';
  localStorage.setItem(THEME_KEY, next);
  applyTheme(next);
});

// ── Init ──────────────────────────────────────────────────────
(function init() {
  loadFromStorage();
  loadBudget();
  applyTheme(localStorage.getItem(THEME_KEY) || 'light');
  render();
})();

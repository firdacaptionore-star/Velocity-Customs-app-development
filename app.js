(() => {
  "use strict";
  const SUPABASE_URL = "https://ordsttuxmjqjajnudljh.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_x0u5xWM4glMht1AT4D4HnA_VuX6iaPn";
  const TABLES = [
    "profiles","employees","applicants","duty_records","deposits","bonuses",
    "payrolls","payroll_items","inventory","inventory_logs","transactions",
    "activity_logs","employment_periods","employee_accounts","employee_submissions","vc_settings"
  ];
  const QUICK = ["employees","deposits","duty_records","inventory"];
  const $ = (id) => document.getElementById(id);
  let db, currentTable = null, currentRows = [], currentRole = "unknown", toastTimer;

  function toast(message) {
    const el = $("toast"); el.textContent = message; el.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
  }
  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  }
  function showLogin(message="") {
    $("loginView").classList.remove("hidden"); $("appView").classList.add("hidden"); $("loginError").textContent = message;
  }
  function showApp() { $("loginView").classList.add("hidden"); $("appView").classList.remove("hidden"); }
  function setView(view) {
    $("overviewView").classList.toggle("hidden", view !== "overview");
    $("tablesView").classList.toggle("hidden", view !== "tables");
    $("pageTitle").textContent = view === "overview" ? "Ringkasan" : "Table Explorer";
    document.querySelectorAll(".nav-item").forEach(b => b.classList.toggle("active", b.dataset.view === view));
  }
  async function initSession(session) {
    if (!session) { showLogin(); return; }
    showApp();
    $("userLabel").textContent = session.user.email || "User";
    $("projectUrl").textContent = SUPABASE_URL;
    $("sessionState").textContent = "Login aktif";
    const { data: profile, error } = await db.from("profiles").select("display_name, role").eq("user_id", session.user.id).maybeSingle();
    if (error) console.warn("Profile lookup:", error.message);
    currentRole = profile?.role || "unknown";
    $("roleState").textContent = currentRole === "manager" ? "Manager" : currentRole === "staff" ? "Staff" : "Belum terdeteksi";
    $("userLabel").textContent = profile?.display_name || session.user.email || "User";
    if (currentRole !== "manager") toast("Akses data dibatasi oleh role dan RLS.");
    await loadOverview();
    renderTableList();
  }
  async function loadCount(table) {
    const { count, error } = await db.from(table).select("*", { count:"exact", head:true });
    if (error) return "—";
    return Number(count || 0).toLocaleString("id-ID");
  }
  async function loadOverview() {
    const [employees,deposits,duty,inventory] = await Promise.all(QUICK.map(loadCount));
    const values = [employees,deposits,duty,inventory];
    $("metricGrid").innerHTML = [
      ["Total karyawan",values[0],"employees"],["Data setoran",values[1],"deposits"],
      ["Data duty",values[2],"duty_records"],["Item inventaris",values[3],"inventory"]
    ].map(([label,value,table]) => `<article class="metric"><span>${label}</span><strong>${value}</strong><small>${table}</small></article>`).join("");
    $("quickTables").innerHTML = QUICK.map((t,i) => `<button class="quick-table" data-table="${t}"><b>${t}</b><small>${values[i]} baris · buka tabel →</small></button>`).join("");
  }
  function renderTableList(filter="") {
    const list = TABLES.filter(t => t.includes(filter.toLowerCase()));
    $("tableList").innerHTML = list.map(t => `<button class="table-option ${currentTable===t?"active":""}" data-table="${t}">${t}</button>`).join("");
  }
  async function openTable(table) {
    currentTable = table;
    $("selectedTable").textContent = table;
    $("tableDescription").textContent = "Maksimal 50 baris per tampilan. Mode baca saja.";
    $("refreshTable").disabled = false; $("rowSearch").disabled = false;
    $("rowSearch").value = "";
    renderTableList($("tableSearch").value);
    $("dataArea").innerHTML = `<div class="empty-state"><b>Memuat data...</b></div>`;
    const { data, error } = await db.from(table).select("*").limit(50);
    if (error) {
      currentRows = [];
      $("tableMeta").textContent = "Query ditolak atau tabel tidak dapat dibaca oleh akun ini.";
      $("dataArea").innerHTML = `<div class="empty-state"><b>Gagal memuat tabel</b><small>${escapeHtml(error.message)}</small></div>`;
      return;
    }
    currentRows = data || [];
    $("tableMeta").textContent = `${currentRows.length} baris ditampilkan · limit 50`;
    renderRows();
  }
  function renderRows() {
    const q = $("rowSearch").value.trim().toLowerCase();
    const rows = currentRows.filter(row => !q || JSON.stringify(row).toLowerCase().includes(q));
    if (!rows.length) {
      $("dataArea").innerHTML = `<div class="empty-state"><span>⌕</span><b>Tidak ada data yang cocok</b><small>Data kosong atau pencarian tidak menemukan hasil.</small></div>`;
      return;
    }
    const cols = [...new Set(rows.flatMap(r => Object.keys(r)))];
    const head = cols.map(c => `<th>${escapeHtml(c)}</th>`).join("");
    const body = rows.map(row => `<tr>${cols.map(c => {
      const v = row[c];
      const display = v === null ? "NULL" : typeof v === "object" ? JSON.stringify(v) : String(v);
      return `<td title="${escapeHtml(display)}">${escapeHtml(display)}</td>`;
    }).join("")}</tr>`).join("");
    $("dataArea").innerHTML = `<table class="data-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
    $("tableMeta").textContent = `${rows.length} dari ${currentRows.length} baris ditampilkan · limit 50`;
  }
  async function login(event) {
    event.preventDefault();
    $("loginBtn").disabled = true; $("loginBtn").textContent = "Memproses...";
    $("loginError").textContent = "";
    const { error } = await db.auth.signInWithPassword({email:$("email").value.trim(),password:$("password").value});
    $("loginBtn").disabled = false; $("loginBtn").textContent = "Masuk";
    if (error) $("loginError").textContent = error.message;
  }
  async function signOut() { await db.auth.signOut(); showLogin(); }
  function bindEvents() {
    $("loginForm").addEventListener("submit", login);
    $("signOutBtn").addEventListener("click", signOut);
    $("refreshOverview").addEventListener("click", loadOverview);
    $("refreshTable").addEventListener("click", () => currentTable && openTable(currentTable));
    $("tableSearch").addEventListener("input", e => renderTableList(e.target.value));
    $("rowSearch").addEventListener("input", renderRows);
    document.addEventListener("click", e => {
      const tableBtn = e.target.closest("[data-table]");
      if (tableBtn) { setView("tables"); openTable(tableBtn.dataset.table); }
      const nav = e.target.closest("[data-view]");
      if (nav) setView(nav.dataset.view);
      const goto = e.target.closest("[data-goto]");
      if (goto) setView(goto.dataset.goto);
    });
  }
  async function start() {
    if (!window.supabase) { showLogin("Library Supabase gagal dimuat. Periksa koneksi internet."); return; }
    db = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession:true, autoRefreshToken:true, detectSessionInUrl:true }
    });
    bindEvents();
    const { data:{session} } = await db.auth.getSession();
    await initSession(session);
    db.auth.onAuthStateChange((_event, session) => { setTimeout(() => initSession(session), 0); });
  }
  document.addEventListener("DOMContentLoaded", start);
})();
// The two apps share an origin. Never enumerate localStorage or read unrelated records.
(() => {
  const { path, storage, mode } = document.currentScript.dataset;
  if (location.origin !== "https://okathira-dev.github.io" ||
      ![path, path + "/", path + "/index.html"].includes(location.pathname)) return;

  const destination = document.getElementById("destination");
  const status = document.getElementById("status");
  const warning = document.getElementById("warning");
  const downloads = document.getElementById("downloads");
  const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);

  function warn() {
    warning.hidden = false;
  }

  function offer(title, filename, data) {
    const text = JSON.stringify(data, null, 2);
    const button = document.createElement("button");
    const arrow = document.createElement("span");
    arrow.setAttribute("aria-hidden", "true");
    arrow.textContent = "↓";
    button.append(title, arrow);
    button.addEventListener("click", () => {
      const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
      const link = document.createElement("a");
      link.download = filename + ".json";
      link.href = url;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    });
    const item = document.createElement("li");
    item.append(button);
    downloads.append(item);
    document.getElementById("recovery").hidden = false;
  }

  function read(key, consume) {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return;
      const value = JSON.parse(raw);
      if (isObject(value)) consume(value);
      else warn();
    } catch {
      warn();
    }
  }

  function synth() {
    read("collidoscope-config", data => offer("現在の設定", "collidoscope-config", data));
    read("collidoscope-presets", presets => {
      let number = 0;
      for (const [name, value] of Object.entries(presets)) {
        if (!isObject(value)) {
          warn();
          continue;
        }
        number++;
        offer(`プリセット ${number}「${name}」`, "collidoscope-preset-" + number, value);
      }
    });
  }

  const tool = "encoder-capability-inspector";

  // Opening a nonexistent IDB starts a creation transaction. Always abort that
  // transaction, including when a different tab deleted the DB in the meantime.
  function latestReport() {
    return new Promise((resolve, reject) => {
      let settled = false;
      const timeout = setTimeout(() => finish(reject), 5000);
      function finish(done, value) {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        done(value);
      }

      const request = indexedDB.open(tool);
      let missing = false;
      request.onupgradeneeded = event => {
        missing = event.oldVersion === 0;
        request.transaction.abort();
      };
      request.onerror = () => finish(missing && request.error?.name === "AbortError" ? resolve : reject);
      request.onblocked = () => finish(reject);
      request.onsuccess = () => {
        const db = request.result;
        try {
          if (settled) return;
          if (db.version !== 1 || !db.objectStoreNames.contains("reports")) {
            finish(reject);
            return;
          }
          const tx = db.transaction("reports", "readonly");
          const store = tx.objectStore("reports");
          const item = store.get("latest");
          const count = store.count();
          tx.oncomplete = () => {
            if (count.result === 0) finish(resolve);
            else if (count.result === 1 && isObject(item.result)) finish(resolve, item.result);
            else finish(reject);
          };
          tx.onabort = tx.onerror = () => finish(reject);
        } catch {
          finish(reject);
        } finally {
          db.close();
        }
      };
    });
  }

  function reportFile(record, previous) {
    if (!isObject(record)) return warn();
    const { version, previousCompleted, ...report } = record;
    const file = "encoder-capability-" + (previous ? "previous" : "latest");
    const label = previous ? "直前の完了レポート" : "最新の検査レポート";
    if (version !== 3 || !["complete", "cancelled", "failed"].includes(report.status)) {
      warn();
      offer(label + "（元の形式）", file + "-raw", record);
      return;
    }
    offer(label, file, { tool, reportVersion: version, exportedAt: new Date().toISOString(), report });
  }

  async function inspector() {
    read(tool + "/preferences", data => offer("検査設定", tool + "-preferences", data));
    const latest = await latestReport();
    if (!latest) return;
    reportFile(latest, false);
    if (latest.previousCompleted != null) reportFile(latest.previousCompleted, true);
  }

  async function start() {
    if (storage !== "none") {
      status.hidden = false;
      status.textContent = "このブラウザーの保存データを確認しています…";
      try {
        if (storage === "synth") synth();
        else if (storage === "inspector") await inspector();
        else warn();
      } catch {
        warn();
      }
      if (downloads.childElementCount) {
        status.textContent = "保存データが見つかりました。移転先には自動で引き継がれません。";
        return;
      }
      if (!warning.hidden) {
        status.hidden = true;
        return;
      }
      status.textContent = "このブラウザーに移行対象のデータは見つかりませんでした。";
    }
    if (mode === "auto") location.replace(destination.href);
  }

  void start();
})();

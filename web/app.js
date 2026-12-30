import { ESPLoader, Transport } from "@espressif/esptool-js";

const $ = id => document.getElementById(id);
let port = null;
let reader = null;
let readTask = null;
let flashing = false;
let bridgeToken = "";
let shareText = "";
let session = crypto.randomUUID();
let cloudGeneration = 0;
let releases = [];
let currentJob = null;

function status(text) { $("status").textContent = text; }
function log(text) {
  const view = $("log");
  view.textContent = (view.textContent + text).slice(-200000);
  view.scrollTop = view.scrollHeight;
  if ($("share").checked) shareText = (shareText + text).slice(-8192);
}
function setConnected(value) {
  $("connect").disabled = value || flashing;
  $("disconnect").disabled = !value || flashing;
}
async function openMonitor() {
  await port.open({ baudRate: Number($("baud").value), bufferSize: 65536 });
  reader = port.readable.getReader();
  const currentReader = reader;
  readTask = (async () => {
    const decoder = new TextDecoder();
    try {
      while (true) {
        const { value, done } = await currentReader.read();
        if (done) break;
        log(decoder.decode(value, { stream: true }));
      }
    } catch (error) {
      status(`Monitorfehler: ${error.message}`);
    } finally {
      currentReader.releaseLock();
      if (reader === currentReader) reader = null;
    }
  })();
}
async function closeMonitor() {
  if (reader) {
    await reader.cancel();
    await readTask;
    reader = null;
    readTask = null;
  }
  if (port?.readable || port?.writable) await port.close();
}
async function disconnect() {
  await closeMonitor();
  port = null;
  session = crypto.randomUUID();
  setConnected(false);
  status("Nicht verbunden");
}
$("connect").addEventListener("click", async () => {
  try {
    if (!navigator.serial) throw new Error("Web Serial wird von diesem Browser nicht unterstützt.");
    port = await navigator.serial.requestPort();
    session = crypto.randomUUID();
    await openMonitor();
    setConnected(true);
    status("Sticky verbunden");
  } catch (error) {
    port = null;
    setConnected(false);
    status(`Verbindung fehlgeschlagen: ${error.message}`);
  }
});
$("disconnect").addEventListener("click", () => disconnect().catch(error => status(`Trennen fehlgeschlagen: ${error.message}`)));
if (navigator.serial) navigator.serial.addEventListener("disconnect", event => {
  if (event.target === port) {
    port = null;
    reader = null;
    session = crypto.randomUUID();
    setConnected(false);
    status("USB-Verbindung unterbrochen");
  }
});

async function loadReleases() {
  $("releases").textContent = "Lade Releases ...";
  const response = await fetch("/api/catalog");
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || `HTTP ${response.status}`);
  releases = body;
  $("releases").textContent = "";
  if (!releases.length) $("releases").textContent = "Keine freigegebenen Releases gefunden.";
  for (const asset of releases) {
    const container = document.createElement("div");
    container.className = "release";
    const title = document.createElement("p");
    title.textContent = `${asset.repository} / ${asset.release}${asset.prerelease ? " (Vorabversion)" : ""} / ${asset.name}`;
    const description = document.createElement("p");
    description.textContent = asset.approved ? `Geprüft, Offset 0x${asset.offset.toString(16)}, ${asset.size} Bytes` : "Nicht geprüft – Flashen gesperrt";
    const button = document.createElement("button");
    button.textContent = "Flashen";
    button.disabled = !asset.approved;
    button.addEventListener("click", () => localFlash(asset.id).catch(error => status(`Flashen fehlgeschlagen: ${error.message}`)));
    container.append(title, description, button);
    $("releases").append(container);
  }
}
$("refresh").addEventListener("click", () => loadReleases().catch(error => { $("releases").textContent = `Releases konnten nicht geladen werden: ${error.message}`; }));

async function api(data) {
  const response = await fetch("/api/bridge", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${bridgeToken}` },
    body: JSON.stringify({ ...data, session })
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || `HTTP ${response.status}`);
  return body;
}
async function flash(id) {
  if (!port || flashing) throw new Error("Kein Gerät verfügbar oder Flashen bereits aktiv.");
  const asset = releases.find(item => item.id === id && item.approved);
  if (!asset || !asset.digest?.startsWith("sha256:")) throw new Error("Image oder Prüfsumme ist nicht freigegeben.");
  flashing = true;
  setConnected(true);
  let transport;
  try {
    status("Firmware wird geladen und geprüft ...");
    const response = await fetch(`/api/asset?id=${encodeURIComponent(id)}`);
    if (!response.ok) throw new Error(`Download fehlgeschlagen: HTTP ${response.status}`);
    const stream = response.body.getReader();
    const chunks = [];
    let length = 0;
    while (true) {
      const { value, done } = await stream.read();
      if (done) break;
      length += value.length;
      if (length > asset.size) { await stream.cancel(); throw new Error("Datei ist größer als erwartet."); }
      chunks.push(value);
    }
    const data = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) { data.set(chunk, offset); offset += chunk.length; }
    if (data.length !== asset.size) throw new Error("Dateigröße stimmt nicht.");
    const digest = [...new Uint8Array(await crypto.subtle.digest("SHA-256", data))].map(byte => byte.toString(16).padStart(2, "0")).join("");
    if (`sha256:${digest}` !== asset.digest) throw new Error("Prüfsumme stimmt nicht.");
    await closeMonitor();
    transport = new Transport(port, true);
    const terminal = { clean() {}, write: log, writeLine: text => log(`${text}\n`) };
    const loader = new ESPLoader({ transport, baudrate: 460800, terminal });
    const chip = await loader.main();
    if (!chip.toUpperCase().replace(/[- ]/g, "").startsWith("ESP32S3")) throw new Error(`Falscher Chip: ${chip}`);
    if (loader.secureDownloadMode) throw new Error("Secure Download Mode wird nicht unterstützt.");
    const flashSize = await loader.detectFlashSize();
    if (flashSize !== "32MB") throw new Error(`Unerwartete oder nicht erkannte Flash-Größe: ${flashSize || "unbekannt"}`);
    await loader.writeFlash({
      fileArray: [{ data, address: asset.offset }],
      flashMode: "keep", flashFreq: "keep", flashSize: "keep", eraseAll: false, compress: true,
      reportProgress: (_file, written, total) => status(`Flashen: ${Math.floor(written / total * 100)} %`)
    });
    await loader.after("hard_reset");
    status("Flashen abgeschlossen");
  } finally {
    try { if (transport) await transport.disconnect(); }
    finally {
      flashing = false;
      if (port) {
        try { await openMonitor(); }
        catch (error) { status(`Monitor konnte nicht erneut geöffnet werden: ${error.message}`); }
      }
      setConnected(!!port);
    }
  }
}
function confirmFlash(id) {
  return confirm(`Firmware ${id} auf das verbundene Gerät flashen?\n\nDabei können Firmware, Partitionen und persönliche Daten überschrieben werden.`);
}
async function localFlash(id) {
  if (confirmFlash(id)) await flash(id);
}

async function handleJob(job) {
  if (!job || !port || flashing || currentJob) return;
  if (!releases.length) await loadReleases();
  if (!releases.some(item => item.id === job.asset && item.approved)) throw new Error("Angefordertes Image ist nicht freigegeben.");
  currentJob = job;
  $("flash-request").textContent = `Angeforderte Firmware: ${job.asset}`;
  $("flash-dialog").showModal();
}
async function respondToJob(approve) {
  const job = currentJob;
  if (!job) return;
  currentJob = null;
  $("flash-dialog").close();
  if (!approve) {
    await api({ type: "finish", id: job.id, state: "rejected" });
    return;
  }
  const started = await api({ type: "start", id: job.id });
  try {
    if (started.asset !== job.asset) throw new Error("Die bestätigte Firmware stimmt nicht mit dem Auftrag überein.");
    await flash(started.asset);
    await api({ type: "finish", id: job.id, state: "completed" });
  } catch (error) {
    status(`Flashen fehlgeschlagen: ${error.message}`);
    await api({ type: "finish", id: job.id, state: "failed", message: error.message });
  }
}
$("approve-flash").addEventListener("click", () => respondToJob(true).catch(error => status(`Anfrage fehlgeschlagen: ${error.message}`)));
$("reject-flash").addEventListener("click", () => respondToJob(false).catch(error => status(`Anfrage fehlgeschlagen: ${error.message}`)));
$("flash-dialog").addEventListener("cancel", event => {
  event.preventDefault();
  respondToJob(false).catch(error => status(`Anfrage fehlgeschlagen: ${error.message}`));
});
async function poll(generation) {
  while (bridgeToken && generation === cloudGeneration) {
    try {
      const text = shareText.slice(0, 1500);
      shareText = shareText.slice(text.length);
      const response = await api({ type: "heartbeat", connected: !!port, share: $("share").checked, text });
      $("cloud-status").textContent = "Cloud verbunden";
      await handleJob(response.job);
    } catch (error) {
      $("cloud-status").textContent = `Cloud-Verbindung fehlgeschlagen: ${error.message}`;
      bridgeToken = "";
      $("share").checked = false;
      $("share").disabled = true;
      $("cloud").disabled = false;
      $("cloud-stop").disabled = true;
      break;
    }
    await new Promise(resolve => setTimeout(resolve, 1500));
  }
}
$("cloud").addEventListener("click", () => {
  if ($("token").value.length < 32) { $("cloud-status").textContent = "Browser-Schlüssel fehlt oder ist zu kurz."; return; }
  bridgeToken = $("token").value;
  $("token").value = "";
  $("cloud").disabled = true;
  $("cloud-stop").disabled = false;
  $("share").disabled = false;
  poll(++cloudGeneration);
});
$("cloud-stop").addEventListener("click", async () => {
  if (currentJob) {
    currentJob = null;
    $("flash-dialog").close();
  }
  $("share").checked = false;
  shareText = "";
  try { await api({ type: "heartbeat", connected: false, share: false, text: "" }); }
  catch (error) { $("cloud-status").textContent = `Cloud-Trennung: ${error.message}`; }
  bridgeToken = "";
  cloudGeneration++;
  $("share").disabled = true;
  $("cloud").disabled = false;
  $("cloud-stop").disabled = true;
  $("cloud-status").textContent = "Nicht verbunden";
});
$("share").addEventListener("change", () => { if (!$("share").checked) shareText = ""; });

const $ = id => document.getElementById(id);
let kind = "image";
let selectedFile = null;
let previewUrl = null;

const accept = {
  image: { mime: ["image/jpeg","image/png","image/webp","image/gif"], ext: "JPG · JPEG · PNG · WEBP · GIF", max: 10 * 1024 * 1024 },
  audio: { mime: ["audio/mpeg","audio/mp3","audio/wav","audio/x-wav","audio/ogg","audio/mp4","audio/aac","audio/flac"], ext: "MP3 · WAV · OGG · M4A · AAC · FLAC", max: 20 * 1024 * 1024 }
};

function setKind(next) {
  kind = next;
  document.querySelectorAll(".tab").forEach(b => b.classList.toggle("active", b.dataset.kind === kind));
  $("dropTitle").textContent = kind === "image" ? "Drop your image here" : "Drop your audio here";
  $("dropHint").textContent = "atau klik untuk memilih file dari perangkat";
  $("formats").textContent = accept[kind].ext + (kind === "image" ? " · Maks. 10 MB" : " · Maks. 20 MB");
  $("fileInput").accept = kind === "image" ? "image/jpeg,image/png,image/webp,image/gif" : "audio/mpeg,audio/wav,audio/ogg,audio/mp4,audio/aac,audio/flac";
  clearFile();
}
document.querySelectorAll(".tab").forEach(b => b.addEventListener("click", () => setKind(b.dataset.kind)));
$("chooseBtn").addEventListener("click", e => { e.stopPropagation(); $("fileInput").click(); });
$("dropzone").addEventListener("click", () => $("fileInput").click());
$("dropzone").addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") $("fileInput").click(); });
$("fileInput").addEventListener("change", e => chooseFile(e.target.files[0]));
["dragenter","dragover"].forEach(evt => $("dropzone").addEventListener(evt, e => { e.preventDefault(); $("dropzone").classList.add("drag"); }));
["dragleave","drop"].forEach(evt => $("dropzone").addEventListener(evt, e => { e.preventDefault(); $("dropzone").classList.remove("drag"); }));
$("dropzone").addEventListener("drop", e => chooseFile(e.dataTransfer.files[0]));
$("removeFile").addEventListener("click", clearFile);
$("uploadBtn").addEventListener("click", uploadFile);
$("copyBtn").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText($("resultUrl").value); $("copyBtn").textContent = "COPIED ✓"; }
  catch { $("resultUrl").select(); document.execCommand("copy"); $("copyBtn").textContent = "COPIED ✓"; }
  setTimeout(() => $("copyBtn").textContent = "COPY", 1800);
});
$("uploadAnother").addEventListener("click", () => { $("result").hidden = true; clearFile(); });

function chooseFile(file) {
  if (!file) return;
  const rule = accept[kind];
  if (!rule.mime.includes(file.type)) return showError("Format file tidak sesuai dengan kategori yang dipilih.");
  if (file.size > rule.max) return showError(`Ukuran file melebihi batas ${kind === "image" ? "10" : "20"} MB.`);
  selectedFile = file;
  $("dropzone").hidden = true;
  $("result").hidden = true;
  $("filePreview").hidden = false;
  $("fileName").textContent = file.name;
  $("fileSize").textContent = formatSize(file.size);
  $("fileSymbol").textContent = kind === "image" ? "▧" : "♫";
  $("imagePreview").hidden = true;
  $("audioPreview").hidden = true;
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = URL.createObjectURL(file);
  if (kind === "image") { $("imagePreview").src = previewUrl; $("imagePreview").hidden = false; }
  else { $("audioPreview").src = previewUrl; $("audioPreview").hidden = false; }
  $("progressBar").style.width = "0%";
  $("progressText").textContent = "Siap diunggah";
  $("progressPercent").textContent = "0%";
  $("uploadBtn").disabled = false;
  $("notice").textContent = "Pastikan kamu memiliki hak untuk membagikan file yang diunggah.";
}
function clearFile() {
  selectedFile = null;
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = null;
  $("fileInput").value = "";
  $("filePreview").hidden = true;
  $("dropzone").hidden = false;
  $("imagePreview").src = "";
  $("audioPreview").src = "";
  $("progressBar").style.width = "0%";
}
function formatSize(n) { return n < 1024*1024 ? `${(n/1024).toFixed(1)} KB` : `${(n/1024/1024).toFixed(2)} MB`; }
function showError(msg) { $("notice").textContent = "⚠ " + msg; $("notice").style.color = "#ff9eb5"; }

async function uploadFile() {
  if (!selectedFile) return;
  const button = $("uploadBtn");
  button.disabled = true;
  button.textContent = "MENYIAPKAN UPLOAD...";
  $("progressText").textContent = "Meminta tanda tangan upload";
  try {
    const signRes = await fetch("/api/sign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind })
    });
    const signed = await signRes.json();
    if (!signRes.ok || !signed.success) throw new Error(signed.error || "Gagal membuat signature.");

    const form = new FormData();
    form.append("file", selectedFile);
    form.append("api_key", signed.apiKey);
    form.append("timestamp", signed.timestamp);
    form.append("folder", signed.folder);
    form.append("public_id", signed.public_id);
    form.append("signature", signed.signature);

    const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(signed.cloudName)}/${signed.resourceType}/upload`;
    const result = await new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", endpoint);
      xhr.upload.onprogress = e => {
        if (e.lengthComputable) {
          const p = Math.round(e.loaded / e.total * 100);
          $("progressBar").style.width = p + "%";
          $("progressPercent").textContent = p + "%";
          $("progressText").textContent = "Mengunggah file...";
        }
      };
      xhr.onload = () => {
        let data = {};
        try { data = JSON.parse(xhr.responseText); } catch {}
        if (xhr.status >= 200 && xhr.status < 300) resolve(data);
        else reject(new Error(data.error?.message || "Upload gagal. Periksa konfigurasi Cloudinary."));
      };
      xhr.onerror = () => reject(new Error("Koneksi upload terputus."));
      xhr.send(form);
    });

    $("progressBar").style.width = "100%";
    $("progressPercent").textContent = "100%";
    $("progressText").textContent = "Selesai";
    $("resultUrl").value = result.secure_url;
    $("openUrl").href = result.secure_url;
    $("result").hidden = false;
    $("filePreview").hidden = true;
    $("notice").textContent = "Simpan URL ini. Siapa pun yang memiliki URL publik dapat mengakses file tersebut.";
    $("notice").style.color = "#9b94ad";
  } catch (err) {
    showError(err.message || "Terjadi kesalahan saat upload.");
    button.disabled = false;
    button.innerHTML = 'COBA LAGI <span>↗</span>';
    return;
  }
  button.textContent = "UPLOAD SELESAI";
}

(function () {
  function formatBytes(value) {
    if (!Number.isFinite(value) || value <= 0) return "--";
    if (value < 1024) return value + " B";
    if (value < 1024 * 1024) return (value / 1024).toFixed(1) + " KB";
    return (value / (1024 * 1024)).toFixed(2) + " MB";
  }

  function fileStem(filename) {
    return filename.replace(/\.[^/.]+$/, "").replace(/[^a-z0-9_-]+/gi, "-") || "zeltry-image";
  }

  function loadImage(file) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith("image/")) {
        reject(new Error("Choose an image file."));
        return;
      }
      const url = URL.createObjectURL(file);
      const image = new Image();
      image.onload = () => resolve({ image, url, file });
      image.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("This image could not be opened."));
      };
      image.src = url;
    });
  }

  function canvasBlob(canvas, type, quality) {
    return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
  }

  function downloadBlob(blob, filename) {
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function attachDropzone(zone, input, onFile) {
    ["dragenter", "dragover"].forEach((name) => zone.addEventListener(name, (event) => {
      event.preventDefault();
      zone.classList.add("is-dragging");
    }));
    ["dragleave", "drop"].forEach((name) => zone.addEventListener(name, (event) => {
      event.preventDefault();
      zone.classList.remove("is-dragging");
    }));
    zone.addEventListener("drop", (event) => onFile(event.dataTransfer.files[0]));
    input.addEventListener("change", () => onFile(input.files[0]));
  }

  document.querySelectorAll("[data-compressor]").forEach((root) => {
    const input = root.querySelector("[data-file]");
    const zone = root.querySelector("[data-dropzone]");
    const preview = root.querySelector("[data-preview]");
    const quality = root.querySelector("[data-quality]");
    const qualityValue = root.querySelector("[data-quality-value]");
    const format = root.querySelector("[data-format]");
    const sourceMetric = root.querySelector("[data-source-size]");
    const outputMetric = root.querySelector("[data-output-size]");
    const download = root.querySelector("[data-download]");
    const status = root.querySelector("[data-status]");
    let selected = null;
    let result = null;

    function syncQualityControl() {
      const lossless = format.value === "image/png";
      quality.disabled = lossless;
      qualityValue.textContent = lossless ? "Lossless" : quality.value + "%";
    }

    let fileSequence = 0;
  let renderSequence = 0;
  async function render() {
    const snapshot = selected;
    if (!snapshot) return;
    const sequence = ++renderSequence;
    result = null;
    download.disabled = true;
    outputMetric.textContent = "--";
    status.textContent = "Processing";
    try {
      const canvas = document.createElement("canvas");
      canvas.width = snapshot.image.naturalWidth;
      canvas.height = snapshot.image.naturalHeight;
      canvas.getContext("2d").drawImage(snapshot.image, 0, 0);
      const mime = format.value;
      const q = Number(quality.value) / 100;
      const blob = await canvasBlob(canvas, mime, q);
      if (sequence !== renderSequence || selected !== snapshot) return;
      if (!blob || blob.type !== mime) throw new Error("This format is not supported. Choose JPG or PNG.");
      result = blob;
      sourceMetric.textContent = formatBytes(snapshot.file.size);
      outputMetric.textContent = formatBytes(blob.size);
      status.textContent = blob.size > snapshot.file.size ? "Larger than original" : "Ready";
      download.disabled = false;
    } catch (error) {
      if (sequence !== renderSequence || selected !== snapshot) return;
      status.textContent = error.message || "Could not process image.";
    }
  }
  attachDropzone(zone, input, async (file) => {
    if (!file) return;
    const sequence = ++fileSequence;
    ++renderSequence;
    result = null;
    download.disabled = true;
    if (selected) URL.revokeObjectURL(selected.url);
    selected = null;
    preview.removeAttribute("src");
    zone.classList.remove("has-image");
    sourceMetric.textContent = "--";
    outputMetric.textContent = "--";
    status.textContent = "Loading";
    input.value = "";
    try {
      const loaded = await loadImage(file);
      if (sequence !== fileSequence) { URL.revokeObjectURL(loaded.url); return; }
      selected = loaded;
      preview.src = loaded.url;
      zone.classList.add("has-image");
      await render();
    } catch (error) {
      if (sequence === fileSequence) status.textContent = error.message || "Could not open image.";
    }
  });

  quality.addEventListener("input", () => {
      qualityValue.textContent = quality.value + "%";
      render();
    });
    format.addEventListener("change", () => {
      syncQualityControl();
      render();
    });
    download.addEventListener("click", () => {
      if (!result || !selected) return;
      const ext = format.value.split("/")[1].replace("jpeg", "jpg");
      downloadBlob(result, fileStem(selected.file.name) + "-compressed." + ext);
    });
    syncQualityControl();
  });

  const resizer = document.querySelector("[data-resizer]");
  if (resizer) {
    const input = resizer.querySelector("[data-file]");
    const zone = resizer.querySelector("[data-dropzone]");
    const preview = resizer.querySelector("[data-preview]");
    const width = resizer.querySelector("input[data-width]");
    const height = resizer.querySelector("input[data-height]");
    const format = resizer.querySelector("[data-format]");
    const quality = resizer.querySelector("[data-quality]");
    const qualityValue = resizer.querySelector("[data-quality-value]");
    const dimensions = resizer.querySelector("[data-output-size]");
    const download = resizer.querySelector("[data-download]");
    let selected = null;
    let aspect = 1;

    function syncQualityControl() {
      const lossless = format.value === "image/png";
      quality.disabled = lossless;
      qualityValue.textContent = lossless ? "Lossless" : quality.value + "%";
    }

    function updateDimensionText() {
      dimensions.textContent = width.value + " x " + height.value + " px";
    }

    attachDropzone(zone, input, async (file) => {
      try {
        if (selected) URL.revokeObjectURL(selected.url);
        selected = await loadImage(file);
        aspect = selected.image.naturalWidth / selected.image.naturalHeight;
        width.value = selected.image.naturalWidth;
        height.value = selected.image.naturalHeight;
        preview.src = selected.url;
        zone.classList.add("has-image");
        updateDimensionText();
        download.disabled = false;
      } catch (error) {
        dimensions.textContent = error.message;
      }
    });

    resizer.querySelectorAll("[data-preset]").forEach((button) => button.addEventListener("click", () => {
      resizer.querySelectorAll("[data-preset]").forEach((item) => item.classList.remove("is-selected"));
      button.classList.add("is-selected");
      width.value = button.dataset.width;
      height.value = button.dataset.height;
      updateDimensionText();
    }));
    width.addEventListener("input", () => {
      if (selected && resizer.querySelector("[data-lock]").checked) height.value = Math.round(Number(width.value) / aspect);
      updateDimensionText();
    });
    height.addEventListener("input", updateDimensionText);
    quality.addEventListener("input", () => {
      qualityValue.textContent = quality.value + "%";
    });
    format.addEventListener("change", () => { syncQualityControl(); updateDimensionText(); });
    download.addEventListener("click", async () => {
      if (!selected) return;
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Number(width.value));
      canvas.height = Math.max(1, Number(height.value));
      canvas.getContext("2d").drawImage(selected.image, 0, 0, canvas.width, canvas.height);
      const source = selected;
      const outputFormat = format.value;
      const outputWidth = width.value;
      const outputHeight = height.value;
      const outputQuality = quality.value;
      const blob = await canvasBlob(canvas, outputFormat, Number(outputQuality) / 100);
      if (selected !== source || format.value !== outputFormat || width.value !== outputWidth || height.value !== outputHeight || quality.value !== outputQuality) return;
      if (!blob || blob.type !== outputFormat) { dimensions.textContent = "Could not export this format. Try JPG or PNG."; return; }
      const ext = format.value.split("/")[1].replace("jpeg", "jpg");
      downloadBlob(blob, fileStem(selected.file.name) + "-" + canvas.width + "x" + canvas.height + "." + ext);
    });
    syncQualityControl();
  }

  const extractor = document.querySelector("[data-palette]");
  if (extractor) {
    const input = extractor.querySelector("[data-file]");
    const zone = extractor.querySelector("[data-dropzone]");
    const preview = extractor.querySelector("[data-preview]");
    const output = extractor.querySelector("[data-swatches]");
    const status = extractor.querySelector("[data-status]");

    function hex(value) {
      return "#" + value.map((channel) => channel.toString(16).padStart(2, "0")).join("").toUpperCase();
    }

    function extractColors(image) {
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 160 / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      const groups = new Map();
      for (let i = 0; i < data.length; i += 20) {
        if (data[i + 3] < 100) continue;
        const color = [data[i], data[i + 1], data[i + 2]].map((value) => Math.min(255, Math.round(value / 32) * 32));
        const key = color.join(",");
        groups.set(key, (groups.get(key) || 0) + 1);
      }
      return Array.from(groups.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([key]) => {
        return key.split(",").map(Number);
      });
    }

    function paint(colors) {
      output.innerHTML = "";
      colors.forEach((color) => {
        const code = hex(color);
        const button = document.createElement("button");
        button.className = "swatch";
        button.type = "button";
        button.setAttribute("aria-label", "Copy color " + code);
        button.innerHTML = '<span class="swatch-color" style="background:' + code + '"></span><span class="swatch-code">' + code + "</span>";
        button.addEventListener("click", async () => {
          try {
            await navigator.clipboard.writeText(code);
            status.textContent = code + " copied";
          } catch (_) {
            status.textContent = "Color: " + code;
          }
        });
        output.appendChild(button);
      });
    }

    attachDropzone(zone, input, async (file) => {
      try {
        const selected = await loadImage(file);
        preview.src = selected.url;
        zone.classList.add("has-image");
        paint(extractColors(selected.image));
        status.textContent = "Click a color to copy";
      } catch (error) {
        status.textContent = error.message;
      }
    });
  }
})();

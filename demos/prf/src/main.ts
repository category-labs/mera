import "@fontsource-variable/jetbrains-mono";
import { reportHeightWhenEmbedded } from "./embed";
import type { ModelInputs, ModelResult } from "./model";
import { DEFAULT_INPUTS, deriveModel } from "./model";
import "./styles.css";

function requiredElement<T extends HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) {
    throw new Error(`Missing ${selector}`);
  }
  return element;
}

const inputs = {
  rpId: requiredElement<HTMLInputElement>("#in-rp-id"),
  salt: requiredElement<HTMLInputElement>("#in-salt"),
  passkey: requiredElement<HTMLSelectElement>("#in-passkey"),
};
const entropyElement = requiredElement<HTMLOutputElement>("#entropy");
const mnemonicElement = requiredElement<HTMLOListElement>("#mnemonic");
const evmAddressElement = requiredElement<HTMLOutputElement>("#evm-address");
const solanaAddressElement =
  requiredElement<HTMLOutputElement>("#solana-address");
const fingerprintCanvas = requiredElement<HTMLCanvasElement>("#fingerprint");
const errorElement = requiredElement<HTMLParagraphElement>("#error");

const byteElements: HTMLSpanElement[] = [];
for (let rowIndex = 0; rowIndex < 4; rowIndex += 1) {
  const row = document.createElement("span");
  row.className = "byte-row";

  const offset = document.createElement("span");
  offset.className = "byte-offset";
  offset.textContent = (rowIndex * 8).toString(16).padStart(2, "0");
  row.appendChild(offset);

  for (let columnIndex = 0; columnIndex < 8; columnIndex += 1) {
    const byte = document.createElement("span");
    byte.className = "byte";
    row.appendChild(byte);
    byteElements.push(byte);
  }

  entropyElement.appendChild(row);
}

const mnemonicWords = Array.from({ length: 24 }, (_, index) => {
  const item = document.createElement("li");

  const number = document.createElement("span");
  number.className = "word-number";
  number.textContent = String(index + 1).padStart(2, "0");

  const word = document.createElement("span");
  word.className = "word";

  item.append(number, word);
  mnemonicElement.appendChild(item);
  return word;
});

let previous: ModelResult | null = null;
let scheduled = false;

function readInputs(): ModelInputs {
  return {
    rpId: inputs.rpId.value,
    salt: inputs.salt.value,
    passkey: inputs.passkey.value,
  };
}

function setInputs(values: ModelInputs): void {
  inputs.rpId.value = values.rpId;
  inputs.salt.value = values.salt;
  inputs.passkey.value = values.passkey;
}

function animateChange(element: HTMLElement): void {
  element.classList.remove("changed");
  void element.offsetWidth;
  element.classList.add("changed");
}

function setAnimatedText(element: HTMLElement, value: string): void {
  if (element.textContent === value) {
    return;
  }
  element.textContent = value;
  if (previous) {
    animateChange(element);
  }
}

// The compact layout puts the fingerprint beside the byte matrix as a swatch.
// Each size gets its own draw so the cells land on whole pixels either way.
const compactLayout = window.matchMedia("(max-width: 760px)");

function drawFingerprint(fingerprint: Uint8Array): void {
  const context = fingerprintCanvas.getContext("2d");
  if (!context) {
    throw new Error("Canvas is unavailable");
  }

  const size = compactLayout.matches ? 32 : 112;
  const scale = Math.min(window.devicePixelRatio || 1, 3);
  const gridSize = 7;
  const padding = size * 0.12;
  const cellSize = (size - padding * 2) / gridSize;
  const color = getComputedStyle(document.documentElement)
    .getPropertyValue("--accent")
    .trim();

  fingerprintCanvas.width = size * scale;
  fingerprintCanvas.height = size * scale;
  fingerprintCanvas.style.width = `${size}px`;
  fingerprintCanvas.style.height = `${size}px`;
  context.setTransform(scale, 0, 0, scale, 0, 0);
  context.clearRect(0, 0, size, size);
  context.imageSmoothingEnabled = false;
  context.fillStyle = color || "#f50";

  for (let column = 0; column < gridSize; column += 1) {
    const sourceColumn = column < 4 ? column : 6 - column;
    for (let row = 0; row < gridSize; row += 1) {
      if (fingerprint[1 + sourceColumn * gridSize + row] >= 128) {
        context.fillRect(
          Math.round(padding + column * cellSize),
          Math.round(padding + row * cellSize),
          Math.ceil(cellSize),
          Math.ceil(cellSize)
        );
      }
    }
  }
}

function isInputField(value: string | undefined): value is keyof ModelInputs {
  return value !== undefined && Object.hasOwn(inputs, value);
}

const chipControls: Array<{
  field: keyof ModelInputs;
  chip: HTMLButtonElement;
}> = [];
for (const group of document.querySelectorAll<HTMLElement>(".chips")) {
  const { field } = group.dataset;
  if (!isInputField(field)) {
    continue;
  }
  for (const chip of group.querySelectorAll<HTMLButtonElement>(".chip")) {
    chipControls.push({ field, chip });
  }
}

function syncChips(values: ModelInputs): void {
  for (const { field, chip } of chipControls) {
    chip.dataset.active = String(chip.dataset.value === values[field]);
  }
}

function render(values: ModelInputs): void {
  try {
    const result = deriveModel(values);

    for (const [index, element] of byteElements.entries()) {
      setAnimatedText(
        element,
        result.entropyHex.slice(index * 2, index * 2 + 2)
      );
    }

    const words = result.mnemonic.split(" ");
    for (const [index, element] of mnemonicWords.entries()) {
      setAnimatedText(element, words[index] ?? "");
    }
    setAnimatedText(evmAddressElement, result.evmAddress);
    setAnimatedText(solanaAddressElement, result.solanaAddress);
    if (previous?.fingerprintHex !== result.fingerprintHex) {
      drawFingerprint(result.fingerprint);
      if (previous) {
        animateChange(fingerprintCanvas);
      }
    }

    previous = result;
    errorElement.hidden = true;
    errorElement.textContent = "";
  } catch (error) {
    errorElement.textContent =
      error instanceof Error ? error.message : "Unable to derive account data";
    errorElement.hidden = false;
  }
}

function update(): void {
  const values = readInputs();
  render(values);
  syncChips(values);
}

function scheduleUpdate(): void {
  if (scheduled) {
    return;
  }
  scheduled = true;
  window.requestAnimationFrame(() => {
    scheduled = false;
    update();
  });
}

for (const input of Object.values(inputs)) {
  input.addEventListener("input", scheduleUpdate);
}

for (const { field, chip } of chipControls) {
  chip.addEventListener("click", () => {
    inputs[field].value = chip.dataset.value ?? "";
    scheduleUpdate();
  });
}

compactLayout.addEventListener("change", () => {
  if (previous) {
    drawFingerprint(previous.fingerprint);
  }
});

reportHeightWhenEmbedded();
setInputs(DEFAULT_INPUTS);
update();

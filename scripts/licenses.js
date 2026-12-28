import { copyFile, mkdir } from "node:fs/promises";

await mkdir("public/licenses", { recursive: true });
for (const [source, destination] of [
  ["node_modules/@espressif/esptool-js/LICENSE", "esptool-js.txt"],
  ["node_modules/pako/LICENSE", "pako.txt"],
  ["node_modules/atob-lite/LICENSE.md", "atob-lite.txt"],
  ["node_modules/esp-flasher-stub/LICENSE-APACHE", "esp-flasher-stub-apache.txt"],
  ["node_modules/esp-flasher-stub/LICENSE-MIT", "esp-flasher-stub-mit.txt"]
]) await copyFile(source, `public/licenses/${destination}`);

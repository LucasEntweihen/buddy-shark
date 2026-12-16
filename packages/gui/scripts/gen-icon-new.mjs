import sharp from "sharp";
import fs from "fs";
import path from "path";

const svgFile = "resources/clean-icon.svg";
const outDir = "resources";
fs.mkdirSync(outDir, { recursive: true });

const sizes = [16, 32, 48, 64, 128, 256, 512, 1024];

(async () => {
  for (const s of sizes) {
    await sharp(svgFile)
      .resize(s, s, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toFile(path.join(outDir, `icon-${s}.png`));
  }
  await sharp(svgFile)
    .resize(1024, 1024, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toFile(path.join(outDir, "icon.png"));
  // ICO - multi resolution
  const icoBuffers = [];
  for (const s of [16, 32, 48, 64, 128, 256]) {
    icoBuffers.push(await sharp(svgFile).resize(s, s, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer());
  }
  // Write ICO manually
  const icoDir = Buffer.alloc(6);
  icoDir.writeUInt16LE(0, 0); // reserved
  icoDir.writeUInt16LE(1, 2); // type = 1 (icon)
  icoDir.writeUInt16LE(icoBuffers.length, 4); // count
  let offset = 6 + icoBuffers.length * 16;
  const icoEntries = [];
  for (let i = 0; i < icoBuffers.length; i++) {
    const b = icoBuffers[i];
    const dim = s => s === 256 ? 0 : s;
    const sizesArr = [16, 32, 48, 64, 128, 256];
    const w = sizesArr[i];
    const h = sizesArr[i];
    const entry = Buffer.alloc(16);
    entry[0] = w >= 256 ? 0 : w;
    entry[1] = h >= 256 ? 0 : h;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(32, 6); // bit depth
    entry.writeUInt16LE(0, 8); // planes
    entry.writeUInt32LE(b.length, 12);
    entry.writeUInt32LE(offset, 4);
    icoEntries.push(entry);
    offset += b.length;
  }
  const ico = Buffer.concat([icoDir, ...icoEntries, ...icoBuffers]);
  fs.writeFileSync(path.join(outDir, "icon.ico"), ico);
  console.log("ICONS GENERATED OK");
})();

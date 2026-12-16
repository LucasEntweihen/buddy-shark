import sharp from "sharp";
import fs from "fs";
import path from "path";

const svgFile = "resources/clean-icon.svg";
const outDir = "resources";

const ICNS_CHUNKS = [["icp4",16],["icp5",32],["icp6",64],["ic07",128],["ic08",256],["ic09",512],["ic10",1024]];

(async () => {
  const chunks = [];
  for (const [type, size] of ICNS_CHUNKS) {
    const data = await sharp(svgFile)
      .resize(size, size, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();
    const header = Buffer.alloc(8);
    header.write(type, 0, 4, "ascii");
    header.writeUInt32BE(8 + data.length, 4);
    chunks.push(Buffer.concat([header, data]));
  }
  fs.writeFileSync(path.join(outDir, "icon.icns"), Buffer.concat(chunks));
  console.log("ICNS GENERATED OK");
})();

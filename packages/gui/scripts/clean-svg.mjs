import fs from "fs";
const svg = fs.readFileSync("C:/Users/guerr/Downloads/Group 14.svg", "utf8");
// Remove pattern defs and keep only the root svg with drawing paths
let cleaned = svg
  .replace(/<pattern[\s\S]*?<\/pattern>/g, "")
  .replace(/<defs>[\s\S]*?<\/defs>/g, "")
  .replace(/<linearGradient[\s\S]*?<\/linearGradient>/g, "")
  .replace(/url\(#[^)]*\)/g, "none")
  .replace(/fill="url\([^)]*\)"/g, 'fill="#1457DE"')
  .replace(/stroke="url\([^)]*\)"/g, 'stroke="#1457DE"')
  .replace(/mask="url\([^)]*\)"/g, "")
  .replace(/<mask[\s\S]*?<\/mask>/g, "")
  .replace(/<use [^>]*\/>/g, "")
  .replace(/\s+xlink:href="[^"]*"/g, "")
  .replace(/\s+xmlns:xlink="[^"]*"/g, "");
fs.writeFileSync("resources/clean-icon.svg", cleaned);
console.log("cleaned size:", cleaned.length, "bytes");

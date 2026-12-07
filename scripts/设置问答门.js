// 设置「问答门」（进站先回答一个问题）：生成 content/gate.js
//   设置答案：node scripts/设置问答门.js 鲁一恒 "Yiheng Lu" "Lu Yiheng" lyh   （可写多个，答对任何一个就放行）
//   换问题：  node scripts/设置问答门.js 答案… --q-zh "中文问题" --q-en "English question"
//   记住多久：node scripts/设置问答门.js 答案… --days 30
//   关掉/打开：node scripts/设置问答门.js --off     /     node scripts/设置问答门.js --on
// 生成的 content/gate.js 里没有答案本身，只有「加盐 + PBKDF2 迭代」后的哈希。
// ★ 但这只是门牌，不是锁：主页在 GitHub Pages 上，仓库公开，页面内容本来就人人可读；
//   而且姓名这类答案本身是公开信息，哈希挡不住用字典去猜。真要保密的东西不要放进这个仓库。
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const crypto = require("crypto");

const file = path.resolve(__dirname, "..", "content", "gate.js");
const ITER = 150000;

// 答案的规范化：必须和 assets/js/gate.js 里的 norm() 完全一致（大小写、空格、常见标点都不影响）
const norm = (s) => String(s).normalize("NFKC").toLowerCase().replace(/[\s·•.,，。、_\-—–'’"“”]+/g, "");
const derive = (answer, salt) => crypto.pbkdf2Sync(Buffer.from(norm(answer), "utf8"), Buffer.from(salt, "base64url"), ITER, 32, "sha256").toString("base64url");

function readOld() {
  try {
    const ctx = { window: {} }; vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(file, "utf8") + "\n;this.__o = typeof GATE !== 'undefined' ? GATE : undefined;", ctx);
    return ctx.__o;
  } catch { return undefined; }
}
function opt(name) { const i = process.argv.indexOf("--" + name); return i < 0 ? undefined : process.argv[i + 1]; }

const args = process.argv.slice(2);
const flagsWithValue = new Set(["--q-zh", "--q-en", "--days"]);
const answers = [];
for (let i = 0; i < args.length; i++) {
  if (flagsWithValue.has(args[i])) { i++; continue; }
  if (args[i].startsWith("--")) continue;
  if (norm(args[i])) answers.push(args[i]);
}
const old = readOld();

function write(g) {
  const text = `/* ============================================================
   content/gate.js —— 「问答门」的设置。由 node scripts/设置问答门.js 生成，不要手改。
   ------------------------------------------------------------
   ★ 这个文件会推到公开的 GitHub 仓库。里面只有答案的哈希，没有答案本身。
   ★ 这只是门牌，不是锁：主页内容是公开文件，人人可读；姓名这类答案本身也是公开信息。
   关掉：node scripts/设置问答门.js --off      换答案/问题：见该脚本开头的说明
   ============================================================ */
var GATE = ${JSON.stringify(g, null, 2)};
`;
  fs.writeFileSync(file, text, "utf8");
}

if (process.argv.includes("--off") || process.argv.includes("--on")) {
  if (!old) { console.error("还没有设置过问答门。先运行：node scripts/设置问答门.js 答案1 答案2"); process.exit(1); }
  old.enabled = process.argv.includes("--on");
  write(old);
  console.log(old.enabled ? "问答门：已打开" : "问答门：已关闭（设置保留，--on 可重新打开）");
  process.exit(0);
}

if (!answers.length) {
  console.error('用法：node scripts/设置问答门.js 答案1 [答案2 …] [--q-zh "问题"] [--q-en "Question"] [--days 30]');
  process.exit(1);
}
const salt = crypto.randomBytes(16).toString("base64url");
const hashes = [...new Set(answers.map((a) => derive(a, salt)))];
const g = {
  enabled: true,
  question: { zh: opt("q-zh") || (old && old.question && old.question.zh) || "我的姓名是什么？", en: opt("q-en") || (old && old.question && old.question.en) || "What is my name?" },
  days: Number(opt("days")) || (old && old.days) || 30,
  iterations: ITER,
  salt,
  hashes,
};
g.version = crypto.createHash("sha256").update(salt + hashes.join(",") + ITER).digest("base64url").slice(0, 10);   // 答案一改，之前"已通过"的记录自动作废
write(g);
console.log(`问答门：已设置。问题「${g.question.zh} / ${g.question.en}」，${answers.length} 个答案（规范化后 ${hashes.length} 个不同），通过后记住 ${g.days} 天。`);
console.log("下一步：node scripts/检查.js && node scripts/渲染测试.js，再发布。");

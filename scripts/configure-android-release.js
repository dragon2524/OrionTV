#!/usr/bin/env node
/**
 * 在 `expo prebuild` 之后为 android 工程注入 release 签名与版本号。
 *
 * 环境变量：
 *   ANDROID_KEYSTORE_PATH       keystore 绝对路径（缺失时保持默认 debug 签名，不阻断本地构建）
 *   ANDROID_KEYSTORE_PASSWORD   keystore 密码
 *   ANDROID_KEY_ALIAS           key 别名
 *   ANDROID_KEY_PASSWORD        key 密码
 *   VERSION_CODE                覆盖 versionCode（CI 用递增序号）
 *   VERSION_NAME                覆盖 versionName（如 1.3.8）
 *
 * 说明：Expo 模板生成的 release buildType 默认复用 debug 签名，无法用于商店分发。
 * 这里只在 CI 提供 keystore 时才改写，保证本地 `yarn build` 行为不变。
 */
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const gradlePath = path.join(root, "android", "app", "build.gradle");
const MARKER = "@generated android-release-signing";

const env = process.env;
const keystorePath = env.ANDROID_KEYSTORE_PATH;
const keystorePassword = env.ANDROID_KEYSTORE_PASSWORD;
const keyAlias = env.ANDROID_KEY_ALIAS;
const keyPassword = env.ANDROID_KEY_PASSWORD;
const versionCode = env.VERSION_CODE;
const versionName = env.VERSION_NAME;

const fail = (message) => {
  console.error(`[configure-android-release] ${message}`);
  process.exit(1);
};

if (!fs.existsSync(gradlePath)) {
  fail(`未找到 ${gradlePath}，请先执行 expo prebuild`);
}

let source = fs.readFileSync(gradlePath, "utf8");
const original = source;

/** 找到 `blockHeader {` 及其配对的右括号位置 */
const findBlockRange = (code, blockHeader, startIndex = 0) => {
  const index = code.indexOf(blockHeader, startIndex);
  if (index === -1) return null;

  const openIndex = code.indexOf("{", index);
  if (openIndex === -1) return null;

  let depth = 0;
  for (let i = openIndex; i < code.length; i += 1) {
    if (code[i] === "{") depth += 1;
    if (code[i] === "}") {
      depth -= 1;
      if (depth === 0) return { start: index, open: openIndex, end: i };
    }
  }
  return null;
};

/** 在 `blockHeader { ... }` 的右括号前插入内容 */
const insertIntoBlock = (code, blockHeader, textToInsert, indent) => {
  const range = findBlockRange(code, blockHeader);
  if (!range) return code;
  const head = code.slice(0, range.end).replace(/[ \t]+$/, "");
  return `${head}\n${textToInsert}\n${indent}${code.slice(range.end)}`;
};

const escapeGroovy = (value) => String(value).replace(/\\/g, "\\\\").replace(/'/g, "\\'");

// 1. 版本号
if (versionCode) {
  if (!/^\d+$/.test(versionCode)) fail(`VERSION_CODE 必须是整数，当前为 ${versionCode}`);
  source = source.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
}

if (versionName) {
  source = source.replace(/versionName\s+"[^"]*"/, `versionName "${versionName}"`);
}

// 2. release 签名
const hasSigningInputs = Boolean(keystorePath || keystorePassword || keyAlias || keyPassword);

if (hasSigningInputs) {
  if (!keystorePath || !keystorePassword || !keyAlias || !keyPassword) {
    fail("签名环境变量不完整：需要 ANDROID_KEYSTORE_PATH/PASSWORD、ANDROID_KEY_ALIAS/KEY_PASSWORD");
  }
  if (!fs.existsSync(keystorePath)) {
    fail(`keystore 不存在：${keystorePath}`);
  }

  if (!source.includes(MARKER)) {
    const releaseBlock = [
      `        // ${MARKER}`,
      "        release {",
      `            storeFile file('${escapeGroovy(path.resolve(keystorePath))}')`,
      `            storePassword '${escapeGroovy(keystorePassword)}'`,
      `            keyAlias '${escapeGroovy(keyAlias)}'`,
      `            keyPassword '${escapeGroovy(keyPassword)}'`,
      "        }",
    ].join("\n");

    source = insertIntoBlock(source, "signingConfigs {", releaseBlock, "    ");
  }

  // 只改写 buildTypes.release，避免把 debug buildType 也切到 release 签名
  const buildTypes = findBlockRange(source, "buildTypes {");
  if (!buildTypes) {
    fail("未找到 buildTypes 块，build.gradle 模板可能已变化");
  }

  const buildTypesBlock = source.slice(buildTypes.open, buildTypes.end);
  const releaseRange = findBlockRange(buildTypesBlock, "release {");
  if (!releaseRange) {
    fail("未找到 buildTypes.release 块，build.gradle 模板可能已变化");
  }

  const patchedBuildTypes =
    buildTypesBlock.slice(0, releaseRange.open) +
    buildTypesBlock
      .slice(releaseRange.open)
      .replace(/signingConfig\s+signingConfigs\.debug/, "signingConfig signingConfigs.release");

  source = source.slice(0, buildTypes.open) + patchedBuildTypes + source.slice(buildTypes.end);
}

if (source === original) {
  console.log("[configure-android-release] 无变更（未提供版本号或签名环境变量）");
  process.exit(0);
}

fs.writeFileSync(gradlePath, source);

const applied = [];
if (versionCode) applied.push(`versionCode=${versionCode}`);
if (versionName) applied.push(`versionName=${versionName}`);
if (hasSigningInputs) applied.push(`keystore=${path.basename(keystorePath)}`);
console.log(`[configure-android-release] 已更新 android/app/build.gradle：${applied.join(", ")}`);

// 3. 约定检查：release 必须指向 release 签名，debug 不能被误改
if (hasSigningInputs) {
  const buildTypes = findBlockRange(source, "buildTypes {");
  const block = buildTypes ? source.slice(buildTypes.open, buildTypes.end) : "";
  const releaseRange = findBlockRange(block, "release {");
  const debugRange = findBlockRange(block, "debug {");
  const releaseText = releaseRange ? block.slice(releaseRange.open, releaseRange.end) : "";
  const debugText = debugRange ? block.slice(debugRange.open, debugRange.end) : "";

  if (!/signingConfig\s+signingConfigs\.release/.test(releaseText)) {
    fail("release buildType 未能指向 signingConfigs.release，请检查 build.gradle 模板是否变化");
  }
  if (/signingConfigs\.release/.test(debugText)) {
    fail("debug buildType 被误改为 release 签名，请检查配置脚本");
  }
}

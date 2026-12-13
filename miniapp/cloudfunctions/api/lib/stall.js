/** 档口展示名：学校-食堂-档口；缺失的层级自动省略 */
function stallDisplayName(schoolName, canteen, name) {
  return [schoolName, canteen, name]
    .map((part) => (part == null ? '' : String(part).trim()))
    .filter(Boolean)
    .join('-');
}

module.exports = { stallDisplayName };

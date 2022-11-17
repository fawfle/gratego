export function isColor(strColor) {
  const s = new Option().style;
  s.color = strColor;
  return s.color !== "";
}
export function getObjKey(obj, value) {
  return Object.keys(obj).find((key) => obj[key] === value);
}

function finite(value) {
  return typeof value === 'number' && Number.isFinite(value)
}

function sanitizeRegions(input) {
  if (!Array.isArray(input)) return []
  const regions = []
  for (const raw of input) {
    if (!raw || typeof raw !== 'object') continue
    if (raw.type === 'rect' && finite(raw.x) && finite(raw.y) && finite(raw.width) && finite(raw.height)) {
      if (raw.width <= 0 || raw.height <= 0) continue
      regions.push({ type: 'rect', x: raw.x, y: raw.y, width: raw.width, height: raw.height })
    } else if (raw.type === 'ellipse' && finite(raw.cx) && finite(raw.cy) && finite(raw.rx) && finite(raw.ry)) {
      if (raw.rx <= 0 || raw.ry <= 0) continue
      regions.push({ type: 'ellipse', cx: raw.cx, cy: raw.cy, rx: raw.rx, ry: raw.ry })
    }
    if (regions.length >= 16) break
  }
  return regions
}

function regionContains(region, x, y, padding = 2) {
  if (!region || !finite(x) || !finite(y)) return false
  if (region.type === 'rect') {
    return x >= region.x - padding && x <= region.x + region.width + padding
      && y >= region.y - padding && y <= region.y + region.height + padding
  }
  if (region.type === 'ellipse') {
    const rx = region.rx + padding
    const ry = region.ry + padding
    if (rx <= 0 || ry <= 0) return false
    const dx = (x - region.cx) / rx
    const dy = (y - region.cy) / ry
    return dx * dx + dy * dy <= 1
  }
  return false
}

function anyRegionContains(regions, x, y, padding = 2) {
  if (!Array.isArray(regions)) return false
  return regions.some(region => regionContains(region, x, y, padding))
}

module.exports = { sanitizeRegions, regionContains, anyRegionContains }

// Trailhead Notes: draws the app icon (navy tile, white bars, blue accent bar)
// as a 1024px PNG. Run through scripts/trailhead-icon.sh, which also builds
// the .icns and the in-app PNG.
import AppKit

let size: CGFloat = 1024
let out = CommandLine.arguments[1]

let rep = NSBitmapImageRep(
  bitmapDataPlanes: nil, pixelsWide: Int(size), pixelsHigh: Int(size), bitsPerSample: 8,
  samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
  bytesPerRow: 0, bitsPerPixel: 0)!
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)

func colour(_ hex: UInt32) -> NSColor {
  NSColor(
    srgbRed: CGFloat((hex >> 16) & 0xff) / 255, green: CGFloat((hex >> 8) & 0xff) / 255,
    blue: CGFloat(hex & 0xff) / 255, alpha: 1)
}

// macOS icon grid: an 824pt tile centred on a 1024pt canvas.
let tile = NSRect(x: 100, y: 100, width: 824, height: 824)
let tilePath = NSBezierPath(roundedRect: tile, xRadius: 185, yRadius: 185)
NSGradient(starting: colour(0x1E293B), ending: colour(0x0F172A))!.draw(in: tilePath, angle: -90)

// The mark is drawn on a 52-unit grid (the logo's viewBox), y measured from the top.
let mark: CGFloat = 480
let scale = mark / 52
let originX = (size - mark) / 2
let originY = (size - mark) / 2
let bars: [(x: CGFloat, y: CGFloat, h: CGFloat, hex: UInt32)] = [
  (2, 38, 10, 0xFFFFFF), (14, 28, 20, 0xFFFFFF), (26, 18, 30, 0xFFFFFF), (38, 4, 44, 0x0EA5E9),
]
for bar in bars {
  let rect = NSRect(
    x: originX + bar.x * scale, y: originY + (52 - bar.y - bar.h) * scale,
    width: 10 * scale, height: bar.h * scale)
  colour(bar.hex).setFill()
  NSBezierPath(roundedRect: rect, xRadius: 2 * scale, yRadius: 2 * scale).fill()
}

NSGraphicsContext.current = nil
try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: out))

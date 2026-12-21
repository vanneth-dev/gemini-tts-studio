#!/usr/bin/env swift
// Renders properly shaped Khmer/Unicode text with crisp outline to a transparent PNG using macOS CoreText/AppKit.
// Usage: swift render_text_macos.swift <out.png> <maxWidth> <fontSize> <strokeWidth> <fillHex> <strokeHex> <text>

import AppKit
import Foundation

guard CommandLine.arguments.count >= 8 else {
    fputs("Usage: render_text_macos.swift <out.png> <maxWidth> <fontSize> <strokeWidth> <fillHex> <strokeHex> <text>\n", stderr)
    exit(1)
}

let outPath = CommandLine.arguments[1]
let maxWidth = CGFloat(Double(CommandLine.arguments[2]) ?? 800)
let fontSize = CGFloat(Double(CommandLine.arguments[3]) ?? 44)
let strokeWidth = CGFloat(Double(CommandLine.arguments[4]) ?? 6)
let fillHex = CommandLine.arguments[5]
let strokeHex = CommandLine.arguments[6]
let text = CommandLine.arguments[7]

func colorFromHex(_ hex: String, fallback: NSColor) -> NSColor {
    let cleaned = hex.trimmingCharacters(in: CharacterSet(charactersIn: "#"))
    guard cleaned.count == 6, let val = UInt32(cleaned, radix: 16) else { return fallback }
    return NSColor(
        calibratedRed: CGFloat((val >> 16) & 0xFF) / 255.0,
        green: CGFloat((val >> 8) & 0xFF) / 255.0,
        blue: CGFloat(val & 0xFF) / 255.0,
        alpha: 1.0
    )
}

func loadKhmerFont(size: CGFloat) -> NSFont {
    let names = ["KantumruyPro-Bold", "Kantumruy Pro Bold", "KantumruyPro-SemiBold", "KhmerSangamMN", "KhmerOSsiemreap", "Khmer OS Siemreap"]
    for name in names {
        if let f = NSFont(name: name, size: size) { return f }
    }
    return NSFont.boldSystemFont(ofSize: size)
}

let font = loadKhmerFont(size: fontSize)
let fillColor = colorFromHex(fillHex, fallback: .white)
let strokeColor = colorFromHex(strokeHex, fallback: .black)

let para = NSMutableParagraphStyle()
para.alignment = .center
para.lineBreakMode = .byWordWrapping
para.lineHeightMultiple = 1.35

let measureAttrs: [NSAttributedString.Key: Any] = [
    .font: font,
    .paragraphStyle: para,
]

let nsText = text as NSString
let pad = max(16.0, strokeWidth * 2.5)
let bounds = nsText.boundingRect(
    with: NSSize(width: maxWidth, height: 2000),
    options: [.usesLineFragmentOrigin, .usesFontLeading],
    attributes: measureAttrs
)

let imgW = max(2, Int(ceil(bounds.width + pad * 2)))
let imgH = max(2, Int(ceil(bounds.height + pad * 2)))

guard let rep = NSBitmapImageRep(
    bitmapDataPlanes: nil,
    pixelsWide: imgW,
    pixelsHigh: imgH,
    bitsPerSample: 8,
    samplesPerPixel: 4,
    hasAlpha: true,
    isPlanar: false,
    colorSpaceName: .deviceRGB,
    bytesPerRow: 0,
    bitsPerPixel: 0
) else {
    fputs("Failed to create bitmap\n", stderr)
    exit(1)
}

NSGraphicsContext.saveGraphicsState()
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
NSColor.clear.setFill()
NSRect(x: 0, y: 0, width: imgW, height: imgH).fill()

let drawRect = NSRect(x: pad, y: pad * 0.75, width: ceil(bounds.width), height: ceil(bounds.height) + pad * 0.5)

// Draw outer stroke pass (positive strokeWidth = stroke only, never negative on Khmer!)
if strokeWidth > 0 {
    let strokeAttrs: [NSAttributedString.Key: Any] = [
        .font: font,
        .paragraphStyle: para,
        .foregroundColor: strokeColor,
        .strokeColor: strokeColor,
        .strokeWidth: strokeWidth * 2.2,
    ]
    nsText.draw(with: drawRect, options: [.usesLineFragmentOrigin, .usesFontLeading], attributes: strokeAttrs)
}

// Draw crisp fill pass on top
let fillAttrs: [NSAttributedString.Key: Any] = [
    .font: font,
    .paragraphStyle: para,
    .foregroundColor: fillColor,
]
nsText.draw(with: drawRect, options: [.usesLineFragmentOrigin, .usesFontLeading], attributes: fillAttrs)

NSGraphicsContext.restoreGraphicsState()

guard let pngData = rep.representation(using: .png, properties: [:]) else {
    fputs("Failed to encode PNG\n", stderr)
    exit(1)
}
try pngData.write(to: URL(fileURLWithPath: outPath))

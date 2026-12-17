#!/usr/bin/env swift
// Auto-detects if an image has an opaque background and removes it cleanly
// using macOS Vision (VNGenerateForegroundInstanceMaskRequest).
// Usage:
//   swift remove_bg.swift <input> <output.png> [--keep-frame]
// Use --keep-frame for multi-frame lip-sync avatar packs so every frame keeps
// identical pixel alignment (zero head jitter when switching mouths).

import Foundation
import Vision
import CoreImage
import AppKit

let args = CommandLine.arguments
guard args.count >= 3 else {
    fputs("Usage: swift remove_bg.swift <input> <output.png> [--keep-frame]\n", stderr)
    exit(1)
}

let inputURL = URL(fileURLWithPath: args[1])
let outputURL = URL(fileURLWithPath: args[2])
let keepFrame = args.contains("--keep-frame")

guard let srcImage = CIImage(contentsOf: inputURL) else {
    fputs("Error: failed to load image at \(inputURL.path)\n", stderr)
    exit(1)
}

let context = CIContext()

func hasTransparentCorners(_ image: CIImage) -> Bool {
    guard let cg = context.createCGImage(image, from: image.extent) else { return false }
    let alphaInfo = cg.alphaInfo
    let hasAlpha = alphaInfo == .premultipliedFirst || alphaInfo == .premultipliedLast ||
                   alphaInfo == .first || alphaInfo == .last
    if !hasAlpha { return false }
    guard let data = cg.dataProvider?.data, let ptr = CFDataGetBytePtr(data) else { return false }
    let w = cg.width, h = cg.height
    let bpp = cg.bitsPerPixel / 8
    let bpr = cg.bytesPerRow
    if bpp < 4 || w < 4 || h < 4 { return false }
    let alphaOffset = (alphaInfo == .premultipliedFirst || alphaInfo == .first) ? 0 : 3
    let corners = [(1, 1), (w - 2, 1), (1, h - 2), (w - 2, h - 2)]
    var transparentCount = 0
    for (x, y) in corners {
        let a = ptr[y * bpr + x * bpp + alphaOffset]
        if a < 16 { transparentCount += 1 }
    }
    return transparentCount >= 3
}

try FileManager.default.createDirectory(
    at: outputURL.deletingLastPathComponent(),
    withIntermediateDirectories: true
)

if hasTransparentCorners(srcImage) {
    guard let cg = context.createCGImage(srcImage, from: srcImage.extent),
          let png = NSBitmapImageRep(cgImage: cg).representation(using: .png, properties: [:]) else {
        fputs("Error: failed to encode already-transparent PNG\n", stderr)
        exit(1)
    }
    try png.write(to: outputURL)
    print("Already transparent (kept intact): \(outputURL.path) \(cg.width)x\(cg.height)")
    exit(0)
}

let handler = VNImageRequestHandler(ciImage: srcImage, options: [:])
let request = VNGenerateForegroundInstanceMaskRequest()
try handler.perform([request])

guard let result = request.results?.first else {
    fputs("Error: no foreground subject detected in \(inputURL.path)\n", stderr)
    exit(1)
}

let maskedBuffer = try result.generateMaskedImage(
    ofInstances: result.allInstances,
    from: handler,
    croppedToInstancesExtent: !keepFrame
)

let outCI = CIImage(cvPixelBuffer: maskedBuffer)
guard let cgImage = context.createCGImage(outCI, from: outCI.extent),
      let pngData = NSBitmapImageRep(cgImage: cgImage).representation(using: .png, properties: [:]) else {
    fputs("Error: failed to encode output PNG\n", stderr)
    exit(1)
}

try pngData.write(to: outputURL)
print("Background removed: \(outputURL.path) \(cgImage.width)x\(cgImage.height)")

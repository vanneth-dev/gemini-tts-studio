// render_pixar.m — Cinematic Pixar Reference Keyframe Motion Compositor (1080x1920 @ 30fps)
// Compile: clang -O3 -framework Cocoa render_pixar.m -o render_pixar
// Usage:
//   ./render_pixar --previews timings.json
//   ./render_pixar 1486 timings.json | ffmpeg -f rawvideo -pix_fmt rgba -s 1080x1920 -r 30 -i - ...

#import <Cocoa/Cocoa.h>
#import <math.h>
#import <stdio.h>
#import <stdlib.h>

static const int W = 1080;
static const int H = 1920;
static const double FPS = 30.0;

typedef struct {
    double startSec;
    double endSec;
    double zoomStart;
    double zoomEnd;
    double panXStart;
    double panXEnd;
    double panYStart;
    double panYEnd;
    const char *badgeText;
    double badgeR, badgeG, badgeB;
} SceneSpec;

static const int NUM_SCENES = 6;
static const SceneSpec SCENES[6] = {
    // 0: 0.00 - 8.20 (Sleepy 2 AM + 1 tiny bug)
    { 0.00,  8.20, 1.00, 1.08,  0.0,  0.0,  0.0,  18.0, "02:00 AM  •  1 TINY BUG",       0.95, 0.35, 0.25 },
    // 1: 8.20 - 15.30 (Cheering 0 Errors!)
    { 8.20, 15.30, 1.08, 1.01, -12.0, 10.0, 12.0, -6.0, "0 ERRORS!  •  FIXED",           0.16, 0.78, 0.45 },
    // 2: 15.30 - 24.50 (Shocked 10 Bugs Burst — thumb_bg.jpg)
    {15.30, 24.50, 1.00, 1.11,  8.0, -8.0, -8.0,  20.0, "CONSOLE RED  •  10 NEW BUGS!",  0.94, 0.18, 0.22 },
    // 3: 24.50 - 36.70 (Laugh-cry facepalm)
    {24.50, 36.70, 1.02, 1.09, -10.0, 12.0,  6.0, -10.0, "2 AM BRAIN  •  BUG FACTORY",   0.85, 0.25, 0.45 },
    // 4: 36.70 - 41.20 (Calm Git Stash & close laptop)
    {36.70, 41.20, 1.07, 1.00,  6.0, -4.0,  10.0,  0.0, "git stash  •  GO TO SLEEP",     0.24, 0.60, 0.92 },
    // 5: 41.20 - 49.52 (Sunny morning coffee & thumbs up)
    {41.20, 50.50, 1.00, 1.07, -8.0,  8.0,  -6.0,  14.0, "08:00 AM  •  FIXED IN 2 MIN!", 0.96, 0.64, 0.14 }
};

static double clamp01(double v) {
    return v < 0.0 ? 0.0 : (v > 1.0 ? 1.0 : v);
}

static double smoothstep(double edge0, double edge1, double x) {
    double t = clamp01((x - edge0) / (edge1 - edge0));
    return t * t * (3.0 - 2.0 * t);
}

static double hash01(int seed) {
    unsigned int x = (unsigned int)(seed * 747796405u + 2891336453u);
    x = ((x >> ((x >> 28u) + 4u)) ^ x) * 277803737u;
    x = (x >> 22u) ^ x;
    return (double)(x & 0x00FFFFFFu) / (double)0x01000000u;
}

static CGImageRef loadCGImage(NSString *path) {
    NSImage *img = [[NSImage alloc] initWithContentsOfFile:path];
    if (!img) {
        fprintf(stderr, "ERROR: Failed to load image: %s\n", [path UTF8String]);
        exit(1);
    }
    NSRect rect = NSMakeRect(0, 0, img.size.width, img.size.height);
    CGImageRef cg = [img CGImageForProposedRect:&rect context:nil hints:nil];
    if (!cg) {
        fprintf(stderr, "ERROR: Failed to get CGImage for: %s\n", [path UTF8String]);
        exit(1);
    }
    CGImageRetain(cg);
    return cg;
}

static void drawSceneImage(CGContextRef ctx, CGImageRef cg, int sceneIdx, double t, double alpha, double shakeX, double shakeY, double extraZoom) {
    if (alpha <= 0.001) return;
    const SceneSpec *s = &SCENES[sceneIdx];
    double dur = fmax(0.1, s->endSec - s->startSec);
    double u = clamp01((t - s->startSec) / dur);
    double eased = u * u * (3.0 - 2.0 * u);

    double zoom = (s->zoomStart + (s->zoomEnd - s->zoomStart) * eased) * extraZoom;
    double panX = s->panXStart + (s->panXEnd - s->panXStart) * eased;
    double panY = s->panYStart + (s->panYEnd - s->panYStart) * eased;

    // Subtle organic breathing motion
    double breathY = sin(t * 1.45 + sceneIdx) * 5.0;
    double breathX = cos(t * 0.95 + sceneIdx * 1.7) * 3.5;

    // Aspect-fill into 1080x1920
    double iw = (double)CGImageGetWidth(cg);
    double ih = (double)CGImageGetHeight(cg);
    double scale = fmax((double)W / iw, (double)H / ih) * zoom;
    double dw = iw * scale;
    double dh = ih * scale;

    double dx = ((double)W - dw) * 0.5 + panX + breathX + shakeX;
    double dy = ((double)H - dh) * 0.5 + panY + breathY + shakeY;

    CGContextSaveGState(ctx);
    CGContextSetAlpha(ctx, alpha);
    CGContextSetInterpolationQuality(ctx, kCGInterpolationHigh);
    CGContextDrawImage(ctx, CGRectMake(dx, dy, dw, dh), cg);
    CGContextRestoreGState(ctx);
}

static void drawParticles(CGContextRef ctx, int sceneIdx, double t) {
    CGContextSaveGState(ctx);
    int count = (sceneIdx == 1 || sceneIdx == 2 || sceneIdx == 5) ? 26 : 14;

    for (int i = 0; i < count; i++) {
        double h1 = hash01(i * 13 + sceneIdx * 101 + 1);
        double h2 = hash01(i * 17 + sceneIdx * 101 + 2);
        double h3 = hash01(i * 23 + sceneIdx * 101 + 3);
        double h4 = hash01(i * 29 + sceneIdx * 101 + 4);

        double speed = 28.0 + h3 * 55.0;
        double px = fmod(h1 * W + sin(t * (0.8 + h4) + h2 * 6.28) * 42.0 + W * 2.0, W);
        double py;
        if (sceneIdx == 1) {
            py = fmod(H - fmod(h2 * H + t * speed * 1.35, H), H);
        } else {
            py = fmod(h2 * H + t * speed, H);
        }

        // Keep particles out of captions and out of the character's face area
        if (py < 460.0) continue;
        double fdx = (px - 470.0) / 230.0;
        double fdy = (py - 1100.0) / 270.0;
        if (fdx * fdx + fdy * fdy < 1.0) continue;

        double twinkle = 0.45 + 0.55 * sin(t * (3.0 + h4 * 4.0) + h1 * 12.0);
        double r = 2.8 + h3 * 6.5;

        if (sceneIdx == 0) {
            if (i % 4 == 0) CGContextSetRGBFillColor(ctx, 1.0, 0.35, 0.30, 0.32 * twinkle);
            else CGContextSetRGBFillColor(ctx, 0.72, 0.86, 1.0, 0.20 * twinkle);
        } else if (sceneIdx == 1) {
            if (i % 3 == 0) CGContextSetRGBFillColor(ctx, 0.25, 0.95, 0.55, 0.65 * twinkle);
            else if (i % 3 == 1) CGContextSetRGBFillColor(ctx, 1.0, 0.86, 0.30, 0.72 * twinkle);
            else CGContextSetRGBFillColor(ctx, 1.0, 0.45, 0.65, 0.55 * twinkle);
        } else if (sceneIdx == 2 || sceneIdx == 3) {
            CGContextSetRGBFillColor(ctx, 1.0, 0.24, 0.22, 0.48 * twinkle);
        } else if (sceneIdx == 4) {
            CGContextSetRGBFillColor(ctx, 0.55, 0.82, 1.0, 0.30 * twinkle);
        } else {
            CGContextSetRGBFillColor(ctx, 1.0, 0.90, 0.52, 0.40 * twinkle);
        }

        CGContextFillEllipseInRect(ctx, CGRectMake(px - r * 1.8, py - r * 1.8, r * 3.6, r * 3.6));
        CGContextSetRGBFillColor(ctx, 1.0, 1.0, 1.0, 0.42 * twinkle);
        CGContextFillEllipseInRect(ctx, CGRectMake(px - r * 0.5, py - r * 0.5, r, r));
    }
    CGContextRestoreGState(ctx);
}

static void drawRoundedRect(CGContextRef ctx, CGRect r, double radius) {
    CGMutablePathRef p = CGPathCreateMutable();
    CGPathAddRoundedRect(p, NULL, r, radius, radius);
    CGContextAddPath(ctx, p);
    CGPathRelease(p);
}

static void drawTopBadge(CGContextRef ctx, int sceneIdx, double t) {
    const SceneSpec *s = &SCENES[sceneIdx];
    double localT = t - s->startSec;
    double pop = smoothstep(0.0, 0.28, localT);
    double slideY = (1.0 - pop) * 24.0;

    double pulse = 1.0;
    if (sceneIdx == 2 && t >= 17.5 && t <= 24.0) {
        pulse = 1.0 + 0.03 * sin(t * 14.0);
    }

    NSString *text = [NSString stringWithUTF8String:s->badgeText];
    NSFont *font = [NSFont fontWithName:@"AvenirNext-Bold" size:30.0];
    if (!font) font = [NSFont boldSystemFontOfSize:30.0];

    NSDictionary *attrs = @{
        NSFontAttributeName: font,
        NSForegroundColorAttributeName: [NSColor whiteColor],
        NSKernAttributeName: @(1.4)
    };
    NSSize sz = [text sizeWithAttributes:attrs];

    double padX = 34.0;
    double dotSpace = 28.0;
    double pillW = sz.width + padX * 2.0 + dotSpace;
    double pillH = 66.0;
    double pillX = ((double)W - pillW) * 0.5;
    double pillY = (double)H - 168.0 + slideY;

    CGContextSaveGState(ctx);
    CGContextTranslateCTM(ctx, pillX + pillW * 0.5, pillY + pillH * 0.5);
    CGContextScaleCTM(ctx, pulse, pulse);
    CGContextTranslateCTM(ctx, -(pillX + pillW * 0.5), -(pillY + pillH * 0.5));
    CGContextSetAlpha(ctx, pop);

    CGRect pillRect = CGRectMake(pillX, pillY, pillW, pillH);
    drawRoundedRect(ctx, pillRect, pillH * 0.5);
    CGContextSetRGBFillColor(ctx, 0.05, 0.07, 0.13, 0.72);
    CGContextFillPath(ctx);

    drawRoundedRect(ctx, CGRectInset(pillRect, 1.5, 1.5), (pillH - 3.0) * 0.5);
    CGContextSetRGBStrokeColor(ctx, s->badgeR, s->badgeG, s->badgeB, 0.90);
    CGContextSetLineWidth(ctx, 3.0);
    CGContextStrokePath(ctx);

    double dotR = 9.0;
    double dotX = pillX + padX + 4.0;
    double dotY = pillY + pillH * 0.5;
    CGContextSetRGBFillColor(ctx, s->badgeR, s->badgeG, s->badgeB, 0.40);
    CGContextFillEllipseInRect(ctx, CGRectMake(dotX - dotR * 1.7, dotY - dotR * 1.7, dotR * 3.4, dotR * 3.4));
    CGContextSetRGBFillColor(ctx, s->badgeR, s->badgeG, s->badgeB, 1.0);
    CGContextFillEllipseInRect(ctx, CGRectMake(dotX - dotR, dotY - dotR, dotR * 2.0, dotR * 2.0));

    NSPoint textPt = NSMakePoint(dotX + dotSpace - 4.0, pillY + (pillH - sz.height) * 0.5 - 1.0);
    [text drawAtPoint:textPt withAttributes:attrs];

    CGContextRestoreGState(ctx);
}

static void drawLowerGradientAndFooter(CGContextRef ctx, double t, double durationSec) {
    CGContextSaveGState(ctx);

    CGColorSpaceRef cs = CGColorSpaceCreateDeviceRGB();
    CGFloat locs[4] = {0.0, 0.35, 0.72, 1.0};
    CGFloat comps[16] = {
        0.02, 0.03, 0.07, 0.90,
        0.02, 0.03, 0.07, 0.70,
        0.02, 0.03, 0.07, 0.25,
        0.02, 0.03, 0.07, 0.00
    };
    CGGradientRef grad = CGGradientCreateWithColorComponents(cs, comps, locs, 4);
    CGContextDrawLinearGradient(ctx, grad, CGPointMake(0, 0), CGPointMake(0, 740), 0);
    CGGradientRelease(grad);

    CGFloat topLocs[2] = {0.0, 1.0};
    CGFloat topComps[8] = {
        0.02, 0.03, 0.07, 0.58,
        0.02, 0.03, 0.07, 0.00
    };
    CGGradientRef topGrad = CGGradientCreateWithColorComponents(cs, topComps, topLocs, 2);
    CGContextDrawLinearGradient(ctx, topGrad, CGPointMake(0, H), CGPointMake(0, H - 260), 0);
    CGGradientRelease(topGrad);
    CGColorSpaceRelease(cs);

    NSString *footer = @"@vannethtak  ·  Full-Stack Developer";
    NSFont *fFont = [NSFont fontWithName:@"AvenirNext-DemiBold" size:27.0];
    if (!fFont) fFont = [NSFont systemFontOfSize:27.0 weight:NSFontWeightSemibold];
    NSShadow *fShadow = [[NSShadow alloc] init];
    fShadow.shadowColor = [NSColor colorWithCalibratedWhite:0.0 alpha:0.85];
    fShadow.shadowOffset = NSMakeSize(0, -2);
    fShadow.shadowBlurRadius = 6.0;

    NSDictionary *fAttrs = @{
        NSFontAttributeName: fFont,
        NSForegroundColorAttributeName: [NSColor colorWithCalibratedWhite:0.92 alpha:0.86],
        NSShadowAttributeName: fShadow
    };
    NSSize fsz = [footer sizeWithAttributes:fAttrs];
    [footer drawAtPoint:NSMakePoint(((double)W - fsz.width) * 0.5, 148.0) withAttributes:fAttrs];

    double prog = clamp01(t / fmax(1.0, durationSec));
    CGContextSetRGBFillColor(ctx, 1.0, 1.0, 1.0, 0.18);
    CGContextFillRect(ctx, CGRectMake(40, H - 36, W - 80, 6));
    CGContextSetRGBFillColor(ctx, 1.0, 0.78, 0.25, 0.92);
    CGContextFillRect(ctx, CGRectMake(40, H - 36, (W - 80) * prog, 6));

    CGContextRestoreGState(ctx);
}

static void drawCaptions(CGContextRef ctx, NSArray *captions, double t) {
    NSDictionary *activeCue = nil;
    for (NSDictionary *cue in captions) {
        double st = [cue[@"startSec"] doubleValue];
        double en = [cue[@"endSec"] doubleValue];
        if (t >= st - 0.05 && t <= en + 0.12) {
            activeCue = cue;
            break;
        }
    }
    if (!activeCue) return;

    double cueStart = [activeCue[@"startSec"] doubleValue];
    double cueEnd = [activeCue[@"endSec"] doubleValue];
    double alpha = smoothstep(cueStart - 0.05, cueStart + 0.08, t) *
                   (1.0 - smoothstep(cueEnd + 0.02, cueEnd + 0.12, t));
    if (alpha <= 0.01) return;

    NSArray *words = activeCue[@"words"];
    NSFont *font = [NSFont fontWithName:@"KhmerMN-Bold" size:62.0];
    if (!font) font = [NSFont boldSystemFontOfSize:58.0];

    NSShadow *shadow = [[NSShadow alloc] init];
    shadow.shadowColor = [NSColor colorWithCalibratedWhite:0.0 alpha:0.95];
    shadow.shadowOffset = NSMakeSize(0, -4);
    shadow.shadowBlurRadius = 10.0;

    NSShadow *goldGlow = [[NSShadow alloc] init];
    goldGlow.shadowColor = [NSColor colorWithCalibratedRed:1.0 green:0.72 blue:0.10 alpha:0.90];
    goldGlow.shadowOffset = NSMakeSize(0, 0);
    goldGlow.shadowBlurRadius = 16.0;

    NSMutableParagraphStyle *para = [[NSMutableParagraphStyle alloc] init];
    para.alignment = NSTextAlignmentCenter;
    para.lineSpacing = 12.0;

    NSMutableAttributedString *attrStr = [[NSMutableAttributedString alloc] init];

    if (words && [words count] > 0) {
        for (NSUInteger i = 0; i < [words count]; i++) {
            NSDictionary *w = words[i];
            NSString *wText = w[@"text"] ?: @"";
            double wst = [w[@"startSec"] doubleValue];
            double wen = [w[@"endSec"] doubleValue];
            BOOL isActive = (t >= wst - 0.02 && t <= wen + 0.06);

            NSColor *color = isActive
                ? [NSColor colorWithCalibratedRed:1.0 green:0.88 blue:0.28 alpha:1.0]
                : [NSColor whiteColor];

            NSDictionary *attrs = @{
                NSFontAttributeName: font,
                NSForegroundColorAttributeName: color,
                NSShadowAttributeName: isActive ? goldGlow : shadow,
                NSParagraphStyleAttributeName: para
            };

            if (i > 0) {
                [attrStr appendAttributedString:[[NSAttributedString alloc] initWithString:@" " attributes:attrs]];
            }
            [attrStr appendAttributedString:[[NSAttributedString alloc] initWithString:wText attributes:attrs]];
        }
    } else {
        NSString *full = activeCue[@"text"] ?: @"";
        NSDictionary *attrs = @{
            NSFontAttributeName: font,
            NSForegroundColorAttributeName: [NSColor whiteColor],
            NSShadowAttributeName: shadow,
            NSParagraphStyleAttributeName: para
        };
        [attrStr appendAttributedString:[[NSAttributedString alloc] initWithString:full attributes:attrs]];
    }

    double boxW = 920.0;
    NSRect bounds = [attrStr boundingRectWithSize:NSMakeSize(boxW, 420.0)
                                          options:(NSStringDrawingUsesLineFragmentOrigin | NSStringDrawingUsesFontLeading)];
    double textH = ceil(bounds.size.height) + 20.0;
    double textX = ((double)W - boxW) * 0.5;
    double centerY = 345.0;
    double textY = centerY - textH * 0.5;

    CGContextSaveGState(ctx);
    CGContextSetAlpha(ctx, alpha);

    double bgW = fmin(boxW + 44.0, ceil(bounds.size.width) + 64.0);
    double bgX = ((double)W - bgW) * 0.5;
    CGRect bgRect = CGRectMake(bgX, textY - 12.0, bgW, textH + 14.0);
    drawRoundedRect(ctx, bgRect, 26.0);
    CGContextSetRGBFillColor(ctx, 0.03, 0.05, 0.10, 0.56);
    CGContextFillPath(ctx);

    [attrStr drawWithRect:NSMakeRect(textX, textY, boxW, textH)
                  options:(NSStringDrawingUsesLineFragmentOrigin | NSStringDrawingUsesFontLeading)];

    CGContextRestoreGState(ctx);
}

static void renderFrame(CGContextRef ctx, CGImageRef images[6], NSArray *captions, double durationSec, double t) {
    CGContextSetRGBFillColor(ctx, 0.02, 0.03, 0.07, 1.0);
    CGContextFillRect(ctx, CGRectMake(0, 0, W, H));

    int cur = NUM_SCENES - 1;
    for (int i = 0; i < NUM_SCENES; i++) {
        if (t < SCENES[i].endSec) {
            cur = i;
            break;
        }
    }

    double shakeX = 0.0, shakeY = 0.0;
    double extraZoom = 1.0;

    if (t >= 3.55 && t <= 4.10) {
        double p = sin(clamp01((t - 3.55) / 0.55) * M_PI);
        extraZoom += 0.025 * p;
    }
    if (t >= 12.65 && t <= 13.40) {
        double p = sin(clamp01((t - 12.65) / 0.75) * M_PI);
        extraZoom += 0.03 * p;
    }
    if (t >= 17.50 && t <= 19.20) {
        double env = 1.0 - clamp01((t - 17.50) / 1.70);
        shakeX += sin(t * 68.0) * 18.0 * env;
        shakeY += cos(t * 53.0) * 12.0 * env;
        extraZoom += 0.04 * env;
    }
    if (t >= 21.60 && t <= 22.80) {
        double env = 1.0 - clamp01((t - 21.60) / 1.20);
        shakeX += sin(t * 75.0) * 16.0 * env;
        shakeY += cos(t * 61.0) * 10.0 * env;
        extraZoom += 0.05 * env;
    }

    double transDur = 0.35;
    double sinceStart = t - SCENES[cur].startSec;
    if (cur > 0 && sinceStart < transDur) {
        double blend = smoothstep(0.0, transDur, sinceStart);
        drawSceneImage(ctx, images[cur - 1], cur - 1, t, 1.0, 0.0, 0.0, 1.0);
        drawSceneImage(ctx, images[cur], cur, t, blend, shakeX, shakeY, extraZoom);
    } else {
        drawSceneImage(ctx, images[cur], cur, t, 1.0, shakeX, shakeY, extraZoom);
    }

    CGContextSaveGState(ctx);
    if (t >= 12.65 && t <= 13.50) {
        double p = sin(clamp01((t - 12.65) / 0.85) * M_PI);
        CGContextSetRGBFillColor(ctx, 0.15, 0.95, 0.45, 0.18 * p);
        CGContextFillRect(ctx, CGRectMake(0, 0, W, H));
    }
    if (t >= 17.50 && t <= 23.00) {
        double pulse = 0.5 + 0.5 * sin(t * 10.5);
        double fade = smoothstep(17.50, 17.75, t) * (1.0 - smoothstep(22.20, 23.00, t));
        CGContextSetRGBFillColor(ctx, 0.95, 0.08, 0.12, 0.16 * pulse * fade);
        CGContextFillRect(ctx, CGRectMake(0, 0, W, H));
    }
    if (t >= 40.95 && t <= 41.75) {
        double p = sin(clamp01((t - 40.95) / 0.80) * M_PI);
        CGContextSetRGBFillColor(ctx, 1.0, 0.94, 0.78, 0.42 * p);
        CGContextFillRect(ctx, CGRectMake(0, 0, W, H));
    }
    CGContextRestoreGState(ctx);

    drawParticles(ctx, cur, t);
    drawLowerGradientAndFooter(ctx, t, durationSec);
    drawTopBadge(ctx, cur, t);
    drawCaptions(ctx, captions, t);
}

int main(int argc, const char *argv[]) {
    @autoreleasepool {
        if (argc < 3) {
            fprintf(stderr, "Usage: %s <totalFrames|--previews> <timings.json>\n", argv[0]);
            return 1;
        }

        BOOL previewMode = (strcmp(argv[1], "--previews") == 0);
        int totalFrames = previewMode ? 0 : atoi(argv[1]);
        NSString *timingsPath = [NSString stringWithUTF8String:argv[2]];

        NSData *jsonData = [NSData dataWithContentsOfFile:timingsPath];
        if (!jsonData) {
            fprintf(stderr, "ERROR: Cannot read %s\n", argv[2]);
            return 1;
        }
        NSError *err = nil;
        NSDictionary *timings = [NSJSONSerialization JSONObjectWithData:jsonData options:0 error:&err];
        if (!timings || err) {
            fprintf(stderr, "ERROR: Invalid JSON in %s\n", argv[2]);
            return 1;
        }

        double durationSec = [timings[@"durationSec"] doubleValue];
        NSArray *captions = timings[@"captions"] ?: @[];

        CGImageRef images[6];
        for (int i = 0; i < NUM_SCENES; i++) {
            NSString *p = [NSString stringWithFormat:@"assets/scenes/scene_0%d.jpg", i + 1];
            images[i] = loadCGImage(p);
        }

        // Raw RGBA pixel buffer + CGBitmapContext (zero caching, exact RGBA layout)
        size_t frameBytes = (size_t)W * (size_t)H * 4;
        unsigned char *pixels = (unsigned char *)calloc(1, frameBytes);
        CGColorSpaceRef cs = CGColorSpaceCreateDeviceRGB();
        CGContextRef ctx = CGBitmapContextCreate(
            pixels, W, H, 8, W * 4, cs,
            kCGImageAlphaPremultipliedLast | kCGBitmapByteOrder32Big
        );
        CGColorSpaceRelease(cs);

        NSGraphicsContext *gctx = [NSGraphicsContext graphicsContextWithCGContext:ctx flipped:NO];
        [NSGraphicsContext setCurrentContext:gctx];

        if (previewMode) {
            [[NSFileManager defaultManager] createDirectoryAtPath:@"previews"
                                      withIntermediateDirectories:YES
                                                       attributes:nil
                                                            error:nil];
            double sampleTimes[6] = { 2.00, 13.00, 21.85, 29.00, 38.20, 43.75 };
            for (int i = 0; i < 6; i++) {
                @autoreleasepool {
                    renderFrame(ctx, images, captions, durationSec, sampleTimes[i]);
                    CGContextFlush(ctx);
                    CGImageRef snap = CGBitmapContextCreateImage(ctx);
                    NSBitmapImageRep *outRep = [[NSBitmapImageRep alloc] initWithCGImage:snap];
                    NSData *png = [outRep representationUsingType:NSBitmapImageFileTypePNG properties:@{}];
                    NSString *outPath = [NSString stringWithFormat:@"previews/pixar_%d.png", i + 1];
                    [png writeToFile:outPath atomically:YES];
                    CGImageRelease(snap);
                    fprintf(stderr, "Wrote %s (t=%.2fs)\n", [outPath UTF8String], sampleTimes[i]);
                }
            }
        } else {
            for (int f = 0; f < totalFrames; f++) {
                @autoreleasepool {
                    double t = (double)f / FPS;
                    renderFrame(ctx, images, captions, durationSec, t);
                    CGContextFlush(ctx);
                    if (fwrite(pixels, 1, frameBytes, stdout) != frameBytes) {
                        fprintf(stderr, "ERROR: Short write at frame %d\n", f);
                        return 1;
                    }
                }
            }
        }

        CGContextRelease(ctx);
        free(pixels);
        for (int i = 0; i < NUM_SCENES; i++) CGImageRelease(images[i]);
    }
    return 0;
}

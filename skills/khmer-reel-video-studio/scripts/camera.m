#import <SceneKit/SceneKit.h>
#import <Metal/Metal.h>

// Frame the model's bounding sphere against the narrow side of a portrait shot.
int main(int argc, char **argv) { @autoreleasepool {
    if (argc != 4 && argc != 5) return 1;
    NSURL *url = [NSURL fileURLWithPath:[NSString stringWithUTF8String:argv[1]]];
    NSString *move = [NSString stringWithUTF8String:argv[2]];
    int count = atoi(argv[3]);
    BOOL story = argc == 5;
    int firstFrame = story ? atoi(argv[4]) : 0;
    NSError *error = nil;
    NSDictionary *options = story ? @{SCNSceneSourceAnimationImportPolicyKey:
        SCNSceneSourceAnimationImportPolicyPlayUsingSceneTimeBase} : nil;
    SCNScene *scene = [SCNScene sceneWithURL:url options:options error:&error];
    id<MTLDevice> device = MTLCreateSystemDefaultDevice();
    SCNVector3 center;
    CGFloat radius;
    if (!device || !scene || ![scene.rootNode getBoundingSphereCenter:&center radius:&radius]
        || !isfinite(radius) || radius <= 0) {
        fprintf(stderr, "Model needs visible geometry and a Metal device. %s\n", error.localizedDescription.UTF8String ?: "");
        return 1;
    }
    SCNRenderer *renderer = [SCNRenderer rendererWithDevice:device options:nil];
    renderer.scene = scene;
    if (story) {
        SCNNode *view = [scene.rootNode childNodeWithName:move recursively:YES];
        if (!view.camera) {
            fprintf(stderr, "Missing story camera: %s\n", move.UTF8String);
            return 1;
        }
        renderer.pointOfView = view;
    } else {
        scene.background.contents = [NSColor colorWithSRGBRed:0.055 green:0.072 blue:0.10 alpha:1];
        SCNNode *camera = [SCNNode node];
        camera.camera = [SCNCamera camera];
        camera.camera.projectionDirection = SCNCameraProjectionDirectionHorizontal;
        camera.camera.fieldOfView = 29;
        camera.camera.zNear = radius * 0.01;
        camera.camera.zFar = radius * 20;
        [scene.rootNode addChildNode:camera];
        renderer.pointOfView = camera;

        for (int i = 0; i < 3; i++) {
            SCNNode *lamp = [SCNNode node];
            lamp.light = [SCNLight light];
            lamp.light.type = i == 2 ? SCNLightTypeAmbient : SCNLightTypeDirectional;
            lamp.light.intensity = (CGFloat[]){1150, 850, 320}[i];
            lamp.light.temperature = i == 1 ? 8000 : 5300;
            lamp.eulerAngles = i == 0 ? SCNVector3Make(-0.7, -0.65, 0) : SCNVector3Make(-0.3, 2.4, 0);
            [scene.rootNode addChildNode:lamp];
        }
    }
    NSBitmapImageRep *frame = [[NSBitmapImageRep alloc] initWithBitmapDataPlanes:NULL pixelsWide:1080
        pixelsHigh:1920 bitsPerSample:8 samplesPerPixel:4 hasAlpha:YES isPlanar:NO
        colorSpaceName:NSDeviceRGBColorSpace bytesPerRow:4320 bitsPerPixel:32];
    [NSGraphicsContext setCurrentContext:[NSGraphicsContext graphicsContextWithBitmapImageRep:frame]];
    for (int f = 0; f < count; f++) @autoreleasepool {
        double time = (firstFrame + f) / 30.0;
        if (story) {
            renderer.sceneTime = time;
        } else {
            SCNNode *camera = renderer.pointOfView;
            double u = count > 1 ? (double)f/(count-1) : 0;
            u = u*u*(3-2*u);
            double angle = [move isEqual:@"orbit"] ? -0.55 + 1.1*u : 0;
            double distance = radius * ([move isEqual:@"push"] ? 6.2 - 1.8*u : 4.7);
            camera.position = SCNVector3Make(center.x + distance*sin(angle), center.y + radius*0.7,
                                             center.z + distance*cos(angle));
            [camera lookAt:center];
        }
        NSImage *image = [renderer snapshotAtTime:time withSize:NSMakeSize(1080,1920)
                                antialiasingMode:SCNAntialiasingModeMultisampling4X];
        if (!image) return 1;
        [image drawInRect:NSMakeRect(0,0,1080,1920)];
        if (fwrite(frame.bitmapData, 4320, 1920, stdout) != 1920) return 1;
    }
    return 0;
}}

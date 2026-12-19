#import <Cocoa/Cocoa.h>
#define W 0xf2f6ff
#define G 0x50f2b2
#define B 0x8ebaff
#define D 0x15243a
#define A 0xffbe66
NSColor *c(int h){return [NSColor colorWithSRGBRed:(h>>16)/255. green:(h>>8&255)/255. blue:(h&255)/255. alpha:1];}
void box(double x,double y,double w,double h,double r,int col){[c(col) setFill];[[NSBezierPath bezierPathWithRoundedRect:NSMakeRect(x,1920-y-h,w,h) xRadius:r yRadius:r]fill];}
void txt(NSString*s,double x,double y,double size,int col,double max){
NSFont *font=[s rangeOfCharacterFromSet:[NSCharacterSet characterSetWithRange:NSMakeRange(0x1780,128)]].location!=NSNotFound?[NSFont fontWithName:@"KhmerSangamMN" size:size]:[NSFont monospacedSystemFontOfSize:size weight:NSFontWeightBold];
if(!font)font=[NSFont systemFontOfSize:size];
NSDictionary *d=@{NSFontAttributeName:font,NSForegroundColorAttributeName:c(col)};
NSSize z=[s sizeWithAttributes:d];if(z.width>max&&size>20){txt(s,x,y,size*.96,col,max);return;}[s drawAtPoint:NSMakePoint(x-z.width/2,1920-y-z.height/2) withAttributes:d];}
void liveCaption(NSDictionary *cue, double t) {
    NSString *text = cue[@"text"];
    NSRange active = NSMakeRange(0, 0);
    NSUInteger pos = 0;
    for (NSDictionary *word in cue[@"words"]) {
        if (t < [word[@"startSec"] doubleValue]) break;
        NSRange range = [text rangeOfString:word[@"text"] options:NSLiteralSearch
                                      range:NSMakeRange(pos, text.length - pos)];
        if (range.location == NSNotFound) abort();
        if (t < [word[@"endSec"] doubleValue]) { active = range; break; }
        pos = NSMaxRange(range);
    }
    for (int size = 61; size >= 20; size--) {
        NSFont *font = [NSFont fontWithName:@"KantumruyPro-Bold" size:size] ?: [NSFont systemFontOfSize:size];
        NSMutableAttributedString *line = [[NSMutableAttributedString alloc] initWithString:text
            attributes:@{NSFontAttributeName:font, NSForegroundColorAttributeName:c(W)}];
        if (active.length) [line addAttribute:NSForegroundColorAttributeName value:c(G) range:active];
        if (line.size.width > 913) continue;
        [line drawAtPoint:NSMakePoint(540-line.size.width/2, 390-line.size.height/2)];
        return;
    }
    fprintf(stderr, "Split oversized caption at %.3f seconds\n", t);
    exit(1);
}
void line(double x,double y,double u,double v,int col){[c(col)setStroke];[NSBezierPath setDefaultLineWidth:7];[NSBezierPath strokeLineFromPoint:NSMakePoint(x,1920-y) toPoint:NSMakePoint(u,1920-v)];}
int main(int argc,char**argv){int frames=atoi(argv[1]);@autoreleasepool{
NSArray *captions = nil, *scenes = nil;
NSMutableDictionary *animations = [NSMutableDictionary dictionary];
NSUInteger ci = 0;
if (argc > 2) {
    NSData *data = [NSData dataWithContentsOfFile:[NSString stringWithUTF8String:argv[2]]];
    NSDictionary *timeline = [NSJSONSerialization JSONObjectWithData:data options:0 error:nil];
    scenes = timeline[@"scenes"];
    captions = timeline[@"captions"];
    for (NSDictionary *event in timeline[@"animations"]) {
        if (event[@"target"]) animations[event[@"target"]] = event;
    }
    if (!captions.count) return 1;
}
NSArray*rows=[[NSString stringWithContentsOfFile:@"assets/cues" encoding:4 error:nil] componentsSeparatedByString:@"\n"];
NSBitmapImageRep *im=[[NSBitmapImageRep alloc]initWithBitmapDataPlanes:NULL pixelsWide:1080 pixelsHigh:1920 bitsPerSample:8 samplesPerPixel:4 hasAlpha:YES isPlanar:NO colorSpaceName:NSDeviceRGBColorSpace bytesPerRow:4320 bitsPerPixel:32];
[NSGraphicsContext setCurrentContext:[NSGraphicsContext graphicsContextWithBitmapImageRep:im]];
for(int f=0;f<frames;f++)@autoreleasepool{
double t=f/30.;int k=0;while(k+1<rows.count&&[rows[k+1]length]&&[rows[k+1]doubleValue]<=t)k++;
NSArray *q=[rows[k]componentsSeparatedByString:@"|"];double p=t-[q[0]doubleValue];
BOOL shot = scenes[k][@"shot"] != nil;
if (shot) {
    if (fread(im.bitmapData, 4320, 1920, stdin) != 1920) {
        fprintf(stderr, "Insufficient camera footage at %.3fs. Check source lengths and inSec.\n", t);
        return 1;
    }
} else {
box(0,0,1080,1920,0,0x080f1d);
for(int j=0;j<20;j++)for(int i=0;i<29;i++)box(j*58,170+i*58,3,3,1,0x243550);
for(int i=0;i<3;i++)box(85+i*38,160,21,21,11,(int[]){0xff7869,A,G}[i]);
txt(@"KHMER   /   REEL",685,171,33,B,620);
box(80,225,920,5,2,D);box(80,225,920.*f/frames,5,2,G);
NSArray *parts=[q[1] componentsSeparatedByString:@"~"];
txt(parts[0],540,385,82,W,900);
for(int i=1;i<parts.count;i++){
 NSDictionary *event = animations[[NSString stringWithFormat:@"scene:%d/card:%d", k+1, i]];
 if (captions && !event) {
     fprintf(stderr, "Missing trigger for scene:%d/card:%d in timings.json\n", k+1, i);
     return 1;
 }
 double elapsed = p;
 if (event) {
     elapsed = t - [event[@"startSec"] doubleValue];
     if (elapsed < 0 || t >= [event[@"endSec"] doubleValue]) continue;
 }
 double reveal=1-exp(-5*elapsed);
 double y=575+210*(i-1)+55*exp(-6*elapsed);
 double width=880*(.92+.08*reveal);
 box(540-width/2,y,width,160,28,i==1?0x114940:D);
 txt(parts[i],540,y+80,63,i==1?G:W,795);
}
box(88,1430,904,4,2,0x273955);
}
if (captions) {
    while (ci < captions.count && t >= [captions[ci][@"endSec"] doubleValue]) ci++;
    if (ci < captions.count && t >= [captions[ci][@"startSec"] doubleValue]) {
        if (shot) {
            [[NSColor colorWithWhite:0 alpha:0.76] setFill];
            [[NSBezierPath bezierPathWithRoundedRect:NSMakeRect(58,330,964,120) xRadius:18 yRadius:18] fill];
        }
        liveCaption(captions[ci], t);
    }
} else for(int i=2;i<q.count;i++)txt(q[i],540,1530+(i-2)*94+12*exp(-10*p),61,i==2?W:G,913);
const char *tag=getenv("CREATOR_TAG");if(tag&&tag[0])txt([NSString stringWithUTF8String:tag],540,1715,28,B,860);
fwrite(im.bitmapData,1,4320*1920,stdout);
}}}

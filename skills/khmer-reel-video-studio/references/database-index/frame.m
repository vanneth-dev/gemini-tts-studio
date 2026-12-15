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
void line(double x,double y,double u,double v,int col){[c(col)setStroke];[NSBezierPath setDefaultLineWidth:7];[NSBezierPath strokeLineFromPoint:NSMakePoint(x,1920-y) toPoint:NSMakePoint(u,1920-v)];}
int main(){@autoreleasepool{
NSArray*rows=[[NSString stringWithContentsOfFile:@"assets/cues" encoding:4 error:nil] componentsSeparatedByString:@"\n"];
NSBitmapImageRep *im=[[NSBitmapImageRep alloc]initWithBitmapDataPlanes:NULL pixelsWide:1080 pixelsHigh:1920 bitsPerSample:8 samplesPerPixel:4 hasAlpha:YES isPlanar:NO colorSpaceName:NSDeviceRGBColorSpace bytesPerRow:4320 bitsPerPixel:32];
[NSGraphicsContext setCurrentContext:[NSGraphicsContext graphicsContextWithBitmapImageRep:im]];
for(int f=0;f<1440;f++)@autoreleasepool{
double t=f/30.;int k=0;while(k+1<rows.count&&[rows[k+1]length]&&[rows[k+1]doubleValue]<=t)k++;
NSArray *q=[rows[k]componentsSeparatedByString:@"|"];int n=[q[1]intValue];double p=t-[q[0]doubleValue];
box(0,0,1080,1920,0,0x080f1d);
for(int j=0;j<20;j++)for(int i=0;i<29;i++)box(j*58,170+i*58,3,3,1,0x243550);
for(int i=0;i<3;i++)box(85+i*38,160,21,21,11,(int[]){0xff7869,A,G}[i]);
txt(@"psql  /  customers",685,171,33,B,620);
box(80,225,920,5,2,D);box(80,225,920*t/48,5,2,G);
txt(@[@"DATABASE INDEX",@"SHOP CHAT",@"SEQ SCAN",@"SORTED KEYS",@"B-TREE INDEX",@"CREATE INDEX",@"INDEX COST"][n],540,365,84,W,935);
if(n==0){
txt(@"1,000,000",540,610,151+6*sin(6*t),G,960);
for(int i=0;i<180;i++)box(120+i%18*47,815+i/18*39,32,23,6,i==83?G:i==(int)(t*65)?A:0x254264);
txt(@"POSTGRESQL   /   ROWS",540,1310,42,B,920);
}else if(n==1){
for(int i=0;i<=k-1;i++){double x=i<2?90:250,y=546+i*188+22*exp(-8*p)*(i==k-1);
box(x,y,730,147,38,i<2?D:0x114940);txt(@[@"012 345 678",@"បង ឃើញឈ្មោះខ្ញុំនៅ?",@"ចាំបន្តិច អូន…",@"កំពុងហៅអាប់សង់!"][i],x+365,y+73,54,i<2?W:G,680);}
}else if(n==2||n==3){
txt(n==2?@"WHERE phone = '012345678'":@"010   <   012   <   090",540,525,48,A,940);
for(int i=0;i<6;i++){BOOL hit=n==2?i==(int)(t*3)%6:i==2&&t>21.27;
double y=633+112*i;box(110,y,860,98,16,hit?(n==2?A:G):D);
int j=n==2?(int[]){4,0,5,1,2,3}[i]:i;
txt(@[@"010 681 245    Dara",@"011 423 001    Srey",@"012 345 678    Lina",@"015 120 930    Rith",@"090 687 900    Nita",@"096 123 087    Mony"][j],540,y+49,49,hit?0x080f1d:W,810);}
}else if(n==4){
for(int i=0;i<3;i++){int x=221+i*319,h=i==0&&t>29.47;
line(540,620,x,841,h?G:0x324965);box(x-139,774,278,135,25,h?G:D);
txt(@[@"01…",@"06…",@"09…"][i],x,840,63,h?D:W,245);}
box(270,524,540,148,27,D);txt(@"phone",540,598,63,B,510);
if(t>31){line(221,909,415,1050,G);box(154,1015,772,140,28,0x114940);txt(@"012 345 678",540,1086,68,G,720);}
if(t>33.4){line(540,1155,540,1240,G);txt(@"customers  →  Lina",540,1300,56,W,900);}
}else if(n==5){
box(67,548,946,730,34,D);
for(int i=0;i<5;i++){NSString*s=@[@"CREATE INDEX",@"idx_customers_phone",@"ON customers (phone);",@"SELECT name FROM customers",@"WHERE phone = '012345678';"][i];int a=MAX(0,MIN((int)s.length,(int)((t-36.1)*42)-i*21));txt([s substringToIndex:a],540,676+i*102+(i>=3?95:0),51,i==1?W:i<3?G:B,886);}
}else{
txt(@"SELECT",540,606,86,G,840);txt(@"រកលេខទូរសព្ទបានលឿន",540,738,63,W,910);
box(160,870,760,3,1,D);txt(@"INSERT",540,998,86,A,840);txt(@"ត្រូវបន្ថែមទិន្នន័យពីរកន្លែង",540,1120,59,W,890);txt(t>44.8?@"SAVE   +   FOLLOW":@"TABLE   +   INDEX",540,1310,56,t>44.8?G:B,860);}
box(88,1430,904,4,2,0x273955);
for(int i=2;i<q.count;i++)txt(q[i],540,1530+(i-2)*94+12*exp(-10*p),61,i==2?W:G,913);
if(!f)[[im representationUsingType:NSBitmapImageFileTypePNG properties:@{}]writeToFile:@"output/thumbnail.png" atomically:YES];
fwrite(im.bitmapData,1,4320*1920,stdout);
}}}
